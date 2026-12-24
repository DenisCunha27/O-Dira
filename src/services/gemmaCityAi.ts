import type { VaultNote } from '../core/types/vault';

export const LOCAL_GEMMA_KEY_STORAGE = 'odira_gemma_api_key';
export const LOCAL_GEMMA_MODEL_STORAGE = 'odira_gemma_model_override';

const LEGACY_GEMINI_KEY_STORAGE = 'odira_gemini_api_key';
export const GEMMA_FALLBACK_SEEDS = [
  'gemma-4-26b-a4b-it',
  'gemma-3-12b-it',
  'gemma-3-4b-it',
  'gemini-2.5-flash-lite',
] as const;
const GEMMA_API_V1BETA = 'https://generativelanguage.googleapis.com/v1beta';

const DEFAULT_MIN_COOLDOWN_MS = 4500;
const WINDOW_MS = 60_000;
const DEFAULT_MAX_CALLS_PER_WINDOW = 14;
const REQUEST_TIMEOUT_MS = 12_000;
const DISCOVERY_CACHE_TTL_MS = 10 * 60_000;

export interface DiscoveredModelInfo {
  id: string;
  name: string;
  displayName: string;
  isGemma: boolean;
}

export interface GemmaRuntimeConfig {
  enabled: boolean;
  minCooldownMs: number;
  maxCallsPerMinute: number;
}

const runtimeConfig: GemmaRuntimeConfig = {
  enabled: true,
  minCooldownMs: DEFAULT_MIN_COOLDOWN_MS,
  maxCallsPerMinute: DEFAULT_MAX_CALLS_PER_WINDOW,
};

export type GemmaStatusState = 'online' | 'no_key' | 'disabled' | 'error' | 'idle';

export interface GemmaStatusSnapshot {
  state: GemmaStatusState;
  model: string | null;
  lastHttpStatus: number | null;
  lastErrorMessage: string | null;
  availableModels: DiscoveredModelInfo[];
  discoveredCount: number | null;
  updatedAt: number;
}

type GemmaStatusListener = (snapshot: GemmaStatusSnapshot) => void;
const statusListeners = new Set<GemmaStatusListener>();

interface DiscoveryCacheEntry {
  models: DiscoveredModelInfo[];
  fetchedAt: number;
  httpStatus: number;
  errorMessage?: string;
}

const discoveryCache = new Map<string, DiscoveryCacheEntry>();

function computeInitialStatus(): GemmaStatusSnapshot {
  if (!runtimeConfig.enabled) {
    return {
      state: 'disabled',
      model: null,
      lastHttpStatus: null,
      lastErrorMessage: 'IA dos NPCs desativada nas Configurações.',
      availableModels: [],
      discoveredCount: null,
      updatedAt: Date.now(),
    };
  }
  const key = getLocalGemmaApiKey();
  const preferred = getPreferredGemmaModel();
  return {
    state: key ? 'idle' : 'no_key',
    model: key ? (preferred || null) : null,
    lastHttpStatus: null,
    lastErrorMessage: null,
    availableModels: [],
    discoveredCount: null,
    updatedAt: Date.now(),
  };
}

let statusSnapshot: GemmaStatusSnapshot | null = null;

function ensureStatus(): GemmaStatusSnapshot {
  if (!statusSnapshot) {
    statusSnapshot = computeInitialStatus();
  }
  return statusSnapshot;
}

