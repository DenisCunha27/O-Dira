import type { AppSettings, Universe, VaultDatabase } from '../types/vault';
import { createEmptyVault, mergeSettings } from '../data/settingsDefaults';
import { getUniverseModules, resolveAutoSpaceIcon } from '../registry/workspaceFormats';
import { normalizeWorkspaceKind } from '../../shared/utils/calendarLogic';
import { deepSanitizeVault } from '../../shared/utils/assetUrlSanitizer';

const DB_NAME = 'cosmografo_local_vault';
const DB_VERSION = 1;
const STORE_NAME = 'vault_state';
const RECORD_KEY = 'primary';
const LS_FALLBACK_KEY = 'cosmografo_vault_fallback_v2';
const LEGACY_LS_KEY = 'cosmografo_vault_fallback_v1';
const DRIVE_ONLY_PREF_KEY = 'cosmografo_drive_only_mode';
const DRIVE_FOLDER_PREF_KEY = 'cosmografo_drive_folder_name';
const SETTINGS_LS_KEY = 'cosmografo_preferences_v2';
const LAST_SECTION_KEY = 'cosmografo_active_section';
const LAST_UNIV_KEY = 'cosmografo_active_universe';

export function getRawStoredSettings(): Partial<AppSettings> | null {
  try {
    const raw = localStorage.getItem(SETTINGS_LS_KEY);
    if (raw) {
      const parsed = deepSanitizeVault(JSON.parse(raw));
      if (parsed && typeof parsed === 'object') {
        return parsed as Partial<AppSettings>;
      }
    }
  } catch {
    // Ignore parse error
  }
  return null;
}

export function getStoredSettings(): AppSettings {
  const raw = getRawStoredSettings();
  return raw ? mergeSettings(raw) : mergeSettings();
}

export function saveStoredSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_LS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota error
  }
}

export function getStoredActiveSection(): string | null {
  try {
    return localStorage.getItem(LAST_SECTION_KEY) || sessionStorage.getItem(LAST_SECTION_KEY);
  } catch {
    return null;
  }
}

export function setStoredActiveSection(section: string): void {
  try {
    localStorage.setItem(LAST_SECTION_KEY, section);
    sessionStorage.setItem(LAST_SECTION_KEY, section);
  } catch {
    // Ignore
  }
}

export function getStoredActiveUniverseId(): string | null {
  try {
    return localStorage.getItem(LAST_UNIV_KEY) || sessionStorage.getItem(LAST_UNIV_KEY);
  } catch {
    return null;
  }
}

export function setStoredActiveUniverseId(univId: string): void {
  try {
    localStorage.setItem(LAST_UNIV_KEY, univId);
    sessionStorage.setItem(LAST_UNIV_KEY, univId);
  } catch {
    // Ignore
  }
}

export function getDriveOnlyPreference(): boolean {
  try {
    return localStorage.getItem(DRIVE_ONLY_PREF_KEY) === '1';
  } catch {
    return false;
  }
}

export function setDriveOnlyPreference(enabled: boolean): void {
  try {
    if (enabled) {
      localStorage.setItem(DRIVE_ONLY_PREF_KEY, '1');
    } else {
      localStorage.removeItem(DRIVE_ONLY_PREF_KEY);
    }
  } catch {
    // Ignore storage write errors
  }
}

export function getDriveFolderPreference(): string {
  try {
    const raw = localStorage.getItem(DRIVE_FOLDER_PREF_KEY);
    if (!raw || !raw.trim() || raw.trim() === "Tugu'ra O-Dirã") {
      return 'O-Dirã';
    }
    return raw.trim().slice(0, 80);
  } catch {
    return 'O-Dirã';
  }
}

export function setDriveFolderPreference(name: string): void {
  try {
    const clean = name.trim().slice(0, 80);
    if (clean) {
      localStorage.setItem(DRIVE_FOLDER_PREF_KEY, clean);
    } else {
      localStorage.removeItem(DRIVE_FOLDER_PREF_KEY);
    }
  } catch {
    // Ignore storage write errors
  }
}

export const CURRENT_VAULT_SCHEMA_VERSION = 5;
export const STORAGE_QUOTA_EXCEEDED_EVENT = 'odira:storage-quota-exceeded';

