export type AiProviderId =
  | 'ollama'
  | 'lmstudio'
  | 'openai_compatible'
  | 'openrouter'
  | 'gemini'
  | 'groq';

export type AiProviderMode = 'local' | 'cloud';

export interface AiModelSuggestion {
  id: string;
  label: string;
  tag: 'leve' | 'rp-livre' | 'geral' | 'rapido';
}

export interface AiProviderPreset {
  id: AiProviderId;
  name: string;
  mode: AiProviderMode;
  defaultBaseUrl: string;
  defaultModel: string;
  requiresApiKey: boolean;
  keyUrl?: string;
  downloadUrl?: string;
  badge: string;
  models: AiModelSuggestion[];
}

export interface AiConfig {
  enabled: boolean;
  provider: AiProviderId;
  baseUrl: string;
  model: string;
  apiKey: string;
  temperature: number;
  maxTokens: number;
  defaultUserPersona: string;
  /** Chaves por provedor salvas localmente para troca rápida sem perder a chave anterior. */
  keysByProvider: Partial<Record<AiProviderId, string>>;
  /** Modelos escolhidos por provedor para troca rápida. */
  modelsByProvider: Partial<Record<AiProviderId, string>>;
  /** URLs customizadas por provedor local. */
  baseUrlsByProvider: Partial<Record<AiProviderId, string>>;
}

export interface AiChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
  /** Data URL (image/jpeg, image/png, image/webp) opcional para modelos multimodais (ex.: fotos de lousa). */
  imageDataUrl?: string;
}

export interface AiCompletionOptions {
  messages: AiChatMessage[];
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  responseFormat?: 'text' | 'json';
}

export type AiErrorCode =
  | 'disabled'
  | 'not_configured'
  | 'network'
  | 'cors'
  | 'auth'
  | 'rate_limit'
  | 'api_error'
  | 'timeout'
  | 'empty';

export type AiCompletionResult =
  | {
      ok: true;
      text: string;
      model: string;
      provider: AiProviderId;
      likelyRefusal: boolean;
    }
  | {
      ok: false;
      code: AiErrorCode;
      message: string;
      hint?: string;
    };

export interface AiConnectionTestResult {
  ok: boolean;
  latencyMs: number;
  message: string;
  hint?: string;
  modelsDetected?: string[];
}

