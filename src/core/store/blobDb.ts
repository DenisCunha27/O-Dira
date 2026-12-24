// Reliable IndexedDB store for binary assets (PDFs, EPUBs, audio, video, photos).
// Stores raw ArrayBuffer + MIME metadata instead of fragile File handles so blobs
// always survive page reloads across sandboxed iframes, Chromium, and Safari.
// Uses a cached IDB connection and a bounded LRU memory cache so large photo/video
// galleries never exhaust browser RAM.

const BLOB_DB_NAME = 'tugura_blobs_v1';
const BLOB_DB_VERSION = 1;
const BLOB_STORE = 'blobs';

const MAX_CACHE_BYTES = 48 * 1024 * 1024; // 48 MB hot LRU cache
const MAX_CACHE_ENTRIES = 64;

interface StoredBinaryRecord {
  buffer: ArrayBuffer;
  type: string;
  name?: string;
  size: number;
  savedAt: string;
}

const hotLruCache = new Map<string, Blob>();
let hotCacheBytes = 0;

// Holds blobs ONLY when IndexedDB fails/is unavailable in the current environment
const idbFailedFallback = new Map<string, Blob>();

let cachedDbPromise: Promise<IDBDatabase> | null = null;

/**
 * Pure helper computing keys to evict from an insertion-ordered Map
 * (oldest first) to stay within `maxEntries` and `maxBytes`.
 */
export function selectLruEvictions(
  entries: Array<{ key: string; size: number }>,
  maxEntries: number,
  maxBytes: number
): string[] {
  let count = entries.length;
  let total = 0;
  for (const e of entries) total += Math.max(0, e.size);
  const evicted: string[] = [];
  for (const e of entries) {
    if (count <= maxEntries && total <= maxBytes) break;
    evicted.push(e.key);
    count -= 1;
    total -= Math.max(0, e.size);
  }
  return evicted;
}

function lruGet(id: string): Blob | undefined {
  const existing = hotLruCache.get(id);
  if (!existing) return undefined;
  // Refresh recency (move to end of Map iteration order)
  hotLruCache.delete(id);
  hotLruCache.set(id, existing);
  return existing;
}

function lruDelete(id: string): void {
  const existing = hotLruCache.get(id);
  if (existing) {
    hotCacheBytes = Math.max(0, hotCacheBytes - existing.size);
    hotLruCache.delete(id);
  }
}

function lruSet(id: string, blob: Blob): void {
  lruDelete(id);
  // Don't cache single huge blobs (e.g. > 24 MB 4K video) in RAM — stream from IDB on demand
  if (blob.size > MAX_CACHE_BYTES / 2) return;
  hotLruCache.set(id, blob);
  hotCacheBytes += blob.size;

  if (hotLruCache.size > MAX_CACHE_ENTRIES || hotCacheBytes > MAX_CACHE_BYTES) {
    const ordered = Array.from(hotLruCache.entries()).map(([key, b]) => ({
      key,
      size: b.size,
    }));
    for (const evictKey of selectLruEvictions(ordered, MAX_CACHE_ENTRIES, MAX_CACHE_BYTES)) {
      lruDelete(evictKey);
    }
  }
}

function isStoredBinaryRecord(val: unknown): val is StoredBinaryRecord {
  return (
    Boolean(val) &&
    typeof val === 'object' &&
    'buffer' in (val as Record<string, unknown>) &&
    (val as StoredBinaryRecord).buffer instanceof ArrayBuffer
  );
}

function openBlobDb(): Promise<IDBDatabase> {
  if (cachedDbPromise) return cachedDbPromise;
  cachedDbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      cachedDbPromise = null;
      reject(new Error('IndexedDB indisponível'));
      return;
    }
    const req = indexedDB.open(BLOB_DB_NAME, BLOB_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BLOB_STORE)) {
        db.createObjectStore(BLOB_STORE);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        cachedDbPromise = null;
      };
      db.onclose = () => {
        cachedDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      cachedDbPromise = null;
      reject(req.error || new Error('Falha ao abrir banco de arquivos'));
    };
  });
  return cachedDbPromise;
}

export async function saveBlob(
  id: string,
  blob: Blob,
  metaOrName?: string | { name?: string; type?: string }
): Promise<void> {
  // Materialize bytes immediately before any async revocation can happen
  const buffer = await blob.arrayBuffer();
  const fileName = typeof metaOrName === 'string' ? metaOrName : metaOrName?.name;
  const explicitType = typeof metaOrName === 'object' ? metaOrName?.type : undefined;
  const mimeType = explicitType || blob.type || 'application/octet-stream';
  const stableBlob = new Blob([buffer], { type: mimeType });

  const record: StoredBinaryRecord = {
    buffer,
    type: mimeType,
    name: fileName || (blob instanceof File ? blob.name : undefined),
    size: buffer.byteLength,
    savedAt: new Date().toISOString(),
  };

  let persistedToIdb = false;
  try {
    const db = await openBlobDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(BLOB_STORE, 'readwrite');
      tx.objectStore(BLOB_STORE).put(record, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Transação abortada'));
    });
    persistedToIdb = true;
  } catch {
    // Reset cached connection in case it closed unexpectedly and try legacy raw blob fallback
    cachedDbPromise = null;
    try {
      const db = await openBlobDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(BLOB_STORE, 'readwrite');
        tx.objectStore(BLOB_STORE).put(stableBlob, id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      persistedToIdb = true;
    } catch {
      persistedToIdb = false;
    }
  }

  if (persistedToIdb) {
    idbFailedFallback.delete(id);
    lruSet(id, stableBlob);
  } else {
    idbFailedFallback.set(id, stableBlob);
  }
}