function updateGemmaStatus(patch: Partial<GemmaStatusSnapshot>): void {
  const prev = ensureStatus();
  statusSnapshot = {
    ...prev,
    ...patch,
    updatedAt: Date.now(),
  };
  for (const listener of statusListeners) {
    try {
      listener(statusSnapshot);
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function getGemmaStatus(): GemmaStatusSnapshot {
  return { ...ensureStatus() };
}

export function subscribeGemmaStatus(listener: GemmaStatusListener): () => void {
  statusListeners.add(listener);
  listener(getGemmaStatus());
  return () => {
    statusListeners.delete(listener);
  };
}

export function getPreferredGemmaModel(): string {
  if (typeof window === 'undefined' || !window.localStorage) return '';
  try {
    return window.localStorage.getItem(LOCAL_GEMMA_MODEL_STORAGE)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function setPreferredGemmaModel(modelId: string): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const clean = modelId.trim().replace(/^models\//, '');
      if (clean) {
        window.localStorage.setItem(LOCAL_GEMMA_MODEL_STORAGE, clean);
      } else {
        window.localStorage.removeItem(LOCAL_GEMMA_MODEL_STORAGE);
      }
    } catch {
      // Ignore storage write errors
    }
  }
  const clean = modelId.trim().replace(/^models\//, '');
  if (clean) {
    updateGemmaStatus({ model: clean });
  }
}

export function configureGemmaRuntime(config: Partial<GemmaRuntimeConfig>): void {
  if (typeof config.enabled === 'boolean') {
    runtimeConfig.enabled = config.enabled;
  }
  if (typeof config.minCooldownMs === 'number' && Number.isFinite(config.minCooldownMs)) {
    runtimeConfig.minCooldownMs = Math.max(1500, Math.min(30000, Math.round(config.minCooldownMs)));
  }
  if (typeof config.maxCallsPerMinute === 'number' && Number.isFinite(config.maxCallsPerMinute)) {
    runtimeConfig.maxCallsPerMinute = Math.max(1, Math.min(30, Math.round(config.maxCallsPerMinute)));
  }
  const hasKey = getLocalGemmaApiKey().length > 0;
  if (!runtimeConfig.enabled) {
    updateGemmaStatus({
      state: 'disabled',
      lastErrorMessage: 'IA dos NPCs desativada nas Configurações.',
    });
  } else if (!hasKey) {
    updateGemmaStatus({ state: 'no_key', model: null, lastHttpStatus: null, lastErrorMessage: null });
  } else if (ensureStatus().state === 'disabled') {
    updateGemmaStatus({ state: 'idle', lastErrorMessage: null });
  }
}

export function getGemmaRuntimeConfig(): GemmaRuntimeConfig {
  return { ...runtimeConfig };
}

export interface CityDialogueParams {
  npcName: string;
  npcRole: string;
  personality: string;
  locationLabel: string;
  shortMemories: string[];
  longSummary: string;
  partnerName?: string;
  playerMessage?: string;
  nearbyGame?: string;
  dayPhase?: 'manha' | 'tarde' | 'noite';
  priority?: 'player' | 'autonomous';
  conversationHistory?: Array<{ role: 'user' | 'model'; text: string }>;
  /** Contexto estrito serializado apenas dos campos preenchidos da ficha do OC */
  strictCharacterContext?: string;
  /** Callback opcional para streaming SSE token-a-token */
  onStreamChunk?: (accumulatedText: string) => void;
}

export interface CityDialogueResult {
  text: string;
  source: 'gemma' | 'offline';
  model?: string;
}

interface GemmaPart {
  text?: string;
  thought?: boolean;
}

interface GemmaGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: GemmaPart[];
    };
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

interface RawListModelItem {
  name?: string;
  displayName?: string;
  supportedGenerationMethods?: string[];
}

interface ListModelsResponse {
  models?: RawListModelItem[];
  error?: {
    code?: number;
    message?: string;
  };
}

interface RateLimitState {
  lastAutonomousCallAt: number;
  lastPlayerCallAt: number;
  callTimestamps: number[];
  queue: Promise<void>;
}

const rateState: RateLimitState = {
  lastAutonomousCallAt: 0,
  lastPlayerCallAt: 0,
  callTimestamps: [],
  queue: Promise.resolve(),
};

function getEnvApiKey(): string {
  try {
    const env = import.meta.env as Record<string, string | boolean | undefined> | undefined;
    const raw = env?.VITE_GEMINI_API_KEY;
    return typeof raw === 'string' ? raw.trim() : '';
  } catch {
    return '';
  }
}

export function getLocalGemmaApiKey(): string {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const gemmaKey = window.localStorage.getItem(LOCAL_GEMMA_KEY_STORAGE)?.trim();
      if (gemmaKey) return gemmaKey;

      const legacyKey = window.localStorage.getItem(LEGACY_GEMINI_KEY_STORAGE)?.trim();
      if (legacyKey) return legacyKey;
    } catch {
      // Ignore storage access errors in restricted contexts
    }
  }
  return getEnvApiKey();
}

export function setLocalGemmaApiKey(key: string): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const trimmed = key.trim();
      if (trimmed) {
        window.localStorage.setItem(LOCAL_GEMMA_KEY_STORAGE, trimmed);
      } else {
        window.localStorage.removeItem(LOCAL_GEMMA_KEY_STORAGE);
      }
    } catch {
      // Ignore storage write errors
    }
  }

  discoveryCache.clear();
  const resolved = getLocalGemmaApiKey();
  if (!runtimeConfig.enabled) {
    updateGemmaStatus({ state: 'disabled' });
  } else if (!resolved) {
    updateGemmaStatus({
      state: 'no_key',
      model: null,
      lastHttpStatus: null,
      lastErrorMessage: null,
      availableModels: [],
      discoveredCount: null,
    });
  } else {
    updateGemmaStatus({
      state: 'idle',
      model: getPreferredGemmaModel() || null,
      lastHttpStatus: null,
      lastErrorMessage: null,
      availableModels: [],
      discoveredCount: null,
    });
  }
}

