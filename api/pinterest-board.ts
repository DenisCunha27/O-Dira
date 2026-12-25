/**
 * Serverless Function: /api/pinterest-board
 *
 * Fetches all pins from a public Pinterest board (or section / single pin / pin.it short link)
 * with pagination support (`nextCursor`) to stay well within Vercel's 10s Hobby timeout.
 * Also provides an SSRF-safe `?proxyImage=` endpoint strictly allowlisted to `*.pinimg.com`
 * so the browser can always download high-res blobs into IndexedDB offline storage.
 */

export interface PinterestPinResult {
  id: string;
  title: string;
  imageUrl: string;
  thumbUrl: string;
}

export interface PinterestCursor {
  boardId: string;
  sourceUrl: string;
  bookmark: string;
  cookie: string;
  pwsHandler: string;
  sectionId?: string;
}

export interface PinterestBoardResponse {
  ok: boolean;
  boardName: string;
  boardId?: string;
  totalPinCount?: number;
  pins: PinterestPinResult[];
  hasMore: boolean;
  nextCursor?: PinterestCursor;
  error?: string;
}

interface ServerlessReq {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ServerlessRes {
  status: (code: number) => ServerlessRes;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
  send: (body: unknown) => void;
}

const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export function isAllowedPinterestHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === 'pin.it' || /(^|\.)pinterest\.[a-z.]{2,6}$/i.test(h);
}

/**
 * Resolves a redirect `Location` header relative to `currentUrl` and validates
 * that the target stays strictly on HTTP(S) and an allowlisted Pinterest host
 * (prevents SSRF via arbitrary redirects on `pin.it` short links).
 */
export function resolveSafeRedirectTarget(
  currentUrl: string,
  locationHeader: string | null
): string | null {
  if (!locationHeader || !locationHeader.trim()) return null;
  try {
    const resolved = new URL(locationHeader.trim(), currentUrl);
    if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') return null;
    if (!isAllowedPinterestHost(resolved.hostname)) return null;
    return resolved.toString();
  } catch {
    return null;
  }
}

export function isAllowedPinimgHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === 'i.pinimg.com' || h.endsWith('.pinimg.com');
}

