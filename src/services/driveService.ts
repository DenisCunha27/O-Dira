/**
 * Google Drive API v3 service for O-DIRÃ Vault persistence.
 *
 * Folder layout inside user's Google Drive:
 *   O-DIRÃ Vault/
 *     odira-vault.json
 *     books/    (Biblioteca PDF / EPUB files)
 *     media/    (Músico audio tracks/SFX & Visual images/videos)
 *     backups/  (Optional manual/dated JSON backups)
 *
 * Uses the in-memory OAuth access token acquired via Firebase GoogleAuthProvider
 * (`https://www.googleapis.com/auth/drive.file`), caches folderIds, performs
 * hash/diff checks before uploading `odira-vault.json` (8s debounce), and keeps
 * downloaded binary assets cached in IndexedDB.
 */

import type { VaultDatabase } from '../core/types/vault';
import { getBlob, saveBlob } from '../core/store/blobDb';
import { deepSanitizeVault } from '../shared/utils/assetUrlSanitizer';
import { mergeVaultDeterministic } from '../shared/utils/vaultMerge';
import {
  clearDriveAccessToken,
  connectGoogleDriveWithCodeClient,
  DriveReconnectRequiredError,
  getDriveAccessToken,
  getValidDriveToken,
} from './firebaseAuth';

export { connectGoogleDriveWithCodeClient, getValidDriveToken };

export const DRIVE_ROOT_FOLDER_NAME = 'O-DIRÃ Vault';
export const DRIVE_VAULT_FILENAME = 'odira-vault.json';
export const DRIVE_DEBOUNCE_MS = 8_000;

export const DRIVE_SUBFOLDERS = {
  books: 'books',
  media: 'media',
  backups: 'backups',
} as const;

export type DriveSubfolderKey = keyof typeof DRIVE_SUBFOLDERS;

export interface DriveVaultRevisionMeta {
  fileId: string;
  modifiedTime: string | null;
  headRevisionId: string | null;
  md5Checksum: string | null;
}

export interface DriveFolderCache {
  rootFolderId: string;
  booksFolderId: string;
  mediaFolderId: string;
  backupsFolderId: string;
  vaultFileId?: string | null;
  lastRemoteRevision?: DriveVaultRevisionMeta | null;
  cachedAt: string;
}

export interface DriveVaultSaveResult {
  skipped: boolean;
  fileId: string | null;
  hash: string;
  syncedAt: string;
  revision?: DriveVaultRevisionMeta | null;
}

export interface DriveAssetUploadResult {
  driveFileId: string;
  fileName: string;
  mimeType: string;
  size: number;
  syncedAt: string;
}

export class DriveAuthExpiredError extends Error {
  constructor(message = 'Sessão do Google Drive expirada. Conecte novamente para sincronizar.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

export class DriveConflictError extends Error {
  readonly remoteMeta: DriveVaultRevisionMeta;
  readonly localMeta: DriveVaultRevisionMeta | null;

  constructor(
    remoteMeta: DriveVaultRevisionMeta,
    localMeta: DriveVaultRevisionMeta | null,
    message = 'O cofre no Google Drive foi modificado em outro dispositivo ou aba.'
  ) {
    super(message);
    this.name = 'DriveConflictError';
    this.remoteMeta = remoteMeta;
    this.localMeta = localMeta;
  }
}

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const FOLDER_CACHE_PREFIX = 'odira_drive_folders_v1_';

let memoryFolderCache: { key: string; data: DriveFolderCache } | null = null;
let lastSyncedVaultHash: string | null = null;

function getCacheStorageKey(userKey?: string): string {
  return `${FOLDER_CACHE_PREFIX}${(userKey || 'default').replace(/[^a-zA-Z0-9_-]/g, '_')}`;
}

export function readCachedDriveFolders(userKey?: string): DriveFolderCache | null {
  const key = getCacheStorageKey(userKey);
  if (memoryFolderCache && memoryFolderCache.key === key) {
    return memoryFolderCache.data;
  }
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DriveFolderCache;
    if (
      parsed &&
      typeof parsed.rootFolderId === 'string' &&
      typeof parsed.booksFolderId === 'string' &&
      typeof parsed.mediaFolderId === 'string' &&
      typeof parsed.backupsFolderId === 'string'
    ) {
      memoryFolderCache = { key, data: parsed };
      return parsed;
    }
  } catch {
    // Ignore storage read failure
  }
  return null;
}

export function writeCachedDriveFolders(cache: DriveFolderCache, userKey?: string): void {
  const key = getCacheStorageKey(userKey);
  memoryFolderCache = { key, data: cache };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, JSON.stringify(cache));
    }
  } catch {
    // Ignore storage write failure
  }
}