export function hasLocalGemmaApiKey(): boolean {
  return getLocalGemmaApiKey().length > 0;
}

// ============================================================================
// DYNAMIC MODEL AUTO-DISCOVERY VIA ListModels
// ============================================================================

function scoreDiscoveredModel(id: string): number {
  const lower = id.toLowerCase();

  // Deprioritize non-chat / specialized media / embedding models
  if (
    lower.includes('embedding') ||
    lower.includes('aqa') ||
    lower.includes('-tts') ||
    lower.includes('-image') ||
    lower.includes('imagen') ||
    lower.includes('veo') ||
    lower.includes('lyria') ||
    lower.includes('robotics')
  ) {
    return -1000;
  }

  // 1st priority: Fastest low-latency Gemma & Flash-Lite models
  if (lower.includes('gemma')) {
    let score = 1000;
    if (lower.includes('gemma-4-26b-a4b')) score += 520;
    else if (lower.startsWith('gemma-4')) score += 420;
    else if (lower.startsWith('gemma-3') && lower.includes('12b')) score += 480;
    else if (lower.startsWith('gemma-3') && lower.includes('4b')) score += 460;
    else if (lower.startsWith('gemma-3')) score += 340;
    else if (lower.startsWith('gemma-2')) score += 200;
    if (lower.endsWith('-it') || lower.includes('-it')) score += 50;
    return score;
  }

  // 2nd priority: Ultra-fast Gemini Flash-Lite & Flash models
  if (lower.includes('gemini')) {
    let score = 950;
    if (lower.includes('2.5-flash-lite')) score += 490;
    else if (lower.includes('flash-lite')) score += 440;
    else if (lower.includes('flash')) score += 220;
    else if (lower.includes('pro')) score += 80;

    if (lower.includes('exp') || lower.includes('preview')) score -= 10;
    return score;
  }

  return 100;
}