export interface VaultSaveResult {
  committed: boolean;
  backend: 'indexeddb' | 'localstorage' | 'drive_only' | 'none';
  quotaExceeded?: boolean;
  error?: string;
}

export interface StorageEstimateInfo {
  usage: number;
  quota: number;
  persisted: boolean;
  supported: boolean;
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number; message?: string };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014 ||
    (typeof e.message === 'string' && /quota/i.test(e.message))
  );
}

function notifyQuotaExceeded(context: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(STORAGE_QUOTA_EXCEEDED_EVENT, {
      detail: {
        context,
        message: 'Armazenamento local cheio (QuotaExceededError). Libere espaço ou ative o armazenamento persistente.',
      },
    })
  );
}

const MAX_LS_FALLBACK_CHARS = 3_800_000;
let cachedVaultDbPromise: Promise<IDBDatabase> | null = null;
let didRequestPersist = false;

export function requestPersistentStorageOnce(): void {
  if (didRequestPersist) return;
  didRequestPersist = true;
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => undefined);
    }
  } catch {
    // Ignore unsupported environments
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore unsupported environments
  }
  return false;
}

export async function getStorageEstimate(): Promise<StorageEstimateInfo> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage) {
      const [est, persisted] = await Promise.all([
        typeof navigator.storage.estimate === 'function'
          ? navigator.storage.estimate()
          : Promise.resolve({ usage: 0, quota: 0 }),
        typeof navigator.storage.persisted === 'function'
          ? navigator.storage.persisted()
          : Promise.resolve(false),
      ]);
      return {
        usage: typeof est.usage === 'number' ? est.usage : 0,
        quota: typeof est.quota === 'number' ? est.quota : 0,
        persisted: Boolean(persisted),
        supported: true,
      };
    }
  } catch {
    // Ignore unsupported environments
  }
  return { usage: 0, quota: 0, persisted: false, supported: false };
}

function openIdb(): Promise<IDBDatabase> {
  if (cachedVaultDbPromise) return cachedVaultDbPromise;
  cachedVaultDbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      cachedVaultDbPromise = null;
      reject(new Error('IndexedDB indisponível'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        cachedVaultDbPromise = null;
      };
      db.onclose = () => {
        cachedVaultDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      cachedVaultDbPromise = null;
      reject(req.error || new Error('Falha ao abrir IndexedDB'));
    };
  });
  return cachedVaultDbPromise;
}

function migrateUniverseRecord(u: Universe): { universe: Universe; changed: boolean } {
  const nk = normalizeWorkspaceKind(u.kind);
  const modules = getUniverseModules({ kind: nk, modules: u.modules });
  const autoIcon = u.autoIcon || resolveAutoSpaceIcon(modules);
  const changed =
    u.kind !== nk ||
    !u.modules ||
    u.modules.length !== modules.length ||
    u.autoIcon !== autoIcon;
  if (!changed) return { universe: u, changed: false };
  return {
    universe: {
      ...u,
      kind: nk,
      modules,
      autoIcon,
    },
    changed: true,
  };
}