export function clearCachedDriveFolders(userKey?: string): void {
  const key = getCacheStorageKey(userKey);
  if (memoryFolderCache?.key === key) {
    memoryFolderCache = null;
  }
  lastSyncedVaultHash = null;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore
  }
}

const PENDING_DRIVE_SYNC_KEY = 'odira_pending_drive_sync';

export function getPendingDriveSync(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(PENDING_DRIVE_SYNC_KEY) === '1';
  } catch {
    return false;
  }
}

export function setPendingDriveSync(pending: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (pending) {
      localStorage.setItem(PENDING_DRIVE_SYNC_KEY, '1');
    } else {
      localStorage.removeItem(PENDING_DRIVE_SYNC_KEY);
    }
  } catch {
    // Ignore
  }
}

export function hasDriveConnection(): boolean {
  return Boolean(getDriveAccessToken());
}

export function getLastSyncedVaultHash(): string | null {
  return lastSyncedVaultHash;
}

export function setLastSyncedVaultHash(hash: string | null): void {
  lastSyncedVaultHash = hash;
}

/**
 * Computes a deterministic 64-bit hex fingerprint (dual FNV-1a) of a vault payload
 * so unchanged edits never trigger redundant Google Drive uploads.
 */
export function computeVaultHash(payload: unknown): string {
  const str = typeof payload === 'string' ? payload : JSON.stringify(payload ?? null);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i & 0xff) << 1);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}:${str.length}`;
}

export function hasVaultChanged(
  payload: unknown,
  previousHash: string | null
): { changed: boolean; hash: string } {
  const hash = computeVaultHash(payload);
  return {
    changed: previousHash === null || hash !== previousHash,
    hash,
  };
}

export interface DebouncedVaultSaver<T> {
  schedule: (data: T) => void;
  flush: (data: T, force?: boolean) => Promise<boolean>;
  cancel: () => void;
  getLastHash: () => string | null;
  setLastHash: (hash: string | null) => void;
}

/**
 * Pure debounced saver with hash/diff deduplication (defaults to 8 seconds).
 */
export function createDebouncedVaultSaver<T>(
  saveFn: (data: T, hash: string, force: boolean) => Promise<void>,
  delayMs = DRIVE_DEBOUNCE_MS,
  options?: {
    onSkipped?: (hash: string) => void;
    onError?: (err: unknown) => void;
  }
): DebouncedVaultSaver<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let latestHash: string | null = null;

  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const execute = async (data: T, force = false): Promise<boolean> => {
    const { changed, hash } = hasVaultChanged(data, latestHash);
    if (!force && !changed) {
      options?.onSkipped?.(hash);
      return false;
    }
    try {
      await saveFn(data, hash, force);
      latestHash = hash;
      return true;
    } catch (err) {
      options?.onError?.(err);
      throw err;
    }
  };

  const schedule = (data: T) => {
    cancel();
    timer = setTimeout(() => {
      timer = null;
      void execute(data, false).catch(() => undefined);
    }, delayMs);
  };

  const flush = async (data: T, force = false): Promise<boolean> => {
    cancel();
    return execute(data, force);
  };

  return {
    schedule,
    flush,
    cancel,
    getLastHash: () => latestHash,
    setLastHash: (hash) => {
      latestHash = hash;
    },
  };
}

function escapeDriveQueryLiteral(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

const DRIVE_PREVENTIVE_REFRESH_MS = 45 * 60 * 1000; // 45 minutes

let preventiveRefreshTimer: ReturnType<typeof setInterval> | null = null;

function ensurePreventiveDriveRefreshTimer(): void {
  if (typeof window === 'undefined' || preventiveRefreshTimer !== null) return;
  preventiveRefreshTimer = setInterval(() => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (!getDriveAccessToken()) return;
    void getValidDriveToken({ forceRefresh: true }).catch(() => undefined);
  }, DRIVE_PREVENTIVE_REFRESH_MS);
}

ensurePreventiveDriveRefreshTimer();

async function resolveDriveAccessToken(explicitToken?: string | null): Promise<string> {
  if (explicitToken) return explicitToken;
  try {
    return await getValidDriveToken();
  } catch (err) {
    if (err instanceof DriveReconnectRequiredError) {
      throw new DriveAuthExpiredError();
    }
    throw err;
  }
}

async function driveFetch(
  url: string,
  init: RequestInit,
  explicitToken?: string | null
): Promise<Response> {
  const token = await resolveDriveAccessToken(explicitToken);
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(url, { ...init, headers });

  if (response.status === 401) {
    try {
      const freshToken = await getValidDriveToken({ forceRefresh: true });
      const retryHeaders = new Headers(init.headers);
      retryHeaders.set('Authorization', `Bearer ${freshToken}`);
      const retryResponse = await fetch(url, { ...init, headers: retryHeaders });
      if (retryResponse.status === 401) {
        clearDriveAccessToken();
        throw new DriveAuthExpiredError();
      }
      return retryResponse;
    } catch (err) {
      clearDriveAccessToken();
      if (err instanceof DriveAuthExpiredError) throw err;
      throw new DriveAuthExpiredError();
    }
  }

  return response;
}

async function findDriveFileOrFolder(
  params: {
    name: string;
    mimeType?: string;
    parentId?: string;
  },
  explicitToken?: string | null
): Promise<{ id: string; name: string } | null> {
  const clauses = [
    `name = '${escapeDriveQueryLiteral(params.name)}'`,
    'trashed = false',
  ];
  if (params.mimeType) {
    clauses.push(`mimeType = '${escapeDriveQueryLiteral(params.mimeType)}'`);
  }
  if (params.parentId) {
    clauses.push(`'${escapeDriveQueryLiteral(params.parentId)}' in parents`);
  }

  const query = encodeURIComponent(clauses.join(' and '));
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files?q=${query}&fields=files(id,name)&pageSize=5&spaces=drive`,
    { method: 'GET' },
    explicitToken
  );

  if (!res.ok) {
    throw new Error(`Google Drive query error (${res.status})`);
  }

  const json = (await res.json()) as { files?: Array<{ id: string; name: string }> };
  return json.files?.[0] || null;
}

