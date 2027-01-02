import type { User } from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import type {
  CalendarWorkspaceData,
  CharacterAvatar,
  ConlangDictionary,
  CrossModuleLink,
  GalleryWorkspaceData,
  LibraryWorkspaceData,
  MusicWorkspaceData,
  QuickNoteItem,
  StandaloneTask,
  StudioWorkspaceData,
  TimelineEvent,
  Universe,
  VaultDatabase,
  VaultFolder,
  VaultNote,
  VisualWorkspaceData,
  WorldBibleEntry,
  WorldLocation,
  WorldMap,
} from '../core/types/vault';
import { db, guardFirestoreWrite, isFirestoreCircuitOpen } from './firebaseClient';

export interface SharedSpaceMember {
  uid: string;
  name: string;
  joinedAtMs: number;
}

/**
 * Pacote de dados exclusivo de um único Espaço (sem estado de navegação/abas locais!).
 * Permite que 2+ pessoas trabalhem simultaneamente no mesmo Espaço (inclusive em abas
 * diferentes do Estúdio de Personagens, Desenho, Literário, Música, etc.) sincronizando
 * todas as mudanças de conteúdo sem afetar a tela/aba aberta de cada pessoa.
 */
export interface SharedSpaceBundle {
  universe: Universe;
  notes: VaultNote[];
  folders: VaultFolder[];
  characterAvatars: CharacterAvatar[];
  worldBibleEntries: WorldBibleEntry[];
  timelineEvents: TimelineEvent[];
  maps: WorldMap[];
  locations: WorldLocation[];
  conlangDictionaries: ConlangDictionary[];
  quickNotes: QuickNoteItem[];
  standaloneTasks: StandaloneTask[];
  crossLinks: CrossModuleLink[];
  studioData?: StudioWorkspaceData;
  visualData?: VisualWorkspaceData;
  galleryData?: GalleryWorkspaceData;
  musicData?: MusicWorkspaceData;
  calendarData?: CalendarWorkspaceData;
  libraryData?: LibraryWorkspaceData;
}

export interface SharedSpaceRecord {
  shareCode: string;
  spaceId: string;
  name: string;
  ownerUid: string;
  ownerName: string;
  memberUids: string[];
  members: SharedSpaceMember[];
  stateSeq: number;
  bundle: SharedSpaceBundle | null;
  updatedAtMs: number;
}

const SHARE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateSpaceShareCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += SHARE_CODE_ALPHABET[Math.floor(Math.random() * SHARE_CODE_ALPHABET.length)];
  }
  return `ODIRA-${code}`;
}

export function normalizeShareCode(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('ODIRA-')) {
    return cleaned.slice(0, 32);
  }
  return `ODIRA-${cleaned.replace(/-/g, '')}`.slice(0, 32);
}

export function parseSharedSpaceMembers(raw: unknown): SharedSpaceMember[] {
  if (typeof raw !== 'string' || !raw.startsWith('[')) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m): m is SharedSpaceMember =>
          Boolean(m) &&
          typeof (m as SharedSpaceMember).uid === 'string' &&
          typeof (m as SharedSpaceMember).name === 'string',
      )
      .slice(0, 12);
  } catch {
    return [];
  }
}

export function extractSharedSpaceBundle(
  vault: VaultDatabase,
  spaceId: string,
): SharedSpaceBundle | null {
  const universe = (vault.universes ?? []).find((u) => u.id === spaceId);
  if (!universe) return null;

  return {
    universe,
    notes: (vault.notes ?? []).filter((n) => n.universeId === spaceId),
    folders: (vault.folders ?? []).filter((f) => f.universeId === spaceId),
    characterAvatars: (vault.characterAvatars ?? []).filter((a) => a.universeId === spaceId),
    worldBibleEntries: (vault.worldBibleEntries ?? []).filter((w) => w.universeId === spaceId),
    timelineEvents: (vault.timelineEvents ?? []).filter((t) => t.universeId === spaceId),
    maps: (vault.maps ?? []).filter((m) => m.universeId === spaceId),
    locations: (vault.locations ?? []).filter((l) => l.universeId === spaceId),
    conlangDictionaries: (vault.conlangDictionaries ?? []).filter((c) => c.universeId === spaceId),
    quickNotes: (vault.quickNotes ?? []).filter((q) => q.universeId === spaceId),
    standaloneTasks: (vault.standaloneTasks ?? []).filter((t) => t.universeId === spaceId),
    crossLinks: (vault.crossLinks ?? []).filter((c) => c.universeId === spaceId),
    studioData: vault.studioData?.[spaceId],
    visualData: vault.visualData?.[spaceId],
    galleryData: vault.galleryData?.[spaceId],
    musicData: vault.musicData?.[spaceId],
    calendarData: vault.calendarData?.[spaceId],
    libraryData: vault.libraryData?.[spaceId],
  };
}

/**
 * Aplica o pacote recebido de um Espaço compartilhado no `VaultDatabase` local,
 * preservando integralmente todos os outros espaços privados e sem mexer em
 * `activeUniverseId`, `settings` ou abas abertas localmente.
 */