export function normalizePinimgUrl(url: string, size: 'originals' | '736x' | '236x' = '736x'): string {
  if (!url) return '';
  const clean = url.trim().replace(/^http:\/\//i, 'https://');
  if (!clean.includes('pinimg.com')) return clean;
  return clean.replace(/\/(?:\d+x|originals)\//i, `/${size}/`);
}

export interface ParsedPinterestTarget {
  kind: 'board' | 'section' | 'pin' | 'short';
  username?: string;
  boardSlug?: string;
  sectionSlug?: string;
  pinId?: string;
  normalizedUrl: string;
}

export function parsePinterestUrl(rawUrl: string): ParsedPinterestTarget | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!isAllowedPinterestHost(parsed.hostname)) return null;

    if (parsed.hostname.toLowerCase() === 'pin.it') {
      return { kind: 'short', normalizedUrl: parsed.toString() };
    }

    const parts = parsed.pathname
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);

    if (parts[0] === 'pin' && parts[1]) {
      return {
        kind: 'pin',
        pinId: parts[1],
        normalizedUrl: `https://www.pinterest.com/pin/${parts[1]}/`,
      };
    }

    const reserved = new Set([
      'ideas',
      'search',
      'explore',
      'today',
      'settings',
      'login',
      'signup',
      'business',
      '_',
      'resource',
    ]);
    if (parts.length >= 2 && !reserved.has(parts[0].toLowerCase())) {
      const username = parts[0];
      const boardSlug = parts[1];
      const sectionSlug = parts[2] && parts[2] !== '_saved' ? parts[2] : undefined;
      return {
        kind: sectionSlug ? 'section' : 'board',
        username,
        boardSlug,
        sectionSlug,
        normalizedUrl: sectionSlug
          ? `https://www.pinterest.com/${username}/${boardSlug}/${sectionSlug}/`
          : `https://www.pinterest.com/${username}/${boardSlug}/`,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function extractCookiesFromHeaders(headers: Headers): string {
  const anyHeaders = headers as unknown as { getSetCookie?: () => string[] };
  const rawList =
    typeof anyHeaders.getSetCookie === 'function'
      ? anyHeaders.getSetCookie()
      : headers.get('set-cookie')
        ? [headers.get('set-cookie') as string]
        : [];
  const pairs: string[] = [];
  for (const raw of rawList) {
    const first = raw.split(';')[0]?.trim();
    if (first && first.includes('=')) pairs.push(first);
  }
  return pairs.join('; ');
}

function extractPinFromNode(node: Record<string, unknown>): PinterestPinResult | null {
  const id = typeof node.id === 'string' || typeof node.id === 'number' ? String(node.id) : '';
  const images = node.images as Record<string, { url?: string }> | undefined;
  let rawUrl =
    images?.orig?.url ||
    images?.['736x']?.url ||
    images?.['564x']?.url ||
    images?.['474x']?.url ||
    images?.['236x']?.url ||
    (typeof node.image_large_url === 'string' ? node.image_large_url : '') ||
    (typeof node.imageUrl === 'string' ? node.imageUrl : '');

  if (!rawUrl) return null;
  rawUrl = rawUrl.replace(/^http:\/\//i, 'https://');
  if (!rawUrl.startsWith('https://')) return null;

  const title =
    (typeof node.title === 'string' && node.title.trim()) ||
    (typeof node.grid_title === 'string' && node.grid_title.trim()) ||
    (typeof node.description === 'string' && node.description.trim().slice(0, 80)) ||
    `Pin ${id || ''}`.trim();

  return {
    id: id || rawUrl,
    title,
    imageUrl: normalizePinimgUrl(rawUrl, '736x'),
    thumbUrl: normalizePinimgUrl(rawUrl, '236x'),
  };
}

export function collectPinsFromPwsJson(
  root: unknown,
  outMap: Map<string, PinterestPinResult>,
  meta: { boardId?: string; boardName?: string; totalPinCount?: number; bookmark?: string; sectionId?: string }
): void {
  const visited = new Set<unknown>();
  const walk = (val: unknown) => {
    if (!val || typeof val !== 'object' || visited.has(val)) return;
    visited.add(val);
    if (Array.isArray(val)) {
      for (const item of val) walk(item);
      return;
    }
    const obj = val as Record<string, unknown>;

    if (
      typeof obj.type === 'string' &&
      obj.type === 'board' &&
      typeof obj.id === 'string' &&
      typeof obj.name === 'string'
    ) {
      if (!meta.boardId) meta.boardId = obj.id;
      if (!meta.boardName) meta.boardName = obj.name;
      if (typeof obj.pin_count === 'number' && !meta.totalPinCount) {
        meta.totalPinCount = obj.pin_count;
      }
    }

    if (
      typeof obj.type === 'string' &&
      obj.type === 'boardsection' &&
      typeof obj.id === 'string'
    ) {
      if (!meta.sectionId) meta.sectionId = obj.id;
      if (typeof obj.title === 'string' && !meta.boardName) {
        meta.boardName = obj.title;
      }
    }

    if (Array.isArray(obj.bookmarks) && typeof obj.bookmarks[0] === 'string' && !meta.bookmark) {
      const bm = obj.bookmarks[0];
      if (bm && bm !== '-end-') meta.bookmark = bm;
    }

    if (
      (obj.type === 'pin' || obj.images) &&
      typeof obj.images === 'object' &&
      obj.images !== null
    ) {
      const extracted = extractPinFromNode(obj);
      if (extracted && !outMap.has(extracted.imageUrl)) {
        outMap.set(extracted.imageUrl, extracted);
      }
    }

    for (const child of Object.values(obj)) {
      if (child && typeof child === 'object') walk(child);
    }
  };
  walk(root);
}

export function extractPinsFromBoardHtml(html: string): {
  pins: PinterestPinResult[];
  boardId?: string;
  boardName?: string;
  totalPinCount?: number;
  bookmark?: string;
  sectionId?: string;
} {
  const pinsMap = new Map<string, PinterestPinResult>();
  const meta: {
    boardId?: string;
    boardName?: string;
    totalPinCount?: number;
    bookmark?: string;
    sectionId?: string;
  } = {};

  const scriptPatterns = [
    /<script[^>]*id="__PWS_INITIAL_PROPS__"[^>]*>([\s\S]*?)<\/script>/i,
    /<script[^>]*id="__PWS_DATA__"[^>]*>([\s\S]*?)<\/script>/i,
  ];
  for (const re of scriptPatterns) {
    const m = html.match(re);
    if (m?.[1]) {
      try {
        const parsed: unknown = JSON.parse(m[1]);
        collectPinsFromPwsJson(parsed, pinsMap, meta);
      } catch {
        // Ignore malformed inline JSON
      }
    }
  }

  if (!meta.boardName) {
    const ogTitle = html.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i);
    if (ogTitle?.[1]) {
      meta.boardName = ogTitle[1].replace(/\s*\|\s*Pinterest.*$/i, '').trim();
    }
  }

  // Fallback regex for i.pinimg.com images embedded in SSR HTML
  if (pinsMap.size === 0) {
    const imgMatches = html.match(/https:\/\/i\.pinimg\.com\/(?:originals|\d+x)\/[a-zA-Z0-9/_.-]+\.(?:jpg|jpeg|png|webp)/gi) || [];
    for (const rawImg of imgMatches) {
      if (rawImg.includes('/75x75') || rawImg.includes('/30x30')) continue;
      const imageUrl = normalizePinimgUrl(rawImg, '736x');
      if (!pinsMap.has(imageUrl)) {
        pinsMap.set(imageUrl, {
          id: imageUrl,
          title: 'Pin Pinterest',
          imageUrl,
          thumbUrl: normalizePinimgUrl(rawImg, '236x'),
        });
      }
    }
  }

  return {
    pins: Array.from(pinsMap.values()),
    ...meta,
  };
}

async function fetchBoardFeedPage(cursor: PinterestCursor): Promise<{
  pins: PinterestPinResult[];
  nextBookmark?: string;
}> {
  const isSection = Boolean(cursor.sectionId);
  const resourcePath = isSection
    ? '/resource/BoardSectionPinsResource/get/'
    : '/resource/BoardFeedResource/get/';
  const options = isSection
    ? {
        section_id: cursor.sectionId,
        board_id: cursor.boardId,
        page_size: 100,
        bookmarks: [cursor.bookmark],
        field_set_key: 'react_grid_pin',
        prepend: false,
      }
    : {
        board_id: cursor.boardId,
        board_url: cursor.sourceUrl,
        page_size: 100,
        bookmarks: [cursor.bookmark],
        currentFilter: -1,
        field_set_key: 'react_grid_pin',
        filter_section_pins: true,
        is_react_only: true,
        layout: 'default',
        prepend: false,
      };

  const dataParam = encodeURIComponent(JSON.stringify({ options, context: {} }));
  const sourceParam = encodeURIComponent(cursor.sourceUrl);
  const endpoint = `https://www.pinterest.com${resourcePath}?source_url=${sourceParam}&data=${dataParam}&_=${Date.now()}`;

  const res = await fetch(endpoint, {
    headers: {
      'User-Agent': DESKTOP_UA,
      Accept: 'application/json, text/javascript, */*, q=0.01',
      'X-Requested-With': 'XMLHttpRequest',
      'X-Pinterest-AppState': 'active',
      'X-Pinterest-Source-Url': cursor.sourceUrl,
      'X-Pinterest-PWS-Handler': cursor.pwsHandler,
      Referer: `https://www.pinterest.com${cursor.sourceUrl}`,
      ...(cursor.cookie ? { Cookie: cursor.cookie } : {}),
    },
  });

  if (!res.ok) {
    throw new Error(`Pinterest feed HTTP ${res.status}`);
  }

  const json = (await res.json()) as {
    resource_response?: {
      data?: Array<Record<string, unknown>>;
      bookmark?: string;
    };
  };

  const rows = json?.resource_response?.data || [];
  const pins: PinterestPinResult[] = [];
  for (const row of rows) {
    const p = extractPinFromNode(row);
    if (p) pins.push(p);
  }
  const nextBm = json?.resource_response?.bookmark;
  return {
    pins,
    nextBookmark: nextBm && nextBm !== '-end-' ? nextBm : undefined,
  };
}

async function handleImageProxy(rawImageUrl: string, res: ServerlessRes): Promise<void> {
  try {
    const parsed = new URL(rawImageUrl);
    if (parsed.protocol !== 'https:' || !isAllowedPinimgHost(parsed.hostname)) {
      res.status(400).json({ error: 'URL de imagem não permitida para proxy.' });
      return;
    }
    const imgRes = await fetch(parsed.toString(), {
      headers: {
        'User-Agent': DESKTOP_UA,
        Referer: 'https://www.pinterest.com/',
      },
    });
    if (!imgRes.ok) {
      res.status(imgRes.status).json({ error: `Falha ao baixar imagem (${imgRes.status}).` });
      return;
    }
    const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
    const arr = await imgRes.arrayBuffer();
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.status(200).send(Buffer.from(arr));
  } catch {
    res.status(502).json({ error: 'Não foi possível obter a imagem do Pinterest.' });
  }
}

export default async function handler(req: ServerlessReq, res: ServerlessRes): Promise<void> {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  const proxyParam = req.query?.proxyImage;
  const proxyUrl = Array.isArray(proxyParam) ? proxyParam[0] : proxyParam;
  if (req.method === 'GET' && typeof proxyUrl === 'string' && proxyUrl.trim()) {
    await handleImageProxy(proxyUrl.trim(), res);
    return;
  }

  if (req.method !== 'POST' && req.method !== 'GET') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
    url?: string;
    cursor?: PinterestCursor;
  };
  const queryUrl = Array.isArray(req.query?.url) ? req.query?.url[0] : req.query?.url;
  const rawUrl = (body.url || queryUrl || '').trim();
  const startedAt = Date.now();
  const TIME_BUDGET_MS = 6200;
  const PAGE_PIN_CAP = 220;

  try {
    // Continuation page via cursor
    if (body.cursor?.boardId && body.cursor?.bookmark) {
      const pinsMap = new Map<string, PinterestPinResult>();
      let cursor: PinterestCursor | undefined = { ...body.cursor };
      while (cursor && Date.now() - startedAt < TIME_BUDGET_MS && pinsMap.size < PAGE_PIN_CAP) {
        const page = await fetchBoardFeedPage(cursor);
        for (const p of page.pins) {
          if (!pinsMap.has(p.imageUrl)) pinsMap.set(p.imageUrl, p);
        }
        if (page.nextBookmark && page.pins.length > 0) {
          cursor = { ...cursor, bookmark: page.nextBookmark };
        } else {
          cursor = undefined;
        }
      }
      const response: PinterestBoardResponse = {
        ok: true,
        boardName: '',
        boardId: body.cursor.boardId,
        pins: Array.from(pinsMap.values()),
        hasMore: Boolean(cursor),
        ...(cursor ? { nextCursor: cursor } : {}),
      };
      res.status(200).json(response);
      return;
    }

    if (!rawUrl) {
      res.status(400).json({ ok: false, error: 'Informe o link da pasta ou pin do Pinterest.', pins: [], hasMore: false });
      return;
    }

    let parsed = parsePinterestUrl(rawUrl);
    if (!parsed) {
      res.status(400).json({
        ok: false,
        error: 'Link inválido. Cole um link de pasta ou pin do Pinterest (pinterest.com/... ou pin.it/...).',
        pins: [],
        hasMore: false,
      });
      return;
    }

    // Resolve pin.it short URLs safely using manual redirects + strict host allowlist
    if (parsed.kind === 'short') {
      let currentUrl = parsed.normalizedUrl;
      let resolvedTarget: ParsedPinterestTarget | null = null;
      for (let hop = 0; hop < 5; hop += 1) {
        const hopRes = await fetch(currentUrl, {
          redirect: 'manual',
          headers: { 'User-Agent': DESKTOP_UA },
        });
        const location = hopRes.headers.get('location');
        if (hopRes.status >= 300 && hopRes.status < 400 && location) {
          const nextUrl = resolveSafeRedirectTarget(currentUrl, location);
          if (!nextUrl) {
            res.status(400).json({
              ok: false,
              error: 'Redirecionamento bloqueado: destino fora do domínio permitido do Pinterest.',
              pins: [],
              hasMore: false,
            });
            return;
          }
          currentUrl = nextUrl;
          const candidate = parsePinterestUrl(currentUrl);
          if (candidate && candidate.kind !== 'short') {
            resolvedTarget = candidate;
            break;
          }
          continue;
        }
        const candidate = parsePinterestUrl(currentUrl);
        if (candidate && candidate.kind !== 'short') {
          resolvedTarget = candidate;
        }
        break;
      }
      if (!resolvedTarget) {
        res.status(400).json({
          ok: false,
          error: 'Não foi possível resolver o link encurtado pin.it.',
          pins: [],
          hasMore: false,
        });
        return;
      }
      parsed = resolvedTarget;
    }

    // Single Pin
    if (parsed.kind === 'pin') {
      const pinRes = await fetch(parsed.normalizedUrl, {
        headers: { 'User-Agent': DESKTOP_UA, Accept: 'text/html' },
      });
      if (!pinRes.ok) {
        res.status(pinRes.status).json({
          ok: false,
          error: 'Não foi possível acessar esse pin.',
          pins: [],
          hasMore: false,
        });
        return;
      }
      const html = await pinRes.text();
      const extracted = extractPinsFromBoardHtml(html);
      res.status(200).json({
        ok: true,
        boardName: extracted.boardName || 'Pinterest Pin',
        pins: extracted.pins.slice(0, 12),
        hasMore: false,
      } satisfies PinterestBoardResponse);
      return;
    }

    // Board or Board Section
    const pinsMap = new Map<string, PinterestPinResult>();
    let boardName = decodeURIComponent((parsed.sectionSlug || parsed.boardSlug || 'Pinterest').replace(/-/g, ' '));
    let boardId: string | undefined;
    let sectionId: string | undefined;
    let totalPinCount: number | undefined;
    let cookie = '';
    let bookmark: string | undefined;

    // 1. Fetch board HTML for session cookies + __PWS_INITIAL_PROPS__ + bookmark
    const htmlRes = await fetch(parsed.normalizedUrl, {
      headers: {
        'User-Agent': DESKTOP_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
      },
    });
    if (htmlRes.ok) {
      cookie = extractCookiesFromHeaders(htmlRes.headers);
      const html = await htmlRes.text();
      const fromHtml = extractPinsFromBoardHtml(html);
      if (fromHtml.boardName) boardName = fromHtml.boardName;
      if (fromHtml.boardId) boardId = fromHtml.boardId;
      if (fromHtml.sectionId) sectionId = fromHtml.sectionId;
      if (fromHtml.totalPinCount) totalPinCount = fromHtml.totalPinCount;
      if (fromHtml.bookmark) bookmark = fromHtml.bookmark;
      for (const p of fromHtml.pins) {
        if (!pinsMap.has(p.imageUrl)) pinsMap.set(p.imageUrl, p);
      }
    }

    // 2. Fallback / supplement with pidgets API for board metadata & first 50 pins
    if (parsed.username && parsed.boardSlug && !parsed.sectionSlug && pinsMap.size < 20) {
      try {
        const pidgetRes = await fetch(
          `https://api.pinterest.com/v3/pidgets/boards/${encodeURIComponent(parsed.username)}/${encodeURIComponent(parsed.boardSlug)}/pins/`,
          { headers: { 'User-Agent': DESKTOP_UA } }
        );
        if (pidgetRes.ok) {
          const pj = (await pidgetRes.json()) as {
            data?: {
              board?: { id?: string; name?: string; pin_count?: number };
              pins?: Array<Record<string, unknown>>;
            };
          };
          if (pj.data?.board?.id && !boardId) boardId = pj.data.board.id;
          if (pj.data?.board?.name) boardName = pj.data.board.name;
          if (typeof pj.data?.board?.pin_count === 'number' && !totalPinCount) {
            totalPinCount = pj.data.board.pin_count;
          }
          for (const rawPin of pj.data?.pins || []) {
            const p = extractPinFromNode(rawPin);
            if (p && !pinsMap.has(p.imageUrl)) pinsMap.set(p.imageUrl, p);
          }
        }
      } catch {
        // Non-fatal fallback
      }
    }

    // 3. Paginate BoardFeedResource/BoardSectionPinsResource within budget
    const sourceUrl = parsed.sectionSlug
      ? `/${parsed.username}/${parsed.boardSlug}/${parsed.sectionSlug}/`
      : `/${parsed.username}/${parsed.boardSlug}/`;
    const pwsHandler = parsed.sectionSlug
      ? 'www/[username]/[slug]/[section_slug].js'
      : 'www/[username]/[slug].js';

    let nextCursor: PinterestCursor | undefined =
      boardId && bookmark
        ? {
            boardId,
            sourceUrl,
            bookmark,
            cookie,
            pwsHandler,
            ...(sectionId ? { sectionId } : {}),
          }
        : undefined;

    while (nextCursor && Date.now() - startedAt < TIME_BUDGET_MS && pinsMap.size < PAGE_PIN_CAP) {
      try {
        const page = await fetchBoardFeedPage(nextCursor);
        const prevCount = pinsMap.size;
        for (const p of page.pins) {
          if (!pinsMap.has(p.imageUrl)) pinsMap.set(p.imageUrl, p);
        }
        if (page.nextBookmark && pinsMap.size > prevCount) {
          nextCursor = { ...nextCursor, bookmark: page.nextBookmark };
        } else {
          nextCursor = undefined;
        }
      } catch {
        nextCursor = undefined;
      }
    }

    const pins = Array.from(pinsMap.values());
    if (pins.length === 0) {
      res.status(404).json({
        ok: false,
        boardName,
        pins: [],
        hasMore: false,
        error:
          'Nenhum pin encontrado. Verifique se a pasta é pública (pastas privadas exigem login ou o coletor de 1 clique).',
      } satisfies PinterestBoardResponse);
      return;
    }

    res.status(200).json({
      ok: true,
      boardName,
      boardId,
      totalPinCount: totalPinCount || pins.length,
      pins,
      hasMore: Boolean(nextCursor),
      ...(nextCursor ? { nextCursor } : {}),
    } satisfies PinterestBoardResponse);
  } catch (err) {
    res.status(500).json({
      ok: false,
      boardName: '',
      pins: [],
      hasMore: false,
      error: err instanceof Error ? err.message : 'Erro ao buscar pasta do Pinterest.',
    } satisfies PinterestBoardResponse);
  }
}