async function createDriveFolder(
  name: string,
  parentId?: string,
  explicitToken?: string | null
): Promise<string> {
  const metadata: Record<string, unknown> = {
    name,
    mimeType: FOLDER_MIME,
  };
  if (parentId) {
    metadata.parents = [parentId];
  }

  const res = await driveFetch(
    `${DRIVE_API_BASE}/files?fields=id,name`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(metadata),
    },
    explicitToken
  );

  if (!res.ok) {
    throw new Error(`Falha ao criar pasta "${name}" no Google Drive (${res.status})`);
  }

  const json = (await res.json()) as { id: string };
  return json.id;
}

async function ensureFolder(
  name: string,
  parentId?: string,
  explicitToken?: string | null
): Promise<string> {
  const existing = await findDriveFileOrFolder(
    { name, mimeType: FOLDER_MIME, parentId },
    explicitToken
  );
  if (existing?.id) return existing.id;
  return createDriveFolder(name, parentId, explicitToken);
}

async function verifyFolderExists(
  folderId: string,
  explicitToken?: string | null
): Promise<boolean> {
  try {
    const res = await driveFetch(
      `${DRIVE_API_BASE}/files/${encodeURIComponent(folderId)}?fields=id,trashed`,
      { method: 'GET' },
      explicitToken
    );
    if (!res.ok) return false;
    const data = (await res.json()) as { id?: string; trashed?: boolean };
    return Boolean(data.id && !data.trashed);
  } catch (err) {
    if (err instanceof DriveAuthExpiredError) throw err;
    return false;
  }
}