export function applySharedSpaceBundleToVault(
  vault: VaultDatabase,
  bundle: SharedSpaceBundle,
  shareCode: string,
): VaultDatabase {
  const spaceId = bundle.universe.id;
  const nextUniverse: Universe = { ...bundle.universe, shareCode };
  const universes = vault.universes ?? [];
  const hasUniverse = universes.some((u) => u.id === spaceId);

  return {
    ...vault,
    universes: hasUniverse
      ? universes.map((u) => (u.id === spaceId ? nextUniverse : u))
      : [...universes, nextUniverse],
    notes: [
      ...(vault.notes ?? []).filter((n) => n.universeId !== spaceId),
      ...bundle.notes,
    ],
    folders: [
      ...(vault.folders ?? []).filter((f) => f.universeId !== spaceId),
      ...bundle.folders,
    ],
    characterAvatars: [
      ...(vault.characterAvatars ?? []).filter((a) => a.universeId !== spaceId),
      ...(bundle.characterAvatars ?? []),
    ],
    worldBibleEntries: [
      ...(vault.worldBibleEntries ?? []).filter((w) => w.universeId !== spaceId),
      ...(bundle.worldBibleEntries ?? []),
    ],
    timelineEvents: [
      ...(vault.timelineEvents ?? []).filter((t) => t.universeId !== spaceId),
      ...(bundle.timelineEvents ?? []),
    ],
    maps: [
      ...(vault.maps ?? []).filter((m) => m.universeId !== spaceId),
      ...(bundle.maps ?? []),
    ],
    locations: [
      ...(vault.locations ?? []).filter((l) => l.universeId !== spaceId),
      ...(bundle.locations ?? []),
    ],
    conlangDictionaries: [
      ...(vault.conlangDictionaries ?? []).filter((c) => c.universeId !== spaceId),
      ...(bundle.conlangDictionaries ?? []),
    ],
    quickNotes: [
      ...(vault.quickNotes ?? []).filter((q) => q.universeId !== spaceId),
      ...bundle.quickNotes,
    ],
    standaloneTasks: [
      ...(vault.standaloneTasks ?? []).filter((t) => t.universeId !== spaceId),
      ...bundle.standaloneTasks,
    ],
    crossLinks: [
      ...(vault.crossLinks ?? []).filter((c) => c.universeId !== spaceId),
      ...bundle.crossLinks,
    ],
    studioData: bundle.studioData
      ? { ...(vault.studioData ?? {}), [spaceId]: bundle.studioData }
      : vault.studioData,
    visualData: bundle.visualData
      ? { ...(vault.visualData ?? {}), [spaceId]: bundle.visualData }
      : vault.visualData,
    galleryData: bundle.galleryData
      ? { ...(vault.galleryData ?? {}), [spaceId]: bundle.galleryData }
      : vault.galleryData,
    musicData: bundle.musicData
      ? { ...(vault.musicData ?? {}), [spaceId]: bundle.musicData }
      : vault.musicData,
    calendarData: bundle.calendarData
      ? { ...(vault.calendarData ?? {}), [spaceId]: bundle.calendarData }
      : vault.calendarData,
    libraryData: bundle.libraryData
      ? { ...(vault.libraryData ?? {}), [spaceId]: bundle.libraryData }
      : vault.libraryData,
  };
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function parseSharedDoc(
  shareCode: string,
  d: Record<string, unknown>,
): SharedSpaceRecord | null {
  if (typeof d.spaceId !== 'string' || typeof d.ownerUid !== 'string') return null;
  let bundle: SharedSpaceBundle | null = null;
  if (typeof d.payloadJson === 'string' && d.payloadJson.startsWith('{')) {
    try {
      bundle = JSON.parse(d.payloadJson) as SharedSpaceBundle;
    } catch {
      bundle = null;
    }
  }
  const memberUids = Array.isArray(d.memberUids)
    ? d.memberUids.filter((u): u is string => typeof u === 'string')
    : [];
  return {
    shareCode,
    spaceId: d.spaceId,
    name: typeof d.name === 'string' ? d.name : 'Espaço Compartilhado',
    ownerUid: d.ownerUid,
    ownerName: typeof d.ownerName === 'string' ? d.ownerName : 'Criador',
    memberUids,
    members: parseSharedSpaceMembers(d.membersJson),
    stateSeq: typeof d.stateSeq === 'number' ? d.stateSeq : 0,
    bundle,
    updatedAtMs: toMillis(d.updatedAt),
  };
}

/**
 * Cria (ou atualiza) o código de compartilhamento de um Espaço no Firestore.
 */
export async function enableSharedSpaceCode(
  user: User | null,
  displayName: string,
  vault: VaultDatabase,
  spaceId: string,
  preferredCode?: string,
): Promise<{ shareCode: string; record: SharedSpaceRecord } | null> {
  if (!user || !user.emailVerified || isFirestoreCircuitOpen()) return null;
  const bundle = extractSharedSpaceBundle(vault, spaceId);
  if (!bundle) return null;

  const shareCode = normalizeShareCode(preferredCode || bundle.universe.shareCode || '') || generateSpaceShareCode();
  const bundleWithCode: SharedSpaceBundle = {
    ...bundle,
    universe: { ...bundle.universe, shareCode },
  };
  const payloadJson = JSON.stringify(bundleWithCode);
  if (payloadJson.length > 645_000) return null;

  const cleanName = (displayName.trim() || 'Criador').slice(0, 60);
  const members: SharedSpaceMember[] = [
    { uid: user.uid, name: cleanName, joinedAtMs: Date.now() },
  ];

  const ok = await guardFirestoreWrite(
    async () => {
      const ref = doc(db, 'shared_spaces', shareCode);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const existing = parseSharedDoc(shareCode, snap.data() as Record<string, unknown>);
        if (existing && existing.memberUids.includes(user.uid)) {
          await updateDoc(ref, {
            name: bundle.universe.name.slice(0, 100),
            stateSeq: existing.stateSeq + 1,
            payloadJson,
            updatedAt: serverTimestamp(),
          });
          return true;
        }
      }
      await setDoc(ref, {
        shareCode,
        spaceId: bundle.universe.id,
        name: bundle.universe.name.slice(0, 100),
        ownerUid: user.uid,
        ownerName: cleanName,
        memberUids: [user.uid],
        membersJson: JSON.stringify(members),
        stateSeq: 1,
        payloadJson,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return true;
    },
    () => undefined,
  );

  if (!ok) return null;
  return {
    shareCode,
    record: {
      shareCode,
      spaceId: bundle.universe.id,
      name: bundle.universe.name,
      ownerUid: user.uid,
      ownerName: cleanName,
      memberUids: [user.uid],
      members,
      stateSeq: 1,
      bundle: bundleWithCode,
      updatedAtMs: Date.now(),
    },
  };
}

/**
 * Entra em um Espaço compartilhado existente usando o código `ODIRA-XXXXXX`.
 */
export async function joinSharedSpaceByCode(
  user: User | null,
  displayName: string,
  rawCode: string,
): Promise<SharedSpaceRecord | null> {
  if (!user || !user.emailVerified || isFirestoreCircuitOpen()) return null;
  const shareCode = normalizeShareCode(rawCode);
  if (!shareCode) return null;

  const ref = doc(db, 'shared_spaces', shareCode);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;

  const existing = parseSharedDoc(shareCode, snap.data() as Record<string, unknown>);
  if (!existing || !existing.bundle) return null;

  if (existing.memberUids.includes(user.uid)) {
    return existing;
  }
  if (existing.memberUids.length >= 12) return null;

  const cleanName = (displayName.trim() || 'Criador').slice(0, 60);
  const nextUids = [...existing.memberUids, user.uid].slice(0, 12);
  const nextMembers: SharedSpaceMember[] = [
    ...existing.members.filter((m) => m.uid !== user.uid),
    { uid: user.uid, name: cleanName, joinedAtMs: Date.now() },
  ].slice(0, 12);

  const ok = await guardFirestoreWrite(
    async () => {
      await updateDoc(ref, {
        memberUids: nextUids,
        membersJson: JSON.stringify(nextMembers),
        updatedAt: serverTimestamp(),
      });
      return true;
    },
    () => undefined,
  );
  if (!ok) return null;

  return {
    ...existing,
    memberUids: nextUids,
    members: nextMembers,
  };
}

/**
 * Publica alterações do Espaço compartilhado em tempo real (debounced pelo chamador).
 */
export async function publishSharedSpaceBundle(
  user: User | null,
  shareCode: string,
  vault: VaultDatabase,
  spaceId: string,
  nextSeq: number,
): Promise<boolean> {
  if (!user || !user.emailVerified || !shareCode || isFirestoreCircuitOpen()) return false;
  const bundle = extractSharedSpaceBundle(vault, spaceId);
  if (!bundle) return false;

  const payloadJson = JSON.stringify({
    ...bundle,
    universe: { ...bundle.universe, shareCode },
  });
  if (payloadJson.length > 645_000) return false;

  const ok = await guardFirestoreWrite(
    async () => {
      await updateDoc(doc(db, 'shared_spaces', shareCode), {
        name: bundle.universe.name.slice(0, 100),
        stateSeq: Math.max(1, Math.round(nextSeq)),
        payloadJson,
        updatedAt: serverTimestamp(),
      });
      return true;
    },
    () => undefined,
  );
  return Boolean(ok);
}

/**
 * Assina em tempo real o Espaço compartilhado ativo (`shared_spaces/{shareCode}`).
 */
export function subscribeSharedSpace(
  shareCode: string,
  onUpdate: (record: SharedSpaceRecord | null) => void,
): () => void {
  if (!shareCode || isFirestoreCircuitOpen()) {
    onUpdate(null);
    return () => undefined;
  }
  try {
    return onSnapshot(
      doc(db, 'shared_spaces', shareCode),
      (snap) => {
        if (!snap.exists()) {
          onUpdate(null);
          return;
        }
        onUpdate(parseSharedDoc(shareCode, snap.data() as Record<string, unknown>));
      },
      () => onUpdate(null),
    );
  } catch {
    onUpdate(null);
    return () => undefined;
  }
}