function migrateVaultIfNeeded(record: VaultDatabase): { vault: VaultDatabase; changed: boolean } {
  let changed = false;
  const legacyCleaned = record as VaultDatabase & {
    passwordData?: unknown;
    financeData?: unknown;
    programmingData?: unknown;
    figData?: unknown;
  };
  if (
    legacyCleaned.passwordData !== undefined ||
    legacyCleaned.financeData !== undefined ||
    legacyCleaned.programmingData !== undefined ||
    legacyCleaned.figData !== undefined
  ) {
    changed = true;
  }

  const keptUniversesRaw = (record.universes || []).filter((u) => u.id !== 'univ_vespera');
  if (keptUniversesRaw.length !== (record.universes || []).length) changed = true;

  const migratedUniverses = keptUniversesRaw.map((u) => {
    const res = migrateUniverseRecord(u);
    if (res.changed) changed = true;
    return res.universe;
  });
  const keptIds = new Set(migratedUniverses.map((u) => u.id));

  const next: VaultDatabase = {
    ...createEmptyVault(mergeSettings(record.settings)),
    version: 4,
    schemaVersion: Math.max(CURRENT_VAULT_SCHEMA_VERSION, Number(record.schemaVersion) || 0),
    tombstones:
      record.tombstones && typeof record.tombstones === 'object' ? { ...record.tombstones } : {},
    migrations:
      record.migrations && typeof record.migrations === 'object' ? { ...record.migrations } : {},
    activeUniverseId: keptIds.has(record.activeUniverseId)
      ? record.activeUniverseId
      : migratedUniverses[0]?.id || '',
    universes: migratedUniverses,
    folders: Array.isArray(record.folders)
      ? record.folders.filter((f) => keptIds.has(f.universeId))
      : [],
    locations: Array.isArray(record.locations)
      ? record.locations.filter((l) => keptIds.has(l.universeId))
      : [],
    worldBibleEntries: Array.isArray(record.worldBibleEntries)
      ? record.worldBibleEntries.filter((e) => e.universeId === 'local' || keptIds.has(e.universeId))
      : [],
    conlangDictionaries: Array.isArray(record.conlangDictionaries)
      ? record.conlangDictionaries.filter((d) => keptIds.has(d.universeId))
      : [],
    characterAvatars: Array.isArray(record.characterAvatars)
      ? record.characterAvatars.filter((a) => !a.universeId || keptIds.has(a.universeId))
      : [],
    notes: (record.notes || []).filter((n) => keptIds.has(n.universeId)),
    timelineEvents: (record.timelineEvents || []).filter((e) => keptIds.has(e.universeId)),
    maps: (record.maps || []).filter((m) => keptIds.has(m.universeId)),
    genealogyTrees: (record.genealogyTrees || []).filter((t) => keptIds.has(t.universeId)),
    whiteboards: (record.whiteboards || []).filter((b) => keptIds.has(b.universeId)),
    standaloneTasks: (record.standaloneTasks || []).filter((t) => keptIds.has(t.universeId)),
    inboxItems: (record.inboxItems || []).filter((i) => keptIds.has(i.universeId)),
    quickNotes: Array.isArray(record.quickNotes)
      ? record.quickNotes.filter((q) => !q.universeId || keptIds.has(q.universeId))
      : [],
    crossLinks: Array.isArray(record.crossLinks)
      ? record.crossLinks.filter((l) => !l.universeId || keptIds.has(l.universeId))
      : [],
    visualData: record.visualData || {},
    musicData: record.musicData || {},
    calendarData: record.calendarData || {},
    libraryData: record.libraryData || {},
    studioData: record.studioData || {},
    galleryData: record.galleryData || {},
    settings: mergeSettings(record.settings),
  };

  if (!record.settings || !record.version || record.version < 4) changed = true;
  return { vault: next, changed };
}

export async function clearLocalVaultStorage(): Promise<void> {
  try {
    const db = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    cachedVaultDbPromise = null;
  }

  try {
    localStorage.removeItem(LS_FALLBACK_KEY);
    localStorage.removeItem(LEGACY_LS_KEY);
  } catch {
    // Ignore localStorage failure
  }
}

export async function loadVaultFromStorage(): Promise<VaultDatabase> {
  requestPersistentStorageOnce();
  const rawStoredSettings = getRawStoredSettings();
  const fallbackSettings = rawStoredSettings ? mergeSettings(rawStoredSettings) : mergeSettings();

  if (getDriveOnlyPreference()) {
    return createEmptyVault(fallbackSettings);
  }

  try {
    const db = await openIdb();
    const record = await new Promise<VaultDatabase | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(RECORD_KEY);
      req.onsuccess = () => resolve(req.result as VaultDatabase | undefined);
      req.onerror = () => reject(req.error);
    });
    if (record && Array.isArray(record.universes)) {
      const sanitizedRecord = deepSanitizeVault(record);
      const { vault, changed } = migrateVaultIfNeeded(sanitizedRecord);
      // Prefer localStorage settings ONLY when they are strictly newer than IndexedDB vault.settings
      const vaultSettingsTs = vault.settings?.updatedAt || '';
      const storedSettingsTs = rawStoredSettings?.updatedAt || '';
      if (rawStoredSettings && (!vaultSettingsTs || storedSettingsTs > vaultSettingsTs)) {
        vault.settings = mergeSettings({ ...vault.settings, ...rawStoredSettings });
      } else {
        vault.settings = mergeSettings(vault.settings);
        saveStoredSettings(vault.settings);
      }
      if (changed) {
        await saveVaultToStorage(vault);
      }
      return vault;
    }
  } catch {
    cachedVaultDbPromise = null;
    // Fallback to localStorage below
  }

  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY) || localStorage.getItem(LEGACY_LS_KEY);
    if (raw) {
      const parsed = deepSanitizeVault(JSON.parse(raw) as VaultDatabase);
      if (parsed && Array.isArray(parsed.universes)) {
        const { vault, changed } = migrateVaultIfNeeded(parsed);
        const vaultSettingsTs = vault.settings?.updatedAt || '';
        const storedSettingsTs = rawStoredSettings?.updatedAt || '';
        if (rawStoredSettings && (!vaultSettingsTs || storedSettingsTs > vaultSettingsTs)) {
          vault.settings = mergeSettings({ ...vault.settings, ...rawStoredSettings });
        } else {
          vault.settings = mergeSettings(vault.settings);
          saveStoredSettings(vault.settings);
        }
        if (changed) {
          await saveVaultToStorage(vault);
          try {
            localStorage.removeItem(LEGACY_LS_KEY);
          } catch {
            // ignore
          }
        }
        return vault;
      }
    }
  } catch {
    // Ignore parse error and build empty vault
  }

  const empty = createEmptyVault(fallbackSettings);
  await saveVaultToStorage(empty);
  return empty;
}