export const AI_PROVIDER_PRESETS: Record<AiProviderId, AiProviderPreset> = {
  ollama: {
    id: 'ollama',
    name: 'Ollama (Local)',
    mode: 'local',
    defaultBaseUrl: 'http://127.0.0.1:11434/v1',
    defaultModel: 'gemma4:e2b',
    requiresApiKey: false,
    downloadUrl: 'https://ollama.com/download',
    badge: 'Gratuito • Offline • Sem censura',
    models: [
      { id: 'gemma4:e2b', label: 'Gemma 4 E2B', tag: 'leve' },
      { id: 'llama3.2:3b', label: 'Llama 3.2 3B', tag: 'leve' },
      { id: 'dolphin-mistral:7b', label: 'Dolphin Mistral 7B', tag: 'rp-livre' },
      { id: 'dolphin-llama3:8b', label: 'Dolphin Llama 3 8B', tag: 'rp-livre' },
      { id: 'qwen2.5:7b', label: 'Qwen 2.5 7B', tag: 'geral' },
    ],
  },
  lmstudio: {
    id: 'lmstudio',
    name: 'LM Studio (Local)',
    mode: 'local',
    defaultBaseUrl: 'http://127.0.0.1:1234/v1',
    defaultModel: 'local-model',
    requiresApiKey: false,
    downloadUrl: 'https://lmstudio.ai',
    badge: 'Gratuito • Interface visual',
    models: [
      { id: 'local-model', label: 'Modelo ativo no LM Studio', tag: 'geral' },
      { id: 'dolphin-2.9-llama3-8b', label: 'Dolphin 2.9 Llama3 8B', tag: 'rp-livre' },
      { id: 'gemma-3-4b-it', label: 'Gemma 3 4B', tag: 'leve' },
    ],
  },
  openai_compatible: {
    id: 'openai_compatible',
    name: 'Local / OpenAI-Compatible',
    mode: 'local',
    defaultBaseUrl: 'http://127.0.0.1:8080/v1',
    defaultModel: 'local-model',
    requiresApiKey: false,
    badge: 'KoboldCpp • llama.cpp • Custom',
    models: [{ id: 'local-model', label: 'Modelo do servidor local', tag: 'geral' }],
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    mode: 'cloud',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'nousresearch/hermes-3-llama-3.1-405b:free',
    requiresApiKey: true,
    keyUrl: 'https://openrouter.ai/keys',
    badge: 'Modelos livres & RP',
    models: [
      { id: 'nousresearch/hermes-3-llama-3.1-405b:free', label: 'Hermes 3 405B (Free)', tag: 'rp-livre' },
      { id: 'mistralai/mistral-small-3.1-24b-instruct:free', label: 'Mistral Small 3.1 (Free)', tag: 'rp-livre' },
      { id: 'deepseek/deepseek-chat-v3-0324:free', label: 'DeepSeek V3 (Free)', tag: 'geral' },
      { id: 'gryphe/mythomax-l2-13b', label: 'MythoMax L2 13B', tag: 'rp-livre' },
    ],
  },
  gemini: {
    id: 'gemini',
    name: 'Google AI Studio (Gemini)',
    mode: 'cloud',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-2.5-flash',
    requiresApiKey: true,
    keyUrl: 'https://aistudio.google.com/apikey',
    badge: 'Visão & Multimodal',
    models: [
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', tag: 'rapido' },
      { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash', tag: 'rapido' },
      { id: 'gemma-3-27b-it', label: 'Gemma 3 27B IT', tag: 'geral' },
    ],
  },
  groq: {
    id: 'groq',
    name: 'Groq',
    mode: 'cloud',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    requiresApiKey: true,
    keyUrl: 'https://console.groq.com/keys',
    badge: 'Ultra rápido',
    models: [
      { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B', tag: 'rapido' },
      { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B Instant', tag: 'leve' },
      { id: 'meta-llama/llama-4-scout-17b-16e-instruct', label: 'Llama 4 Scout 17B', tag: 'geral' },
    ],
  },
};

export const AI_PROVIDER_LIST: AiProviderPreset[] = [
  AI_PROVIDER_PRESETS.ollama,
  AI_PROVIDER_PRESETS.lmstudio,
  AI_PROVIDER_PRESETS.openai_compatible,
  AI_PROVIDER_PRESETS.openrouter,
  AI_PROVIDER_PRESETS.gemini,
  AI_PROVIDER_PRESETS.groq,
];

const AI_CONFIG_STORAGE_KEY = 'odira_ai_config_v1';
export const AI_CONFIG_CHANGED_EVENT = 'odira:ai-config-changed';
export const OPEN_AI_SETTINGS_EVENT = 'odira:open-ai-settings';

export function createDefaultAiConfig(): AiConfig {
  return {
    enabled: false,
    provider: 'ollama',
    baseUrl: AI_PROVIDER_PRESETS.ollama.defaultBaseUrl,
    model: AI_PROVIDER_PRESETS.ollama.defaultModel,
    apiKey: '',
    temperature: 0.8,
    maxTokens: 1024,
    defaultUserPersona: 'Viajante',
    keysByProvider: {},
    modelsByProvider: {},
    baseUrlsByProvider: {},
  };
}

function isValidProviderId(value: unknown): value is AiProviderId {
  return typeof value === 'string' && value in AI_PROVIDER_PRESETS;
}

export function loadAiConfig(): AiConfig {
  const defaults = createDefaultAiConfig();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(AI_CONFIG_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AiConfig>;
    const provider: AiProviderId = isValidProviderId(parsed.provider)
      ? parsed.provider
      : defaults.provider;
    const preset = AI_PROVIDER_PRESETS[provider];
    const keysByProvider =
      parsed.keysByProvider && typeof parsed.keysByProvider === 'object'
        ? { ...parsed.keysByProvider }
        : {};
    const modelsByProvider =
      parsed.modelsByProvider && typeof parsed.modelsByProvider === 'object'
        ? { ...parsed.modelsByProvider }
        : {};
    const baseUrlsByProvider =
      parsed.baseUrlsByProvider && typeof parsed.baseUrlsByProvider === 'object'
        ? { ...parsed.baseUrlsByProvider }
        : {};

    const apiKey =
      typeof parsed.apiKey === 'string'
        ? parsed.apiKey
        : keysByProvider[provider] ?? '';
    const model =
      typeof parsed.model === 'string' && parsed.model.trim()
        ? parsed.model.trim()
        : modelsByProvider[provider] || preset.defaultModel;
    const baseUrl =
      typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim()
        ? parsed.baseUrl.trim()
        : baseUrlsByProvider[provider] || preset.defaultBaseUrl;

    return {
      enabled: Boolean(parsed.enabled),
      provider,
      baseUrl,
      model,
      apiKey,
      temperature:
        typeof parsed.temperature === 'number' && Number.isFinite(parsed.temperature)
          ? Math.max(0, Math.min(2, parsed.temperature))
          : defaults.temperature,
      maxTokens:
        typeof parsed.maxTokens === 'number' && Number.isFinite(parsed.maxTokens)
          ? Math.max(64, Math.min(8192, Math.round(parsed.maxTokens)))
          : defaults.maxTokens,
      defaultUserPersona:
        typeof parsed.defaultUserPersona === 'string' && parsed.defaultUserPersona.trim()
          ? parsed.defaultUserPersona.trim()
          : defaults.defaultUserPersona,
      keysByProvider,
      modelsByProvider,
      baseUrlsByProvider,
    };
  } catch {
    return defaults;
  }
}

export function saveAiConfig(next: AiConfig): void {
  if (typeof window === 'undefined') return;
  const normalized: AiConfig = {
    ...next,
    keysByProvider: {
      ...next.keysByProvider,
      [next.provider]: next.apiKey,
    },
    modelsByProvider: {
      ...next.modelsByProvider,
      [next.provider]: next.model,
    },
    baseUrlsByProvider: {
      ...next.baseUrlsByProvider,
      [next.provider]: next.baseUrl,
    },
  };
  try {
    window.localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota issues safely
  }
  window.dispatchEvent(new CustomEvent(AI_CONFIG_CHANGED_EVENT, { detail: normalized }));
}

export function switchAiProvider(current: AiConfig, nextProvider: AiProviderId): AiConfig {
  const preset = AI_PROVIDER_PRESETS[nextProvider];
  const keysByProvider = {
    ...current.keysByProvider,
    [current.provider]: current.apiKey,
  };
  const modelsByProvider = {
    ...current.modelsByProvider,
    [current.provider]: current.model,
  };
  const baseUrlsByProvider = {
    ...current.baseUrlsByProvider,
    [current.provider]: current.baseUrl,
  };
  return {
    ...current,
    provider: nextProvider,
    baseUrl: baseUrlsByProvider[nextProvider] || preset.defaultBaseUrl,
    model: modelsByProvider[nextProvider] || preset.defaultModel,
    apiKey: keysByProvider[nextProvider] ?? '',
    keysByProvider,
    modelsByProvider,
    baseUrlsByProvider,
  };
}

export function subscribeAiConfig(listener: (config: AiConfig) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onCustom = (evt: Event) => {
    const detail = (evt as CustomEvent<AiConfig>).detail;
    listener(detail ?? loadAiConfig());
  };
  const onStorage = (evt: StorageEvent) => {
    if (evt.key === AI_CONFIG_STORAGE_KEY) {
      listener(loadAiConfig());
    }
  };
  window.addEventListener(AI_CONFIG_CHANGED_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(AI_CONFIG_CHANGED_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

export function openAiSettings(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_AI_SETTINGS_EVENT));
}

export function isAiReady(config?: AiConfig): boolean {
  const cfg = config ?? loadAiConfig();
  if (!cfg.enabled) return false;
  const preset = AI_PROVIDER_PRESETS[cfg.provider];
  if (!cfg.model.trim() || !cfg.baseUrl.trim()) return false;
  if (preset.requiresApiKey && !cfg.apiKey.trim()) return false;
  return true;
}

const REFUSAL_PATTERNS: ReadonlyArray<RegExp> = [
  /as an ai(?: language model)?,?\s+i (?:cannot|can't|am unable to)/i,
  /i(?:'m| am) sorry,?\s+(?:but )?i (?:cannot|can't) (?:assist|fulfill|generate|engage|comply)/i,
  /i cannot (?:fulfill|generate|create|engage in|write) (?:this|explicit|nsfw|sexual|mature)/i,
  /como uma? (?:modelo de )?ia,?\s+(?:não posso|nao posso)/i,
  /desculpe,?\s+(?:mas )?(?:não posso|nao posso) (?:gerar|criar|escrever|atender|participar)/i,
  /conteúdo (?:explícito|inapropriado|sexual|adulto) viola/i,
  /against my (?:safety|content) (?:guidelines|policy)/i,
];

export function detectLikelyServerRefusal(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 600) return false;
  return REFUSAL_PATTERNS.some((rx) => rx.test(trimmed));
}

function stripTrailingSlash(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], base64: match[2] };
}

interface OpenAiChatResponse {
  choices?: Array<{
    message?: { content?: string | Array<{ type?: string; text?: string }> };
  }>;
  error?: { message?: string };
}

interface GeminiGenerateResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    finishReason?: string;
  }>;
  promptFeedback?: { blockReason?: string };
  error?: { message?: string };
}