/**
 * Ensures the `O-DIRÃ Vault` root folder and `books/`, `media/`, and `backups/`
 * subfolders exist in the user's Google Drive, caching all folder IDs.
 */
export async function ensureDriveVaultFolders(
  userKey?: string,
  explicitToken?: string | null,
  forceVerify = false
): Promise<DriveFolderCache> {
  const cached = readCachedDriveFolders(userKey);
  if (cached && !forceVerify) {
    return cached;
  }
  if (cached && forceVerify) {
    const rootValid = await verifyFolderExists(cached.rootFolderId, explicitToken);
    if (rootValid) return cached;
  }

  const rootFolderId = await ensureFolder(DRIVE_ROOT_FOLDER_NAME, undefined, explicitToken);
  const [booksFolderId, mediaFolderId, backupsFolderId] = await Promise.all([
    ensureFolder(DRIVE_SUBFOLDERS.books, rootFolderId, explicitToken),
    ensureFolder(DRIVE_SUBFOLDERS.media, rootFolderId, explicitToken),
    ensureFolder(DRIVE_SUBFOLDERS.backups, rootFolderId, explicitToken),
  ]);

  const nextCache: DriveFolderCache = {
    rootFolderId,
    booksFolderId,
    mediaFolderId,
    backupsFolderId,
    vaultFileId: cached?.vaultFileId ?? null,
    cachedAt: new Date().toISOString(),
  };

  writeCachedDriveFolders(nextCache, userKey);
  return nextCache;
}