export function saveVaultSyncFallback(vault: VaultDatabase): boolean {
  const vaultWithSchema: VaultDatabase = {
    ...vault,
    schemaVersion: Math.max(CURRENT_VAULT_SCHEMA_VERSION, Number(vault.schemaVersion) || 0),
  };
  if (vaultWithSchema.settings) {
    saveStoredSettings(vaultWithSchema.settings);
  }
  if (vaultWithSchema.activeUniverseId) {
    setStoredActiveUniverseId(vaultWithSchema.activeUniverseId);
  }
  if (getDriveOnlyPreference()) return true;
  try {
    const serialized = JSON.stringify(vaultWithSchema);
    if (serialized.length <= MAX_LS_FALLBACK_CHARS) {
      localStorage.setItem(LS_FALLBACK_KEY, serialized);
      return true;
    }
  } catch {
    // Ignore quota errors during synchronous pagehide flush
  }
  return false;
}

export async function saveVaultToStorage(vault: VaultDatabase): Promise<VaultSaveResult> {
  const vaultWithSchema: VaultDatabase = {
    ...vault,
    schemaVersion: Math.max(CURRENT_VAULT_SCHEMA_VERSION, Number(vault.schemaVersion) || 0),
  };

  if (vaultWithSchema.settings) {
    saveStoredSettings(vaultWithSchema.settings);
  }
  if (vaultWithSchema.activeUniverseId) {
    setStoredActiveUniverseId(vaultWithSchema.activeUniverseId);
  }

  if (getDriveOnlyPreference()) {
    return { committed: true, backend: 'drive_only' };
  }

  let lsCommitted = false;
  let quotaHit = false;

  // Write localStorage fallback synchronously when within safe quota (survives instant reload)
  try {
    const serialized = JSON.stringify(vaultWithSchema);
    if (serialized.length <= MAX_LS_FALLBACK_CHARS) {
      localStorage.setItem(LS_FALLBACK_KEY, serialized);
      lsCommitted = true;
    }
  } catch (err) {
    if (isQuotaExceededError(err)) {
      quotaHit = true;
    }
  }

  try {
    const db = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(vaultWithSchema, RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error || new Error('Transação IndexedDB abortada'));
      tx.onerror = () => reject(tx.error || new Error('Erro ao gravar no IndexedDB'));
    });
    return { committed: true, backend: 'indexeddb' };
  } catch (err) {
    cachedVaultDbPromise = null;
    if (isQuotaExceededError(err)) {
      quotaHit = true;
      notifyQuotaExceeded('indexeddb');
    }
    if (lsCommitted) {
      return {
        committed: true,
        backend: 'localstorage',
        quotaExceeded: quotaHit || undefined,
      };
    }
    if (quotaHit) {
      notifyQuotaExceeded('localstorage');
    }
    return {
      committed: false,
      backend: 'none',
      quotaExceeded: quotaHit || undefined,
      error: err instanceof Error ? err.message : 'Falha ao gravar cofre localmente',
    };
  }
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