export async function getBlob(id: string): Promise<Blob | null> {
  const cached = lruGet(id) || idbFailedFallback.get(id);
  if (cached && cached.size > 0) return cached;
  try {
    const db = await openBlobDb();
    const record = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(BLOB_STORE, 'readonly');
      const req = tx.objectStore(BLOB_STORE).get(id);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    if (isStoredBinaryRecord(record)) {
      const blob = new Blob([record.buffer], { type: record.type || 'application/octet-stream' });
      lruSet(id, blob);
      return blob;
    }
    if (record instanceof Blob) {
      lruSet(id, record);
      return record;
    }
    return null;
  } catch {
    cachedDbPromise = null;
    return cached || null;
  }
}

export async function hasBlob(id: string): Promise<boolean> {
  if (hotLruCache.has(id) || idbFailedFallback.has(id)) return true;
  try {
    const db = await openBlobDb();
    const key = await new Promise<IDBValidKey | undefined>((resolve, reject) => {
      const tx = db.transaction(BLOB_STORE, 'readonly');
      const req = tx.objectStore(BLOB_STORE).getKey(id);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return key !== undefined;
  } catch {
    cachedDbPromise = null;
    return false;
  }
}

export async function listAllBlobIds(): Promise<string[]> {
  const ids = new Set<string>([...hotLruCache.keys(), ...idbFailedFallback.keys()]);
  try {
    const db = await openBlobDb();
    const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
      const tx = db.transaction(BLOB_STORE, 'readonly');
      const req = tx.objectStore(BLOB_STORE).getAllKeys();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    for (const k of keys) {
      if (typeof k === 'string') ids.add(k);
    }
  } catch {
    cachedDbPromise = null;
  }
  return Array.from(ids);
}

export async function getBlobStorageStats(): Promise<{ count: number; totalBytes: number }> {
  try {
    const db = await openBlobDb();
    return await new Promise<{ count: number; totalBytes: number }>((resolve, reject) => {
      const tx = db.transaction(BLOB_STORE, 'readonly');
      const req = tx.objectStore(BLOB_STORE).openCursor();
      let count = 0;
      let totalBytes = 0;
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve({ count, totalBytes });
          return;
        }
        count += 1;
        const val = cursor.value;
        if (isStoredBinaryRecord(val)) {
          totalBytes += val.size || val.buffer.byteLength;
        } else if (val instanceof Blob) {
          totalBytes += val.size;
        }
        cursor.continue();
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    let totalBytes = 0;
    for (const b of idbFailedFallback.values()) totalBytes += b.size;
    return { count: idbFailedFallback.size, totalBytes };
  }
}

export async function pruneOrphanBlobs(
  referencedIds: Set<string>,
  options?: { minAgeMs?: number }
): Promise<{ removed: number; freedBytes: number }> {
  let removed = 0;
  let freedBytes = 0;
  const minAgeMs = Math.max(0, options?.minAgeMs ?? 0);
  const cutoffMs = minAgeMs > 0 ? Date.now() - minAgeMs : Number.POSITIVE_INFINITY;

  for (const [id, blob] of Array.from(idbFailedFallback.entries())) {
    if (!referencedIds.has(id) && minAgeMs === 0) {
      freedBytes += blob.size;
      removed += 1;
      idbFailedFallback.delete(id);
    }
  }
  for (const id of Array.from(hotLruCache.keys())) {
    if (!referencedIds.has(id) && minAgeMs === 0) lruDelete(id);
  }

  try {
    const db = await openBlobDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(BLOB_STORE, 'readwrite');
      const req = tx.objectStore(BLOB_STORE).openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        const key = String(cursor.key);
        if (!referencedIds.has(key)) {
          const val = cursor.value;
          if (minAgeMs > 0 && isStoredBinaryRecord(val) && val.savedAt) {
            const savedMs = Date.parse(val.savedAt);
            if (Number.isFinite(savedMs) && savedMs > cutoffMs) {
              cursor.continue();
              return;
            }
          }
          if (isStoredBinaryRecord(val)) {
            freedBytes += val.size || val.buffer.byteLength;
          } else if (val instanceof Blob) {
            freedBytes += val.size;
          }
          removed += 1;
          lruDelete(key);
          cursor.delete();
        }
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    cachedDbPromise = null;
  }

  return { removed, freedBytes };
}

export async function deleteBlob(id: string): Promise<void> {
  lruDelete(id);
  idbFailedFallback.delete(id);
  try {
    const db = await openBlobDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(BLOB_STORE, 'readwrite');
      tx.objectStore(BLOB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    cachedDbPromise = null;
  }
}

export async function deleteBlobsByIds(ids: string[]): Promise<void> {
  const clean = ids.filter(Boolean);
  if (clean.length === 0) return;
  for (const id of clean) {
    lruDelete(id);
    idbFailedFallback.delete(id);
  }
  try {
    const db = await openBlobDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(BLOB_STORE, 'readwrite');
      const store = tx.objectStore(BLOB_STORE);
      for (const id of clean) store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    cachedDbPromise = null;
  }
}

export function triggerBlobDownload(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
