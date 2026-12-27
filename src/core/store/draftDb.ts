/**
 * Granular asynchronous IndexedDB store for manuscript chapter drafts and
 * offline-resilient autosave without hitting the 5 MB localStorage ceiling.
 */
const DRAFT_DB_NAME = 'odira_chapter_drafts_v1';
const DRAFT_DB_VERSION = 1;
const DRAFT_STORE_NAME = 'drafts';

export interface ChapterDraftRecord {
  noteId: string;
  universeId: string;
  title: string;
  richHtml: string;
  updatedAt: string;
}

let cachedDraftDbPromise: Promise<IDBDatabase> | null = null;

function openDraftDb(): Promise<IDBDatabase> {
  if (cachedDraftDbPromise) return cachedDraftDbPromise;
  cachedDraftDbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      cachedDraftDbPromise = null;
      reject(new Error('IndexedDB indisponível'));
      return;
    }
    const req = indexedDB.open(DRAFT_DB_NAME, DRAFT_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DRAFT_STORE_NAME)) {
        db.createObjectStore(DRAFT_STORE_NAME, { keyPath: 'noteId' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        cachedDraftDbPromise = null;
      };
      db.onclose = () => {
        cachedDraftDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      cachedDraftDbPromise = null;
      reject(req.error || new Error('Falha ao abrir banco de rascunhos'));
    };
  });
  return cachedDraftDbPromise;
}

export async function saveChapterDraft(draft: ChapterDraftRecord): Promise<boolean> {
  try {
    const db = await openDraftDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DRAFT_STORE_NAME, 'readwrite');
      tx.objectStore(DRAFT_STORE_NAME).put(draft);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error || new Error('Transação abortada'));
      tx.onerror = () => reject(tx.error || new Error('Erro ao gravar rascunho'));
    });
    return true;
  } catch {
    return false;
  }
}

export async function loadChapterDraft(noteId: string): Promise<ChapterDraftRecord | null> {
  try {
    const db = await openDraftDb();
    return await new Promise<ChapterDraftRecord | null>((resolve, reject) => {
      const tx = db.transaction(DRAFT_STORE_NAME, 'readonly');
      const req = tx.objectStore(DRAFT_STORE_NAME).get(noteId);
      req.onsuccess = () => resolve((req.result as ChapterDraftRecord | undefined) ?? null);
      req.onerror = () => reject(req.error || new Error('Erro ao ler rascunho'));
    });
  } catch {
    return null;
  }
}

export async function loadAllChapterDrafts(universeId?: string): Promise<ChapterDraftRecord[]> {
  try {
    const db = await openDraftDb();
    const all = await new Promise<ChapterDraftRecord[]>((resolve, reject) => {
      const tx = db.transaction(DRAFT_STORE_NAME, 'readonly');
      const req = tx.objectStore(DRAFT_STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as ChapterDraftRecord[]) || []);
      req.onerror = () => reject(req.error || new Error('Erro ao listar rascunhos'));
    });
    return universeId ? all.filter((d) => d.universeId === universeId) : all;
  } catch {
    return [];
  }
}

export async function deleteChapterDraft(noteId: string): Promise<void> {
  try {
    const db = await openDraftDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DRAFT_STORE_NAME, 'readwrite');
      tx.objectStore(DRAFT_STORE_NAME).delete(noteId);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error || new Error('Transação abortada'));
      tx.onerror = () => reject(tx.error || new Error('Erro ao apagar rascunho'));
    });
  } catch {
    // ignore
  }
}