async function uploadMultipartToDrive(params: {
  fileName: string;
  mimeType: string;
  content: Blob | string;
  parentId: string;
  existingFileId?: string | null;
  explicitToken?: string | null;
}): Promise<DriveVaultRevisionMeta & { id: string }> {
  const boundary = `odira_drive_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const metadata: Record<string, unknown> = {
    name: params.fileName,
    mimeType: params.mimeType,
  };
  if (!params.existingFileId) {
    metadata.parents = [params.parentId];
  }

  const contentBlob =
    typeof params.content === 'string'
      ? new Blob([params.content], { type: params.mimeType })
      : params.content;

  const preamble =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${params.mimeType}\r\n\r\n`;
  const epilogue = `\r\n--${boundary}--`;

  const body = new Blob([preamble, contentBlob, epilogue], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const fields = 'id,modifiedTime,headRevisionId,md5Checksum';
  const url = params.existingFileId
    ? `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(params.existingFileId)}?uploadType=multipart&fields=${fields}`
    : `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=${fields}`;

  const res = await driveFetch(
    url,
    {
      method: params.existingFileId ? 'PATCH' : 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    },
    params.explicitToken
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Erro no upload ao Google Drive (${res.status}): ${errText.slice(0, 140)}`);
  }

  const json = (await res.json()) as {
    id: string;
    modifiedTime?: string;
    headRevisionId?: string;
    md5Checksum?: string;
  };
  return {
    id: json.id,
    fileId: json.id,
    modifiedTime: json.modifiedTime ?? null,
    headRevisionId: json.headRevisionId ?? null,
    md5Checksum: json.md5Checksum ?? null,
  };
}

/**
 * Preflight metadata check before PATCHing `odira-vault.json`.
 */
export async function preflightDriveVaultRevision(
  fileId: string,
  explicitToken?: string | null
): Promise<DriveVaultRevisionMeta | null> {
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?fields=modifiedTime,headRevisionId,md5Checksum`,
    { method: 'GET' },
    explicitToken
  );
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Falha no preflight do Google Drive (${res.status})`);
  }
  const json = (await res.json()) as {
    modifiedTime?: string;
    headRevisionId?: string;
    md5Checksum?: string;
  };
  return {
    fileId,
    modifiedTime: json.modifiedTime ?? null,
    headRevisionId: json.headRevisionId ?? null,
    md5Checksum: json.md5Checksum ?? null,
  };
}

export function isDriveRevisionDivergent(
  known: DriveVaultRevisionMeta | null | undefined,
  remote: DriveVaultRevisionMeta | null | undefined
): boolean {
  if (!known || !remote) return false;
  if (known.headRevisionId && remote.headRevisionId && known.headRevisionId !== remote.headRevisionId) {
    return true;
  }
  if (known.md5Checksum && remote.md5Checksum && known.md5Checksum !== remote.md5Checksum) {
    return true;
  }
  if (known.modifiedTime && remote.modifiedTime && known.modifiedTime !== remote.modifiedTime) {
    return true;
  }
  return false;
}

/**
 * Saves a dated conflict copy of the local vault inside `O-DIRÃ Vault/backups/`.
 */
export async function createDriveConflictCopy(
  vault: VaultDatabase,
  options?: { userKey?: string; explicitToken?: string | null }
): Promise<string> {
  const folders = await ensureDriveVaultFolders(options?.userKey, options?.explicitToken);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const uploaded = await uploadMultipartToDrive({
    fileName: `odira-vault-conflito-${stamp}.json`,
    mimeType: 'application/json',
    content: JSON.stringify(deepSanitizeVault(vault)),
    parentId: folders.backupsFolderId,
    explicitToken: options?.explicitToken,
  });
  return uploaded.id;
}

/**
 * Deterministic merge between local and remote vaults (LWW + tombstones + recovery buffer).
 */
export function mergeVaultDatabases(
  localVault: VaultDatabase,
  remoteVault: VaultDatabase
): VaultDatabase {
  return mergeVaultDeterministic(localVault, remoteVault);
}

/**
 * Saves the main vault `odira-vault.json` to `O-DIRÃ Vault` in Google Drive.
 * Uses hash/diff verification and preflight revision check before PATCHing.
 */
export async function saveVaultToDrive(
  vault: VaultDatabase,
  options?: {
    force?: boolean;
    skipPreflight?: boolean;
    userKey?: string;
    explicitToken?: string | null;
    createBackup?: boolean;
  }
): Promise<DriveVaultSaveResult> {
  const sanitized = deepSanitizeVault(vault);
  const serialized = JSON.stringify(sanitized);
  const { changed, hash } = hasVaultChanged(serialized, lastSyncedVaultHash);

  if (!options?.force && !changed) {
    const cached = readCachedDriveFolders(options?.userKey);
    return {
      skipped: true,
      fileId: cached?.vaultFileId || null,
      hash,
      syncedAt: new Date().toISOString(),
      revision: cached?.lastRemoteRevision ?? null,
    };
  }

  let folders = await ensureDriveVaultFolders(options?.userKey, options?.explicitToken);
  let vaultFileId = folders.vaultFileId || null;

  if (!vaultFileId) {
    const found = await findDriveFileOrFolder(
      { name: DRIVE_VAULT_FILENAME, parentId: folders.rootFolderId },
      options?.explicitToken
    );
    vaultFileId = found?.id || null;
  }

  // Preflight check before PATCH to prevent silent overwrite of remote changes.
  // If a remote file exists and we have no known revision yet (fresh device/cache),
  // treat it as a conflict so the caller downloads and merges instead of clobbering.
  if (vaultFileId && !options?.skipPreflight) {
    const remoteMeta = await preflightDriveVaultRevision(vaultFileId, options?.explicitToken);
    if (
      remoteMeta &&
      (!folders.lastRemoteRevision || isDriveRevisionDivergent(folders.lastRemoteRevision, remoteMeta))
    ) {
      throw new DriveConflictError(remoteMeta, folders.lastRemoteRevision ?? null);
    }
  }

  let uploaded: DriveVaultRevisionMeta & { id: string };
  try {
    uploaded = await uploadMultipartToDrive({
      fileName: DRIVE_VAULT_FILENAME,
      mimeType: 'application/json',
      content: serialized,
      parentId: folders.rootFolderId,
      existingFileId: vaultFileId,
      explicitToken: options?.explicitToken,
    });
  } catch (err) {
    if (err instanceof DriveAuthExpiredError || err instanceof DriveConflictError) throw err;
    // Cached folder or file may have been deleted in Drive; refresh once and recreate
    folders = await ensureDriveVaultFolders(options?.userKey, options?.explicitToken, true);
    uploaded = await uploadMultipartToDrive({
      fileName: DRIVE_VAULT_FILENAME,
      mimeType: 'application/json',
      content: serialized,
      parentId: folders.rootFolderId,
      existingFileId: null,
      explicitToken: options?.explicitToken,
    });
  }

  const revision: DriveVaultRevisionMeta = {
    fileId: uploaded.id,
    modifiedTime: uploaded.modifiedTime,
    headRevisionId: uploaded.headRevisionId,
    md5Checksum: uploaded.md5Checksum,
  };

  const nextCache: DriveFolderCache = {
    ...folders,
    vaultFileId: uploaded.id,
    lastRemoteRevision: revision,
    cachedAt: new Date().toISOString(),
  };
  writeCachedDriveFolders(nextCache, options?.userKey);
  lastSyncedVaultHash = hash;

  if (options?.createBackup) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    void uploadMultipartToDrive({
      fileName: `odira-backup-${stamp}.json`,
      mimeType: 'application/json',
      content: serialized,
      parentId: folders.backupsFolderId,
      explicitToken: options?.explicitToken,
    }).catch(() => undefined);
  }

  return {
    skipped: false,
    fileId: uploaded.id,
    hash,
    syncedAt: new Date().toISOString(),
    revision,
  };
}

/**
 * Loads `odira-vault.json` from `O-DIRÃ Vault` in Google Drive and recursively
 * strips any unsafe local filesystem paths (`file://`, `C:\`, `/Users/`, etc.).
 */
export async function loadVaultFromDrive(
  userKey?: string,
  explicitToken?: string | null
): Promise<{
  vault: VaultDatabase;
  fileId: string;
  hash: string;
  revision: DriveVaultRevisionMeta | null;
} | null> {
  const folders = await ensureDriveVaultFolders(userKey, explicitToken);
  let vaultFileId = folders.vaultFileId || null;

  if (!vaultFileId) {
    const found = await findDriveFileOrFolder(
      { name: DRIVE_VAULT_FILENAME, parentId: folders.rootFolderId },
      explicitToken
    );
    vaultFileId = found?.id || null;
  }

  if (!vaultFileId) return null;

  const [res, revision] = await Promise.all([
    driveFetch(
      `${DRIVE_API_BASE}/files/${encodeURIComponent(vaultFileId)}?alt=media`,
      { method: 'GET' },
      explicitToken
    ),
    preflightDriveVaultRevision(vaultFileId, explicitToken).catch(() => null),
  ]);

  if (res.status === 404) {
    writeCachedDriveFolders({ ...folders, vaultFileId: null, lastRemoteRevision: null }, userKey);
    return null;
  }

  if (!res.ok) {
    throw new Error(`Falha ao baixar odira-vault.json do Google Drive (${res.status})`);
  }

  const rawText = await res.text();
  const parsed = JSON.parse(rawText) as VaultDatabase;
  if (!parsed || !Array.isArray(parsed.universes)) return null;

  const sanitized = deepSanitizeVault(parsed);
  const hash = computeVaultHash(JSON.stringify(sanitized));
  lastSyncedVaultHash = hash;

  writeCachedDriveFolders(
    {
      ...folders,
      vaultFileId,
      lastRemoteRevision: revision ?? folders.lastRemoteRevision ?? null,
      cachedAt: new Date().toISOString(),
    },
    userKey
  );

  return { vault: sanitized, fileId: vaultFileId, hash, revision };
}

/**
 * Uploads a complete binary file (Biblioteca PDF/EPUB, Músico audio, or Visual image/video)
 * into `O-DIRÃ Vault/books/` or `O-DIRÃ Vault/media/`, while ensuring it stays cached in IndexedDB.
 */
export async function uploadAssetToDrive(params: {
  blob: Blob;
  fileName: string;
  mimeType?: string;
  category: 'books' | 'media';
  existingDriveFileId?: string;
  blobId?: string;
  userKey?: string;
  explicitToken?: string | null;
}): Promise<DriveAssetUploadResult | null> {
  const token = params.explicitToken || (await getValidDriveToken().catch(() => null));
  if (!token) return null;

  const safeName = params.fileName.replace(/[/\\:*?"<>|]/g, '_').slice(0, 180) || 'arquivo.bin';
  const mimeType = params.mimeType || params.blob.type || 'application/octet-stream';

  if (params.blobId) {
    await saveBlob(params.blobId, params.blob, { name: safeName, type: mimeType });
  }

  const folders = await ensureDriveVaultFolders(params.userKey, token);
  const targetFolderId =
    params.category === 'books' ? folders.booksFolderId : folders.mediaFolderId;

  const uploaded = await uploadMultipartToDrive({
    fileName: safeName,
    mimeType,
    content: params.blob,
    parentId: targetFolderId,
    existingFileId: params.existingDriveFileId || null,
    explicitToken: token,
  });

  return {
    driveFileId: uploaded.id,
    fileName: safeName,
    mimeType,
    size: params.blob.size,
    syncedAt: new Date().toISOString(),
  };
}

/**
 * Resolves a binary asset from IndexedDB cache first; if missing locally, downloads
 * the complete file from Google Drive via `driveFileId` and caches it in IndexedDB.
 */
export async function downloadAssetFromDrive(params: {
  driveFileId: string;
  blobId?: string;
  fileName?: string;
  mimeType?: string;
  explicitToken?: string | null;
}): Promise<Blob | null> {
  if (params.blobId) {
    const cached = await getBlob(params.blobId);
    if (cached && cached.size > 0) return cached;
  }

  const token = params.explicitToken || (await getValidDriveToken().catch(() => null));
  if (!token || !params.driveFileId) return null;

  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(params.driveFileId)}?alt=media`,
    { method: 'GET' },
    token
  );

  if (res.status === 404 || !res.ok) return null;

  const rawBlob = await res.blob();
  const mimeType =
    params.mimeType || rawBlob.type || res.headers.get('Content-Type') || 'application/octet-stream';
  const typedBlob = rawBlob.type ? rawBlob : new Blob([await rawBlob.arrayBuffer()], { type: mimeType });

  if (params.blobId) {
    await saveBlob(params.blobId, typedBlob, {
      name: params.fileName || params.blobId,
      type: mimeType,
    });
  }

  return typedBlob;
}

export async function deleteAssetFromDrive(
  driveFileId: string,
  explicitToken?: string | null
): Promise<boolean> {
  const token = explicitToken || (await getValidDriveToken().catch(() => null));
  if (!token || !driveFileId) return false;
  try {
    const res = await driveFetch(
      `${DRIVE_API_BASE}/files/${encodeURIComponent(driveFileId)}`,
      { method: 'DELETE' },
      token
    );
    return res.ok || res.status === 404;
  } catch {
    return false;
  }
}

// --- Domain-specific helpers (Biblioteca, Músico, Visual) ---

export async function uploadLibraryBookToDrive(params: {
  bookId: string;
  fileName: string;
  blob: Blob;
  blobId?: string;
  existingDriveFileId?: string;
  userKey?: string;
}): Promise<DriveAssetUploadResult | null> {
  const safeFile = params.fileName || `${params.bookId}.pdf`;
  return uploadAssetToDrive({
    blob: params.blob,
    fileName: safeFile,
    mimeType: params.blob.type || (safeFile.toLowerCase().endsWith('.epub') ? 'application/epub+zip' : 'application/pdf'),
    category: 'books',
    existingDriveFileId: params.existingDriveFileId,
    blobId: params.blobId,
    userKey: params.userKey,
  });
}

export async function downloadLibraryBookFromDrive(params: {
  driveFileId: string;
  blobId?: string;
  fileName?: string;
  mimeType?: string;
}): Promise<Blob | null> {
  return downloadAssetFromDrive(params);
}

export async function uploadMusicAudioToDrive(params: {
  fileName: string;
  blob: Blob;
  blobId?: string;
  existingDriveFileId?: string;
  userKey?: string;
}): Promise<DriveAssetUploadResult | null> {
  return uploadAssetToDrive({
    blob: params.blob,
    fileName: params.fileName,
    mimeType: params.blob.type || 'audio/mpeg',
    category: 'media',
    existingDriveFileId: params.existingDriveFileId,
    blobId: params.blobId,
    userKey: params.userKey,
  });
}

export async function downloadMusicAudioFromDrive(params: {
  driveFileId: string;
  blobId?: string;
  fileName?: string;
  mimeType?: string;
}): Promise<Blob | null> {
  return downloadAssetFromDrive(params);
}

export async function uploadVisualMediaToDrive(params: {
  fileName: string;
  blob: Blob;
  blobId?: string;
  existingDriveFileId?: string;
  userKey?: string;
}): Promise<DriveAssetUploadResult | null> {
  return uploadAssetToDrive({
    blob: params.blob,
    fileName: params.fileName,
    mimeType: params.blob.type || 'image/png',
    category: 'media',
    existingDriveFileId: params.existingDriveFileId,
    blobId: params.blobId,
    userKey: params.userKey,
  });
}

export async function downloadVisualMediaFromDrive(params: {
  driveFileId: string;
  blobId?: string;
  fileName?: string;
  mimeType?: string;
}): Promise<Blob | null> {
  return downloadAssetFromDrive(params);
}

export interface GoogleDocCreateResult {
  fileId: string;
  name: string;
  webViewLink: string;
}

/**
 * Creates a native Google Doc (`application/vnd.google-apps.document`) in the user's
 * Google Drive by uploading clean semantic HTML and letting Drive convert it automatically.
 * Uses the existing `https://www.googleapis.com/auth/drive.file` OAuth scope.
 */
export async function createGoogleDocInDrive(params: {
  title: string;
  htmlContent: string;
  userKey?: string;
  explicitToken?: string | null;
}): Promise<GoogleDocCreateResult> {
  const token = await resolveDriveAccessToken(params.explicitToken);
  const folders = await ensureDriveVaultFolders(params.userKey, token).catch(() => null);

  const safeTitle = (params.title || 'Documento O-Dirã').trim().slice(0, 140);
  const boundary = `odira_gdoc_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const metadata: Record<string, unknown> = {
    name: safeTitle,
    mimeType: 'application/vnd.google-apps.document',
  };
  if (folders?.rootFolderId) {
    metadata.parents = [folders.rootFolderId];
  }

  const htmlBlob = new Blob([params.htmlContent], { type: 'text/html;charset=UTF-8' });
  const preamble =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: text/html; charset=UTF-8\r\n\r\n`;
  const epilogue = `\r\n--${boundary}--`;

  const body = new Blob([preamble, htmlBlob, epilogue], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const res = await driveFetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,webViewLink`,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    },
    token
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Falha ao criar Google Doc (${res.status}): ${errText.slice(0, 160)}`);
  }

  const json = (await res.json()) as {
    id: string;
    name?: string;
    webViewLink?: string;
  };
  return {
    fileId: json.id,
    name: json.name || safeTitle,
    webViewLink: json.webViewLink || `https://docs.google.com/document/d/${json.id}/edit`,
  };
}