interface OllamaNativeChatResponse {
  message?: { content?: string };
  error?: string;
}

async function callGeminiApi(
  cfg: AiConfig,
  options: AiCompletionOptions,
  signal: AbortSignal
): Promise<AiCompletionResult> {
  const base = stripTrailingSlash(cfg.baseUrl || AI_PROVIDER_PRESETS.gemini.defaultBaseUrl);
  const model = encodeURIComponent(cfg.model.trim());
  const url = `${base}/models/${model}:generateContent?key=${encodeURIComponent(cfg.apiKey.trim())}`;

  const systemParts: string[] = [];
  const contents: Array<{
    role: 'user' | 'model';
    parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }>;
  }> = [];

  for (const msg of options.messages) {
    if (msg.role === 'system') {
      if (msg.content.trim()) systemParts.push(msg.content.trim());
      continue;
    }
    const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
    if (msg.content.trim()) {
      parts.push({ text: msg.content });
    }
    if (msg.imageDataUrl) {
      const parsed = parseDataUrl(msg.imageDataUrl);
      if (parsed) {
        parts.push({ inlineData: { mimeType: parsed.mimeType, data: parsed.base64 } });
      }
    }
    if (parts.length === 0) continue;
    contents.push({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts,
    });
  }

  if (contents.length === 0) {
    contents.push({ role: 'user', parts: [{ text: 'Olá.' }] });
  }

  const body: Record<string, unknown> = {
    contents,
    generationConfig: {
      temperature: options.temperature ?? cfg.temperature,
      maxOutputTokens: options.maxTokens ?? cfg.maxTokens,
      ...(options.responseFormat === 'json' ? { responseMimeType: 'application/json' } : {}),
    },
    safetySettings: [
      { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
      { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
      { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
      { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
    ],
  };

  if (systemParts.length > 0) {
    body.systemInstruction = { parts: [{ text: systemParts.join('\n\n') }] };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });

  const data = (await res.json().catch(() => ({}))) as GeminiGenerateResponse;
  if (!res.ok) {
    const msg = data.error?.message || `Erro HTTP ${res.status} no Google AI Studio.`;
    return {
      ok: false,
      code: res.status === 401 || res.status === 403 ? 'auth' : res.status === 429 ? 'rate_limit' : 'api_error',
      message: msg,
    };
  }

  if (data.promptFeedback?.blockReason) {
    return {
      ok: true,
      text: `[Bloqueado pelo filtro do provedor Gemini: ${data.promptFeedback.blockReason}]`,
      model: cfg.model,
      provider: cfg.provider,
      likelyRefusal: true,
    };
  }

  const text =
    data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim() ?? '';

  if (!text) {
    const finishReason = data.candidates?.[0]?.finishReason;
    if (finishReason === 'SAFETY' || finishReason === 'PROHIBITED_CONTENT') {
      return {
        ok: true,
        text: `[Resposta bloqueada pelo filtro do servidor Gemini (${finishReason}).]`,
        model: cfg.model,
        provider: cfg.provider,
        likelyRefusal: true,
      };
    }
    return {
      ok: false,
      code: 'empty',
      message: 'A IA retornou uma resposta vazia.',
    };
  }

  return {
    ok: true,
    text,
    model: cfg.model,
    provider: cfg.provider,
    likelyRefusal: detectLikelyServerRefusal(text),
  };
}

async function callOpenAiCompatibleApi(
  cfg: AiConfig,
  options: AiCompletionOptions,
  signal: AbortSignal
): Promise<AiCompletionResult> {
  const base = stripTrailingSlash(cfg.baseUrl);
  const endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (cfg.apiKey.trim()) {
    headers.Authorization = `Bearer ${cfg.apiKey.trim()}`;
  }
  if (cfg.provider === 'openrouter') {
    headers['HTTP-Referer'] = typeof window !== 'undefined' ? window.location.origin : 'https://o-dira.local';
    headers['X-Title'] = 'O-Dira';
  }

  const formattedMessages = options.messages.map((m) => {
    if (m.imageDataUrl && m.role === 'user') {
      return {
        role: m.role,
        content: [
          { type: 'text', text: m.content },
          { type: 'image_url', image_url: { url: m.imageDataUrl } },
        ],
      };
    }
    return { role: m.role, content: m.content };
  });

  const payload: Record<string, unknown> = {
    model: cfg.model.trim(),
    messages: formattedMessages,
    temperature: options.temperature ?? cfg.temperature,
    max_tokens: options.maxTokens ?? cfg.maxTokens,
    stream: false,
  };

  if (options.responseFormat === 'json' && cfg.provider !== 'ollama') {
    payload.response_format = { type: 'json_object' };
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal,
  });

  // Fallback para Ollama nativo (/api/chat) caso /v1/chat/completions retorne 404
  if (res.status === 404 && cfg.provider === 'ollama') {
    const rootBase = base.replace(/\/v1$/i, '');
    const nativeRes = await fetch(`${rootBase}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: cfg.model.trim(),
        messages: options.messages.map((m) => ({
          role: m.role,
          content: m.content,
          ...(m.imageDataUrl ? { images: [parseDataUrl(m.imageDataUrl)?.base64].filter(Boolean) } : {}),
        })),
        stream: false,
        options: {
          temperature: options.temperature ?? cfg.temperature,
          num_predict: options.maxTokens ?? cfg.maxTokens,
        },
      }),
      signal,
    });
    const nativeData = (await nativeRes.json().catch(() => ({}))) as OllamaNativeChatResponse;
    if (!nativeRes.ok) {
      return {
        ok: false,
        code: 'api_error',
        message: nativeData.error || `Erro HTTP ${nativeRes.status} no Ollama.`,
      };
    }
    const text = nativeData.message?.content?.trim() ?? '';
    if (!text) {
      return { ok: false, code: 'empty', message: 'O Ollama retornou resposta vazia.' };
    }
    return {
      ok: true,
      text,
      model: cfg.model,
      provider: cfg.provider,
      likelyRefusal: detectLikelyServerRefusal(text),
    };
  }

  const data = (await res.json().catch(() => ({}))) as OpenAiChatResponse;
  if (!res.ok) {
    const msg = data.error?.message || `Erro HTTP ${res.status} no provedor de IA.`;
    return {
      ok: false,
      code:
        res.status === 401 || res.status === 403
          ? 'auth'
          : res.status === 429
            ? 'rate_limit'
            : 'api_error',
      message: msg,
    };
  }

  const rawContent = data.choices?.[0]?.message?.content;
  const text =
    typeof rawContent === 'string'
      ? rawContent.trim()
      : Array.isArray(rawContent)
        ? rawContent
            .map((part) => part.text ?? '')
            .join('')
            .trim()
        : '';

  if (!text) {
    return { ok: false, code: 'empty', message: 'A IA retornou uma resposta vazia.' };
  }

  return {
    ok: true,
    text,
    model: cfg.model,
    provider: cfg.provider,
    likelyRefusal: detectLikelyServerRefusal(text),
  };
}

export async function requestAiCompletion(
  options: AiCompletionOptions,
  configOverride?: AiConfig
): Promise<AiCompletionResult> {
  const cfg = configOverride ?? loadAiConfig();
  if (!cfg.enabled) {
    return {
      ok: false,
      code: 'disabled',
      message: 'A IA opcional está desativada.',
      hint: 'Ative e configure um provedor local ou API em Configurações → IA.',
    };
  }
  const preset = AI_PROVIDER_PRESETS[cfg.provider];
  if (!cfg.model.trim() || !cfg.baseUrl.trim()) {
    return {
      ok: false,
      code: 'not_configured',
      message: 'Endpoint ou modelo de IA não configurado.',
      hint: 'Defina o modelo e o endereço em Configurações → IA.',
    };
  }
  if (preset.requiresApiKey && !cfg.apiKey.trim()) {
    return {
      ok: false,
      code: 'not_configured',
      message: `Chave de API necessária para ${preset.name}.`,
      hint: 'Cole sua chave em Configurações → IA (salva apenas localmente).',
    };
  }

  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? 45000;
  let timedOut = false;
  const timer = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  options.signal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    if (cfg.provider === 'gemini') {
      return await callGeminiApi(cfg, options, controller.signal);
    }
    return await callOpenAiCompatibleApi(cfg, options, controller.signal);
  } catch (err) {
    if (timedOut) {
      return {
        ok: false,
        code: 'timeout',
        message: 'A IA demorou demais para responder.',
        hint:
          preset.mode === 'local'
            ? 'Verifique se o modelo local já terminou de carregar ou teste um modelo mais leve.'
            : 'Tente novamente em alguns segundos.',
      };
    }
    if (options.signal?.aborted) {
      return { ok: false, code: 'timeout', message: 'Requisição cancelada.' };
    }
    const isLocal = preset.mode === 'local';
    const rawMsg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      code: isLocal ? 'cors' : 'network',
      message: isLocal
        ? `Não foi possível conectar ao servidor local (${cfg.baseUrl}).`
        : `Falha de rede ao conectar em ${preset.name}: ${rawMsg}`,
      hint:
        cfg.provider === 'ollama'
          ? 'Confirme se o Ollama está rodando e se OLLAMA_ORIGINS="*" foi configurado para liberar CORS no navegador.'
          : isLocal
            ? 'Confirme se o servidor local (LM Studio / OpenAI-compatible) está ativo e com CORS liberado.'
            : 'Verifique sua conexão com a internet e a chave da API.',
    };
  } finally {
    globalThis.clearTimeout(timer);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }
}

async function probeLocalModels(cfg: AiConfig): Promise<string[]> {
  const preset = AI_PROVIDER_PRESETS[cfg.provider];
  if (preset.mode !== 'local') return [];
  const base = stripTrailingSlash(cfg.baseUrl);
  try {
    if (cfg.provider === 'ollama') {
      const rootBase = base.replace(/\/v1$/i, '');
      const res = await fetch(`${rootBase}/api/tags`, { method: 'GET' });
      if (res.ok) {
        const data = (await res.json()) as { models?: Array<{ name?: string }> };
        return (data.models ?? [])
          .map((m) => m.name?.trim() ?? '')
          .filter(Boolean);
      }
    }
    const res = await fetch(`${base}/models`, { method: 'GET' });
    if (res.ok) {
      const data = (await res.json()) as { data?: Array<{ id?: string }> };
      return (data.data ?? [])
        .map((m) => m.id?.trim() ?? '')
        .filter(Boolean);
    }
  } catch {
    // Silent fallback
  }
  return [];
}

export async function testAiConnection(
  configOverride?: AiConfig
): Promise<AiConnectionTestResult> {
  const cfg = configOverride ?? loadAiConfig();
  const started = performance.now();
  const [modelsDetected, result] = await Promise.all([
    probeLocalModels(cfg),
    requestAiCompletion(
      {
        messages: [
          {
            role: 'user',
            content: 'Responda apenas com a palavra: OK',
          },
        ],
        temperature: 0,
        maxTokens: 16,
        timeoutMs: 18000,
      },
      { ...cfg, enabled: true }
    ),
  ]);
  const latencyMs = Math.max(1, Math.round(performance.now() - started));

  if (result.ok) {
    return {
      ok: true,
      latencyMs,
      message: `Conectado a ${AI_PROVIDER_PRESETS[cfg.provider].name} (${cfg.model}) em ${latencyMs}ms.`,
      modelsDetected,
    };
  }

  return {
    ok: false,
    latencyMs,
    message: result.message,
    hint: result.hint,
    modelsDetected,
  };
}

export function extractJsonFromAiText<T>(raw: string): T | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    // Tenta extrair o primeiro objeto ou array JSON balanceado
    const firstObj = candidate.indexOf('{');
    const firstArr = candidate.indexOf('[');
    const start =
      firstObj === -1
        ? firstArr
        : firstArr === -1
          ? firstObj
          : Math.min(firstObj, firstArr);
    if (start === -1) return null;
    const endObj = candidate.lastIndexOf('}');
    const endArr = candidate.lastIndexOf(']');
    const end = Math.max(endObj, endArr);
    if (end <= start) return null;
    try {
      return JSON.parse(candidate.slice(start, end + 1)) as T;
    } catch {
      return null;
    }
  }
}
