/**
 * Asset URL & Vault deep sanitization utility.
 * Blocks `file://` URLs and local OS filesystem paths (Windows drive letters,
 * UNC shares, POSIX user/system directories) so the browser never triggers
 * SecurityError / "Not allowed to load local resource" failures.
 */

export const LOCAL_FILE_URL_WARNING =
  'Caminhos locais de disco (file://, C:\\, /Users/) são bloqueados pelo navegador por segurança. Reimporte o arquivo usando o seletor de arquivos, o cache IndexedDB ou a Pasta Local do O-DIRÃ.';

export const BLOCKED_ASSET_URL_EVENT = 'odira:blocked-asset-url';

const WINDOWS_DRIVE_PATH_RE = /^[a-zA-Z]:[\\/]/;
const EMBEDDED_WINDOWS_DRIVE_RE = /(?:^|[\s"'(=,])[a-zA-Z]:\\/;
const EMBEDDED_WINDOWS_SLASH_DRIVE_RE = /(?:^|[\s"'(=,])[a-zA-Z]:\/(?:Users|Windows|Program Files|Documents|Downloads|Desktop|OneDrive|Projetos|Temp|AppData)/i;
const WINDOWS_UNC_PATH_RE = /^\\\\[^\\]/;
const POSIX_LOCAL_FS_RE =
  /^\/(?:Users|home|Volumes|mnt|media|root|var|tmp|private|etc|opt|usr|System|Library|Applications|Windows|Program Files)(?:\/|$)/i;
const EMBEDDED_POSIX_USER_RE = /(?:^|[\s"'(=,])\/(?:Users|home)\/[^\s"'<>]+/i;
const TILDE_HOME_PATH_RE = /^~[\\/]/;
const DANGEROUS_PROTOCOL_RE = /^(?:file|javascript|vbscript):/i;
const EMBEDDED_FILE_PROTOCOL_RE = /file:\/\//i;
const SAFE_PROTOCOL_RE = /^(?:https?:|blob:|data:)/i;

let lastEventTimestamp = 0;

export function isBlockedLocalFileUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;

  if (DANGEROUS_PROTOCOL_RE.test(trimmed)) return true;
  if (EMBEDDED_FILE_PROTOCOL_RE.test(trimmed)) return true;
  if (WINDOWS_DRIVE_PATH_RE.test(trimmed)) return true;
  if (EMBEDDED_WINDOWS_DRIVE_RE.test(trimmed)) return true;
  if (EMBEDDED_WINDOWS_SLASH_DRIVE_RE.test(trimmed)) return true;
  if (WINDOWS_UNC_PATH_RE.test(trimmed)) return true;
  if (POSIX_LOCAL_FS_RE.test(trimmed)) return true;
  if (EMBEDDED_POSIX_USER_RE.test(trimmed)) return true;
  if (TILDE_HOME_PATH_RE.test(trimmed)) return true;

  return false;
}

/**
 * Checks whether any string value inside persisted vault data contains
 * `file://`, Windows local paths (`C:\`, `D:\`), or POSIX local paths (`/Users/`, `/home/`).
 */
export function containsBlockedLocalPathString(value: string): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;

  // Never strip valid data URLs (base64 images/audio) or blob URLs
  if (/^(?:data:|blob:)/i.test(trimmed)) return false;

  if (EMBEDDED_FILE_PROTOCOL_RE.test(trimmed)) return true;
  if (/^file:/i.test(trimmed)) return true;
  if (WINDOWS_DRIVE_PATH_RE.test(trimmed)) return true;
  if (EMBEDDED_WINDOWS_DRIVE_RE.test(trimmed)) return true;
  if (EMBEDDED_WINDOWS_SLASH_DRIVE_RE.test(trimmed)) return true;
  if (WINDOWS_UNC_PATH_RE.test(trimmed)) return true;
  if (POSIX_LOCAL_FS_RE.test(trimmed)) return true;
  if (EMBEDDED_POSIX_USER_RE.test(trimmed)) return true;
  if (TILDE_HOME_PATH_RE.test(trimmed)) return true;

  return false;
}

const ASSET_URL_KEY_RE =
  /(?:url|uri|src|href|path|coverimage|cover|avatar|portrait|thumb|photo|banner|backgroundimage|bgimage|media)$/i;

export function isAssetUrlKey(key: string): boolean {
  return ASSET_URL_KEY_RE.test(key.trim());
}

/**
 * Recursively traverses any loaded vault structure (objects & arrays from
 * localStorage, IndexedDB, JSON backups, Google Drive, or Firestore) and
 * replaces any URL/media/asset/path string containing `file://`, Windows paths
 * (`C:\`, `D:\`), or local POSIX paths (`/Users/`, `/home/`) with `""`.
 *
 * User prose fields (`lore`, `content`, `summary`, `title`, `notes`, etc.) are
 * NEVER stripped so writing about file paths or code never causes data loss.
 */
export function deepSanitizeVault<T>(data: T): T {
  const seen = new WeakMap<object, unknown>();

  const walk = (value: unknown, insideAssetKey = false): unknown => {
    if (value === null || value === undefined) return value;

    if (typeof value === 'string') {
      return insideAssetKey && containsBlockedLocalPathString(value) ? '' : value;
    }

    if (typeof value !== 'object') {
      return value;
    }

    if (value instanceof Date) {
      return value;
    }

    if (seen.has(value)) {
      return seen.get(value);
    }

    if (Array.isArray(value)) {
      const sanitizedArr: unknown[] = [];
      seen.set(value, sanitizedArr);
      for (let i = 0; i < value.length; i += 1) {
        sanitizedArr[i] = walk(value[i], insideAssetKey);
      }
      return sanitizedArr;
    }

    // Preserve special non-plain binary/platform objects if any appear
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }

    const sanitizedObj: Record<string, unknown> = {};
    seen.set(value, sanitizedObj);
    for (const [key, propVal] of Object.entries(value as Record<string, unknown>)) {
      const keyIsAsset = isAssetUrlKey(key);
      sanitizedObj[key] = walk(propVal, keyIsAsset);
    }
    return sanitizedObj;
  };

  return walk(data, false) as T;
}

function notifyBlockedAssetUrl(rawUrl: string): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  if (now - lastEventTimestamp < 2500) return;
  lastEventTimestamp = now;
  try {
    window.dispatchEvent(
      new CustomEvent(BLOCKED_ASSET_URL_EVENT, {
        detail: {
          message: LOCAL_FILE_URL_WARNING,
          rawUrl,
        },
      })
    );
  } catch {
    // Ignore in restricted environments
  }
}

/**
 * Sanitizes any URL before it is passed to `src`, `href`, `new Audio()`,
 * or CSS `backgroundImage`.
 *
 * Returns `''` when the URL is a `file://` URI, a local OS filesystem path,
 * or an unsafe protocol, and triggers a friendly warning notification.
 */
export function sanitizeAssetUrl(
  url: string | null | undefined,
  onBlocked?: (warning: string) => void
): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';

  if (isBlockedLocalFileUrl(trimmed)) {
    if (onBlocked) {
      onBlocked(LOCAL_FILE_URL_WARNING);
    } else {
      notifyBlockedAssetUrl(trimmed);
    }
    return '';
  }

  // Allow safe web/browser protocols (http, https, blob, data)
  if (SAFE_PROTOCOL_RE.test(trimmed)) {
    return trimmed;
  }

  // Allow Vite relative imports & public/ root-relative assets (e.g. /favicon.ico, ./img.png)
  if (trimmed.startsWith('/') || trimmed.startsWith('./') || trimmed.startsWith('../')) {
    return trimmed;
  }

  // Block unknown custom schemes (e.g. smb://, ftp://, chrome://)
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    if (onBlocked) {
      onBlocked(LOCAL_FILE_URL_WARNING);
    } else {
      notifyBlockedAssetUrl(trimmed);
    }
    return '';
  }

  return trimmed;
}