export async function discoverAvailableModels(
  apiKey: string,
  forceRefresh = false
): Promise<DiscoveredModelInfo[]> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) return [];

  const cached = discoveryCache.get(cleanKey);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < DISCOVERY_CACHE_TTL_MS) {
    return cached.models;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const url = `${GEMMA_API_V1BETA}/models?pageSize=200&key=${encodeURIComponent(cleanKey)}`;
    const response = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
    });

    if (!response.ok) {
      let apiMsg = `HTTP ${response.status}`;
      try {
        const errJson = (await response.json()) as ListModelsResponse;
        if (errJson?.error?.message) {
          apiMsg = errJson.error.message;
        }
      } catch {
        // Ignore parse error
      }
      discoveryCache.set(cleanKey, {
        models: [],
        fetchedAt: Date.now(),
        httpStatus: response.status,
        errorMessage: apiMsg,
      });
      updateGemmaStatus({
        availableModels: [],
        discoveredCount: 0,
        lastHttpStatus: response.status,
        lastErrorMessage: `ListModels falhou (${response.status}): ${apiMsg}`,
      });
      return [];
    }

    const data = (await response.json()) as ListModelsResponse;
    const rawModels = Array.isArray(data.models) ? data.models : [];

    const filtered: DiscoveredModelInfo[] = rawModels
      .filter(
        (m) =>
          typeof m.name === 'string' &&
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes('generateContent')
      )
      .map((m) => {
        const fullName = m.name!.startsWith('models/') ? m.name! : `models/${m.name!}`;
        const id = fullName.replace(/^models\//, '');
        return {
          id,
          name: fullName,
          displayName: m.displayName?.trim() || id,
          isGemma: id.toLowerCase().includes('gemma'),
        };
      })
      .filter((m) => scoreDiscoveredModel(m.id) > -500)
      .sort((a, b) => scoreDiscoveredModel(b.id) - scoreDiscoveredModel(a.id));

    discoveryCache.set(cleanKey, {
      models: filtered,
      fetchedAt: Date.now(),
      httpStatus: response.status,
    });

    updateGemmaStatus({
      availableModels: filtered,
      discoveredCount: filtered.length,
      model: getPreferredGemmaModel() || filtered[0]?.id || ensureStatus().model,
    });

    return filtered;
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'Timeout ao consultar ListModels.'
        : 'Falha de rede ao consultar ListModels.';
    discoveryCache.set(cleanKey, {
      models: [],
      fetchedAt: Date.now(),
      httpStatus: 0,
      errorMessage: msg,
    });
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function pruneRollingWindow(now: number): void {
  const cutoff = now - WINDOW_MS;
  rateState.callTimestamps = rateState.callTimestamps.filter((ts) => ts > cutoff);
}

function canAttemptNetworkCall(now: number, priority: 'player' | 'autonomous'): boolean {
  if (!runtimeConfig.enabled) return false;
  // Player chat NEVER gets blocked by debounce or NPC-NPC cooldown
  if (priority === 'player') {
    return true;
  }
  if (now - rateState.lastAutonomousCallAt < runtimeConfig.minCooldownMs) {
    return false;
  }
  pruneRollingWindow(now);
  return rateState.callTimestamps.length < runtimeConfig.maxCallsPerMinute;
}

function recordNetworkAttempt(now: number, priority: 'player' | 'autonomous'): void {
  if (priority === 'player') {
    rateState.lastPlayerCallAt = now;
  } else {
    rateState.lastAutonomousCallAt = now;
  }
  pruneRollingWindow(now);
  rateState.callTimestamps.push(now);
}

function enqueueSequential<T>(task: () => Promise<T>): Promise<T> {
  const next = rateState.queue.then(task, task);
  rateState.queue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

interface FetchModelResult {
  status: number;
  text: string | null;
  errorMessage?: string;
}

function buildGemmaRequestBody(
  modelId: string,
  systemPrompt: string,
  userPrompt: string,
  maxOutputTokens: number,
  allowSystemInstruction: boolean,
  history?: Array<{ role: 'user' | 'model'; text: string }>,
  includeThinkingBudget = true
): Record<string, unknown> {
  const cleanId = modelId.replace(/^models\//, '').toLowerCase();
  const supportsSystemInstruction =
    allowSystemInstruction && !cleanId.startsWith('gemma-3') && !cleanId.startsWith('gemma-2');

  const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];

  if (history && history.length > 0) {
    for (const turn of history.slice(-4)) {
      if (!turn.text.trim()) continue;
      contents.push({
        role: turn.role,
        parts: [{ text: turn.text.trim() }],
      });
    }
  }

  if (supportsSystemInstruction) {
    contents.push({ role: 'user', parts: [{ text: userPrompt }] });
  } else if (contents.length > 0 && contents[0].role === 'user' && systemPrompt.trim()) {
    contents[0] = {
      role: 'user',
      parts: [{ text: `${systemPrompt.trim()}\n\n${contents[0].parts[0].text}` }],
    };
    contents.push({ role: 'user', parts: [{ text: userPrompt }] });
  } else {
    const merged = systemPrompt.trim() ? `${systemPrompt.trim()}\n\n${userPrompt}` : userPrompt;
    contents.push({ role: 'user', parts: [{ text: merged }] });
  }

  const generationConfig: Record<string, unknown> = {
    temperature: 0.35,
    topP: 0.85,
    maxOutputTokens,
  };

  if (includeThinkingBudget && (cleanId.includes('gemini-2.5') || cleanId.includes('gemma-4'))) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  const body: Record<string, unknown> = {
    contents,
    generationConfig,
  };

  if (supportsSystemInstruction && systemPrompt.trim()) {
    body.systemInstruction = {
      role: 'system',
      parts: [{ text: systemPrompt.trim() }],
    };
  }

  return body;
}

function cleanVisibleChunkText(raw: string): string {
  return raw
    .replace(/\*\*/g, '')
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractGemmaText(data: GemmaGenerateContentResponse): string | null {
  const parts = data.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) return null;

  // Ignore internal reasoning parts (`thought === true`) emitted by Gemma 4 / Gemini thinking models
  const visibleText = cleanVisibleChunkText(
    parts
      .filter((part) => part && part.thought !== true && typeof part.text === 'string')
      .map((part) => part.text ?? '')
      .join('')
  );

  return visibleText || null;
}

async function fetchSingleStreamGenerateContent(
  modelIdOrName: string,
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  maxOutputTokens: number,
  allowSystemInstruction: boolean,
  includeThinkingBudget: boolean,
  history: Array<{ role: 'user' | 'model'; text: string }> | undefined,
  onStreamChunk: (accumulatedText: string) => void
): Promise<FetchModelResult> {
  const normalizedName = modelIdOrName.startsWith('models/')
    ? modelIdOrName
    : `models/${modelIdOrName}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const url = `${GEMMA_API_V1BETA}/${normalizedName}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey.trim())}`;
    const body = buildGemmaRequestBody(
      normalizedName,
      systemPrompt,
      userPrompt,
      maxOutputTokens,
      allowSystemInstruction,
      history,
      includeThinkingBudget
    );

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify(body),
    });

    if (!response.ok || !response.body) {
      let apiMsg = `HTTP ${response.status}`;
      try {
        const errJson = (await response.json()) as GemmaGenerateContentResponse;
        if (errJson?.error?.message) apiMsg = errJson.error.message;
      } catch {
        // Ignore parse error
      }
      return { status: response.status, text: null, errorMessage: apiMsg };
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let accumulatedRaw = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const jsonStr = trimmed.slice(5).trim();
        if (!jsonStr || jsonStr === '[DONE]') continue;
        try {
          const parsed = JSON.parse(jsonStr) as GemmaGenerateContentResponse;
          const parts = parsed.candidates?.[0]?.content?.parts;
          if (!Array.isArray(parts)) continue;
          let delta = '';
          for (const part of parts) {
            if (part && part.thought !== true && typeof part.text === 'string') {
              delta += part.text;
            }
          }
          if (delta) {
            accumulatedRaw += delta;
            const cleaned = cleanVisibleChunkText(accumulatedRaw);
            if (cleaned) onStreamChunk(cleaned);
          }
        } catch {
          // Ignore partial/non-JSON SSE lines
        }
      }
    }

    const finalClean = cleanVisibleChunkText(accumulatedRaw);
    return {
      status: response.status,
      text: finalClean || null,
      errorMessage: finalClean ? undefined : 'Stream SSE vazio.',
    };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'Tempo esgotado (timeout) no stream SSE.'
        : 'Falha de rede no stream SSE.';
    return { status: 0, text: null, errorMessage: msg };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSingleGenerateContent(
  modelIdOrName: string,
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  maxOutputTokens: number,
  allowSystemInstruction: boolean,
  history?: Array<{ role: 'user' | 'model'; text: string }>,
  includeThinkingBudget = true
): Promise<FetchModelResult> {
  const normalizedName = modelIdOrName.startsWith('models/')
    ? modelIdOrName
    : `models/${modelIdOrName}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const url = `${GEMMA_API_V1BETA}/${normalizedName}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
    const body = buildGemmaRequestBody(
      normalizedName,
      systemPrompt,
      userPrompt,
      maxOutputTokens,
      allowSystemInstruction,
      history,
      includeThinkingBudget
    );

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      let apiMsg = `HTTP ${response.status}`;
      try {
        const errJson = (await response.json()) as GemmaGenerateContentResponse;
        if (errJson?.error?.message) {
          apiMsg = errJson.error.message;
        }
      } catch {
        // Ignore parse error
      }
      return { status: response.status, text: null, errorMessage: apiMsg };
    }

    const data = (await response.json()) as GemmaGenerateContentResponse;
    const cleaned = extractGemmaText(data);
    return {
      status: response.status,
      text: cleaned,
      errorMessage: cleaned ? undefined : 'Resposta vazia do modelo.',
    };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'Tempo esgotado (timeout) ao consultar a API.'
        : 'Falha de rede ao conectar com a API do Google.';
    return { status: 0, text: null, errorMessage: msg };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchModelWithSystemFallback(
  modelId: string,
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  maxOutputTokens: number,
  history?: Array<{ role: 'user' | 'model'; text: string }>,
  onStreamChunk?: (accumulatedText: string) => void
): Promise<FetchModelResult> {
  if (onStreamChunk) {
    const streamed = await fetchSingleStreamGenerateContent(
      modelId,
      apiKey,
      systemPrompt,
      userPrompt,
      maxOutputTokens,
      true,
      true,
      history,
      onStreamChunk
    );
    if (streamed.text) return streamed;
    if (streamed.status === 400) {
      const streamedNoThinking = await fetchSingleStreamGenerateContent(
        modelId,
        apiKey,
        systemPrompt,
        userPrompt,
        maxOutputTokens,
        false,
        false,
        history,
        onStreamChunk
      );
      if (streamedNoThinking.text) return streamedNoThinking;
    }
  }

  const first = await fetchSingleGenerateContent(
    modelId,
    apiKey,
    systemPrompt,
    userPrompt,
    maxOutputTokens,
    true,
    history,
    true
  );
  if (first.text) return first;

  // Retry once without thinkingConfig/systemInstruction if HTTP 400 or 500
  if (first.status === 400 || first.status === 500) {
    const retry = await fetchSingleGenerateContent(
      modelId,
      apiKey,
      systemPrompt,
      userPrompt,
      maxOutputTokens,
      false,
      history,
      false
    );
    if (retry.text) return retry;
    return retry;
  }

  return first;
}

async function callGemmaWithFallback(
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  maxOutputTokens: number,
  history?: Array<{ role: 'user' | 'model'; text: string }>,
  explicitModelOverride?: string,
  forceDiscoveryRefresh = false,
  onStreamChunk?: (accumulatedText: string) => void
): Promise<{
  text: string | null;
  model?: string;
  status: number;
  errorMessage?: string;
  availableModels: DiscoveredModelInfo[];
  discoveredCount: number;
}> {
  const cleanKey = apiKey.trim();
  const discovered = await discoverAvailableModels(cleanKey, forceDiscoveryRefresh);
  const cacheEntry = discoveryCache.get(cleanKey);

  const preferred = (explicitModelOverride ?? getPreferredGemmaModel()).trim().replace(/^models\//, '');
  const candidateIds: string[] = [];
  if (preferred) candidateIds.push(preferred);
  for (const m of discovered) {
    if (!candidateIds.includes(m.id)) candidateIds.push(m.id);
  }
  if (candidateIds.length === 0) {
    for (const seed of GEMMA_FALLBACK_SEEDS) {
      if (!candidateIds.includes(seed)) candidateIds.push(seed);
    }
  }

  let lastModel = candidateIds[0] ?? 'desconhecido';
  let lastStatus = cacheEntry?.httpStatus ?? 0;
  let lastError = cacheEntry?.errorMessage;

  for (const modelId of candidateIds.slice(0, 5)) {
    lastModel = modelId;
    const res = await fetchModelWithSystemFallback(
      modelId,
      cleanKey,
      systemPrompt,
      userPrompt,
      maxOutputTokens,
      history,
      onStreamChunk
    );
    lastStatus = res.status;
    lastError = res.errorMessage;

    if (res.text) {
      updateGemmaStatus({
        state: 'online',
        model: modelId,
        lastHttpStatus: res.status,
        lastErrorMessage: null,
        availableModels: discovered,
        discoveredCount: discovered.length,
      });
      return {
        text: res.text,
        model: modelId,
        status: res.status,
        availableModels: discovered,
        discoveredCount: discovered.length,
      };
    }

    if (res.status === 401 || res.status === 403) {
      break;
    }
  }

  const diagnostic = `Modelo tentado: ${lastModel} · HTTP ${lastStatus} (${lastError ?? 'erro desconhecido'}) · ListModels retornou ${discovered.length} modelo(s) válido(s).`;

  updateGemmaStatus({
    state: 'error',
    model: lastModel,
    lastHttpStatus: lastStatus || null,
    lastErrorMessage: diagnostic,
    availableModels: discovered,
    discoveredCount: discovered.length,
  });

  return {
    text: null,
    model: lastModel,
    status: lastStatus,
    errorMessage: diagnostic,
    availableModels: discovered,
    discoveredCount: discovered.length,
  };
}

async function callGemmaWithRateLimit(
  systemPrompt: string,
  userPrompt: string,
  maxOutputTokens: number,
  priority: 'player' | 'autonomous' = 'autonomous',
  history?: Array<{ role: 'user' | 'model'; text: string }>,
  onStreamChunk?: (accumulatedText: string) => void
): Promise<{ text: string; model?: string } | null> {
  if (!runtimeConfig.enabled) {
    updateGemmaStatus({ state: 'disabled' });
    return null;
  }
  const apiKey = getLocalGemmaApiKey();
  if (!apiKey) {
    updateGemmaStatus({ state: 'no_key', model: null, lastHttpStatus: null, lastErrorMessage: null });
    return null;
  }

  // Player chat runs immediately without waiting in the autonomous NPC-NPC queue
  if (priority === 'player') {
    const now = Date.now();
    recordNetworkAttempt(now, 'player');
    const res = await callGemmaWithFallback(
      apiKey,
      systemPrompt,
      userPrompt,
      maxOutputTokens,
      history,
      undefined,
      false,
      onStreamChunk
    );
    return res.text ? { text: res.text, model: res.model } : null;
  }

  return enqueueSequential(async () => {
    const now = Date.now();
    if (!canAttemptNetworkCall(now, priority)) {
      return null;
    }

    recordNetworkAttempt(now, priority);
    const res = await callGemmaWithFallback(
      apiKey,
      systemPrompt,
      userPrompt,
      maxOutputTokens,
      history,
      undefined,
      false,
      onStreamChunk
    );
    if (res.text) {
      return { text: res.text, model: res.model };
    }
    return null;
  });
}

export interface GemmaConnectionTestResult {
  ok: boolean;
  model?: string;
  latencyMs: number;
  status: number;
  message: string;
  availableModels?: DiscoveredModelInfo[];
  discoveredCount?: number;
}

export async function testGemmaConnection(
  explicitKey?: string,
  explicitModelOverride?: string
): Promise<GemmaConnectionTestResult> {
  const apiKey = (explicitKey ?? getLocalGemmaApiKey()).trim();
  if (!apiKey) {
    updateGemmaStatus({ state: 'no_key', model: null, lastHttpStatus: null, lastErrorMessage: null });
    return {
      ok: false,
      latencyMs: 0,
      status: 0,
      message: 'Nenhuma chave da API Gemma/Gemini informada.',
    };
  }

  const startedAt = Date.now();
  const res = await callGemmaWithFallback(
    apiKey,
    'Você é um verificador de conectividade.',
    'Responda exatamente com: OK',
    16,
    undefined,
    explicitModelOverride,
    true
  );
  const latencyMs = Date.now() - startedAt;

  if (res.text && res.model) {
    return {
      ok: true,
      model: res.model,
      latencyMs,
      status: res.status,
      availableModels: res.availableModels,
      discoveredCount: res.discoveredCount,
      message: `Conexão confirmada com ${res.model} (${latencyMs} ms · ${res.discoveredCount} modelos disponíveis).`,
    };
  }

  return {
    ok: false,
    model: res.model,
    latencyMs,
    status: res.status,
    availableModels: res.availableModels,
    discoveredCount: res.discoveredCount,
    message: res.errorMessage ?? `Erro HTTP ${res.status} ao testar conexão.`,
  };
}

function pickDeterministic<T>(items: readonly T[], seedText: string): T {
  let hash = 0;
  for (let i = 0; i < seedText.length; i++) {
    hash = (hash * 31 + seedText.charCodeAt(i)) >>> 0;
  }
  return items[hash % items.length];
}

/**
 * Serializa APENAS campos realmente preenchidos na ficha do personagem (~1050 chars máx)
 * para garantir fidelidade absoluta sem invenção.
 */
export function buildStrictCharacterContext(sheet: VaultNote): string {
  const p = sheet.characterProfile;
  const lines: string[] = [];

  const nome = (p?.fullName?.trim() || sheet.title.trim() || 'Personagem').slice(0, 80);
  lines.push(`Nome: ${nome}`);

  const epiteto = [sheet.properties?.papel, p?.aliases, p?.occupation]
    .map((v) => v?.trim())
    .filter(Boolean)
    .join(' · ');
  if (epiteto) lines.push(`Epíteto/Papel: ${epiteto.slice(0, 120)}`);
  if (p?.appearance?.trim()) lines.push(`Aparência: ${p.appearance.trim().slice(0, 160)}`);
  if (p?.personality?.trim()) lines.push(`Personalidade: ${p.personality.trim().slice(0, 180)}`);
  if (p?.voiceTone?.trim()) lines.push(`Tom de voz: ${p.voiceTone.trim().slice(0, 100)}`);

  const relations = (p?.relations ?? [])
    .map((r) => `${r.targetName} (${r.kind})`)
    .filter(Boolean)
    .slice(0, 5);
  if (relations.length > 0) lines.push(`Relações: ${relations.join(', ').slice(0, 160)}`);

  const summary = sheet.summary?.trim();
  if (summary) lines.push(`Resumo: ${summary.slice(0, 220)}`);

  const joined = lines.join('\n');
  return joined.length > 1100 ? `${joined.slice(0, 1097)}...` : joined;
}

function buildOfflinePlayerReply(params: CityDialogueParams): string {
  const msg = (params.playerMessage ?? '').toLowerCase();
  const name = params.npcName;
  const loc = params.locationLabel || 'Quimê';
  const seed = `${name}:${msg}:${params.shortMemories.length}:${loc}`;

  if (msg.includes('oi') || msg.includes('olá') || msg.includes('ola') || msg.includes('tudo bem')) {
    return pickDeterministic(
      [
        `Oi. Estou por aqui em ${loc}.`,
        `Olá! Tudo tranquilo aqui em ${loc}.`,
        `Ei, bom te ver em ${loc}.`,
      ],
      seed
    );
  }
  if (msg.includes('quem') || msg.includes('nome')) {
    return params.npcRole
      ? `Sou ${name}, ${params.npcRole}.`
      : `Sou ${name}.`;
  }
  if (msg.includes('pok') || msg.includes('batalh')) {
    return `Se quiser testar uma batalha por aqui em ${loc}, é só falar.`;
  }
  return pickDeterministic(
    [
      `Não tenho muito a dizer sobre isso agora, mas estou aqui em ${loc}.`,
      `Prefiro não inventar nada sobre isso. O que mais você quer saber?`,
      `Hmm, não lembro ou não sei disso — só estou passando um tempo em ${loc}.`,
    ],
    seed
  );
}

function buildOfflineNpcBanter(params: CityDialogueParams): string {
  const partner = params.partnerName ?? 'ei';
  const loc = params.locationLabel || 'Quimê';
  const seed = `${params.npcName}->${partner}:${loc}:${params.shortMemories.length}`;
  return pickDeterministic(
    [
      `Oi, ${partner}. Passando por ${loc}?`,
      `Tudo tranquilo por aqui em ${loc}, ${partner}?`,
      `Bom te ver em ${loc}, ${partner}.`,
    ],
    seed
  );
}

export async function generateCityDialogue(
  params: CityDialogueParams
): Promise<CityDialogueResult> {
  const fichaBlock =
    params.strictCharacterContext?.trim() ||
    [
      `Nome: ${params.npcName}`,
      params.npcRole ? `Papel: ${params.npcRole}` : '',
      params.personality ? `Personalidade: ${params.personality}` : '',
    ]
      .filter(Boolean)
      .join('\n');

  const systemPrompt = [
    `Você É exatamente ${params.npcName}. Fale em primeira pessoa, em português, com no máximo 1 a 2 frases curtas, naturais e óbvias.`,
    `REGRA ABSOLUTA: use APENAS fatos explicitamente escritos na FICHA abaixo. NUNCA invente nomes, parentes, lugares, eventos, poderes ou memórias.`,
    `Se perguntarem algo que NÃO está na ficha, diga brevemente no tom do personagem que não sabe, não lembra ou não quer falar disso — jamais invente.`,
    `Nunca use markdown, asteriscos ou aspas externas.`,
    `Local atual em Quimê: ${params.locationLabel}.`,
    `FICHA:\n${fichaBlock}`,
  ].join('\n');

  const userPrompt = params.playerMessage
    ? `O jogador disse para você: "${params.playerMessage}". Responda em 1 a 2 frases curtas.`
    : params.partnerName
      ? `Você encontrou ${params.partnerName} em ${params.locationLabel}. Diga 1 frase curta e natural.`
      : `Diga 1 frase curta sobre estar em ${params.locationLabel}.`;

  try {
    const gemmaRes = await callGemmaWithRateLimit(
      systemPrompt,
      userPrompt,
      70,
      params.priority ?? 'autonomous',
      params.conversationHistory?.slice(-4),
      params.onStreamChunk
    );
    if (gemmaRes?.text) {
      return { text: gemmaRes.text, source: 'gemma', model: gemmaRes.model };
    }
  } catch {
    // Never throw: always degrade gracefully to offline PT-BR dialogue
  }

  const offlineText = params.playerMessage
    ? buildOfflinePlayerReply(params)
    : buildOfflineNpcBanter(params);

  if (params.onStreamChunk) {
    params.onStreamChunk(offlineText);
  }

  return { text: offlineText, source: 'offline' };
}

export async function summarizeNpcMemories(
  npcName: string,
  memories: string[],
  previousSummary: string
): Promise<string> {
  const cleanMemories = memories.map((m) => m.trim()).filter(Boolean);
  if (cleanMemories.length === 0) {
    return previousSummary || `${npcName} segue sua rotina tranquila pelas ruas de Quimê.`;
  }

  const systemPrompt = `Você consolida memórias de moradores da cidade de Quimê em português (PT-BR).`;
  const userPrompt = [
    `Resuma em exatamente 1 frase curta em português (PT-BR) as memórias de ${npcName} em Quimê.`,
    previousSummary ? `Resumo anterior: ${previousSummary}` : '',
    `Memórias para consolidar: ${cleanMemories.join(' | ')}`,
    `Responda apenas com a frase final, sem aspas ou marcadores.`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const gemmaSummary = await callGemmaWithRateLimit(systemPrompt, userPrompt, 90, 'autonomous');
    if (gemmaSummary?.text) {
      return gemmaSummary.text;
    }
  } catch {
    // Fall back deterministically
  }

  const latest = cleanMemories[cleanMemories.length - 1];
  const basePrefix = previousSummary
    ? `${previousSummary.replace(/\.+$/, '')}; recentemente, `
    : `${npcName} `;
  const normalizedLatest = latest.charAt(0).toLowerCase() + latest.slice(1);
  const combined = `${basePrefix}${normalizedLatest}`.replace(/\.+$/, '');
  return `${combined}.`;
}
