import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  db,
  guardFirestoreWrite,
  isFirestoreCircuitOpen,
} from '../../../services/firebaseClient';
import type {
  FnafClientActionKind,
  FnafCoopInputRecord,
  FnafCoopLobbySummary,
  FnafCoopMember,
  FnafRoomId,
  FnafShiftState,
} from './fnafTypes';

export const FNAF_SHIFT_PRESENCE_PREFIX = 'fnaf_shift:';
const HOST_STATE_THROTTLE_MS = 180;
const LOBBY_TTL_MS = 15 * 60 * 1000;

export function makeFnafShiftPresenceMapId(shiftId: string): string {
  return `${FNAF_SHIFT_PRESENCE_PREFIX}${shiftId}`;
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 5; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function parseMembers(raw: unknown): FnafCoopMember[] {
  if (typeof raw !== 'string' || !raw.startsWith('[')) return [];
  try {
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return [];
    return arr
      .filter(
        (m): m is FnafCoopMember =>
          Boolean(m) &&
          typeof (m as FnafCoopMember).uid === 'string' &&
          typeof (m as FnafCoopMember).name === 'string'
      )
      .slice(0, 4);
  } catch {
    return [];
  }
}

function parseShiftState(raw: unknown): FnafShiftState | null {
  if (typeof raw !== 'string' || !raw.startsWith('{')) return null;
  try {
    return JSON.parse(raw) as FnafShiftState;
  } catch {
    return null;
  }
}

/**
 * Lista em tempo real salas Co-op abertas ou em andamento (`fnafShifts`).
 */
export function subscribeOpenFnafShifts(
  onShifts: (shifts: FnafCoopLobbySummary[]) => void
): () => void {
  if (isFirestoreCircuitOpen()) {
    onShifts([]);
    return () => undefined;
  }
  try {
    const q = query(collection(db, 'fnafShifts'), where('hubId', '==', 'global'));
    return onSnapshot(
      q,
      (snap) => {
        const now = Date.now();
        const list: FnafCoopLobbySummary[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          if (!d || typeof d.shiftId !== 'string') return;
          const updatedAtMs = toMillis(d.updatedAt);
          if (now - updatedAtMs > LOBBY_TTL_MS || d.status === 'closed') return;
          const memberUids = Array.isArray(d.memberUids)
            ? d.memberUids.filter((u): u is string => typeof u === 'string')
            : [];
          list.push({
            shiftId: d.shiftId,
            roomCode: typeof d.roomCode === 'string' ? d.roomCode : 'FAZ01',
            hostUid: typeof d.hostUid === 'string' ? d.hostUid : '',
            hostName: typeof d.hostName === 'string' ? d.hostName : 'Guarda',
            status: d.status,
            nightNumber: typeof d.nightNumber === 'number' ? d.nightNumber : 1,
            isCustomNight: Boolean(d.isCustomNight),
            memberUids,
            members: parseMembers(d.membersJson),
            state: parseShiftState(d.stateJson),
            updatedAtMs,
          });
        });
        list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        onShifts(list);
      },
      () => onShifts([])
    );
  } catch {
    onShifts([]);
    return () => undefined;
  }
}

/**
 * Assina um único turno Co-op ativo (`fnafShifts/{shiftId}`).
 */
export function subscribeFnafShiftById(
  shiftId: string,
  onUpdate: (summary: FnafCoopLobbySummary | null) => void
): () => void {
  if (!shiftId || isFirestoreCircuitOpen()) {
    onUpdate(null);
    return () => undefined;
  }
  try {
    return onSnapshot(
      doc(db, 'fnafShifts', shiftId),
      (docSnap) => {
        if (!docSnap.exists()) {
          onUpdate(null);
          return;
        }
        const d = docSnap.data();
        const memberUids = Array.isArray(d.memberUids)
          ? d.memberUids.filter((u): u is string => typeof u === 'string')
          : [];
        onUpdate({
          shiftId: d.shiftId,
          roomCode: typeof d.roomCode === 'string' ? d.roomCode : 'FAZ01',
          hostUid: typeof d.hostUid === 'string' ? d.hostUid : '',
          hostName: typeof d.hostName === 'string' ? d.hostName : 'Guarda',
          status: d.status,
          nightNumber: typeof d.nightNumber === 'number' ? d.nightNumber : 1,
          isCustomNight: Boolean(d.isCustomNight),
          memberUids,
          members: parseMembers(d.membersJson),
          state: parseShiftState(d.stateJson),
          updatedAtMs: toMillis(d.updatedAt),
        });
      },
      () => onUpdate(null)
    );
  } catch {
    onUpdate(null);
    return () => undefined;
  }
}

/**
 * Cria uma nova sala Co-op (2–4 jogadores) como Host.
 */
export async function createCoopFnafShift(
  user: User | null,
  hostDisplayName: string,
  nightNumber: number,
  isCustomNight: boolean
): Promise<FnafCoopLobbySummary | null> {
  if (!user || !user.emailVerified || isFirestoreCircuitOpen()) return null;
  const shiftId = `shift_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const roomCode = makeRoomCode();
  const cleanName = hostDisplayName.trim().slice(0, 60) || 'Guarda';
  const members: FnafCoopMember[] = [
    { uid: user.uid, name: cleanName, maskOn: false, ready: true },
  ];

  const ok = await guardFirestoreWrite(
    async () => {
      await setDoc(doc(db, 'fnafShifts', shiftId), {
        hubId: 'global',
        shiftId,
        roomCode,
        hostUid: user.uid,
        hostName: cleanName,
        status: 'lobby',
        nightNumber: Math.max(1, Math.min(7, Math.round(nightNumber))),
        isCustomNight: Boolean(isCustomNight),
        memberUids: [user.uid],
        membersJson: JSON.stringify(members),
        stateJson: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return true;
    },
    () => undefined
  );

  if (!ok) return null;
  return {
    shiftId,
    roomCode,
    hostUid: user.uid,
    hostName: cleanName,
    status: 'lobby',
    nightNumber,
    isCustomNight,
    memberUids: [user.uid],
    members,
    state: null,
    updatedAtMs: Date.now(),
  };
}

/**
 * Entra numa sala Co-op existente em estado `lobby` (máximo 4 guardas).
 */
export async function joinCoopFnafShift(
  user: User | null,
  displayName: string,
  lobby: FnafCoopLobbySummary
): Promise<boolean> {
  if (!user || !user.emailVerified || isFirestoreCircuitOpen()) return false;
  if (lobby.memberUids.includes(user.uid)) return true;
  if (lobby.status !== 'lobby' || lobby.memberUids.length >= 4) return false;

  const cleanName = displayName.trim().slice(0, 60) || 'Guarda';
  const nextUids = [...lobby.memberUids, user.uid].slice(0, 4);
  const nextMembers: FnafCoopMember[] = [
    ...lobby.members.filter((m) => m.uid !== user.uid),
    { uid: user.uid, name: cleanName, maskOn: false, ready: true },
  ].slice(0, 4);

  const ok = await guardFirestoreWrite(
    async () => {
      await updateDoc(doc(db, 'fnafShifts', lobby.shiftId), {
        memberUids: nextUids,
        membersJson: JSON.stringify(nextMembers),
        updatedAt: serverTimestamp(),
      });
      return true;
    },
    () => undefined
  );
  return Boolean(ok);
}

/**
 * Sai de uma sala Co-op ou encerra a sala se for o Host.
 */
export async function leaveOrCloseCoopFnafShift(
  user: User | null,
  lobby: FnafCoopLobbySummary
): Promise<void> {
  if (!user || !user.emailVerified || isFirestoreCircuitOpen()) return;
  try {
    await deleteDoc(doc(db, 'fnafShifts', lobby.shiftId, 'inputs', user.uid));
  } catch {
    // Ignora se input ainda não existia
  }

  if (lobby.hostUid === user.uid) {
    await guardFirestoreWrite(
      async () => {
        const inputsSnap = await getDocs(collection(db, 'fnafShifts', lobby.shiftId, 'inputs'));
        for (const d of inputsSnap.docs) {
          await deleteDoc(d.ref);
        }
        await deleteDoc(doc(db, 'fnafShifts', lobby.shiftId));
      },
      () => undefined
    );
    return;
  }

  const nextUids = lobby.memberUids.filter((u) => u !== user.uid);
  const nextMembers = lobby.members.filter((m) => m.uid !== user.uid);
  if (nextUids.length === 0) return;

  await guardFirestoreWrite(
    async () => {
      await updateDoc(doc(db, 'fnafShifts', lobby.shiftId), {
        memberUids: nextUids,
        membersJson: JSON.stringify(nextMembers),
        updatedAt: serverTimestamp(),
      });
    },
    () => undefined
  );
}

/**
 * Envia uma ação discreta / estado de máscara ou câmera do cliente para `/fnafShifts/{shiftId}/inputs/{uid}`
 * (zero contenção de escrita entre os 4 guardas!).
 */
export async function publishFnafClientInput(
  user: User | null,
  shiftId: string,
  input: {
    actorName: string;
    maskOn: boolean;
    lookingCam: FnafRoomId | '';
    actionSeq: number;
    actionKind: FnafClientActionKind | '';
    actionTarget: string;
  }
): Promise<void> {
  if (!user || !user.emailVerified || !shiftId || isFirestoreCircuitOpen()) return;
  await guardFirestoreWrite(
    async () => {
      await setDoc(doc(db, 'fnafShifts', shiftId, 'inputs', user.uid), {
        uid: user.uid,
        actorName: (input.actorName.trim() || 'Guarda').slice(0, 60),
        maskOn: Boolean(input.maskOn),
        lookingCam: input.lookingCam.slice(0, 32),
        actionSeq: Math.max(0, Math.round(input.actionSeq)),
        actionKind: input.actionKind.slice(0, 40),
        actionTarget: input.actionTarget.slice(0, 40),
        updatedAt: serverTimestamp(),
      });
    },
    () => undefined
  );
}

/**
 * Assina todos os inputs dos guardas da sessão (usado pelo Host para processar ações discretas e câmeras vigiadas!).
 */
export function subscribeFnafShiftInputs(
  shiftId: string,
  onInputs: (inputs: FnafCoopInputRecord[]) => void
): () => void {
  if (!shiftId || isFirestoreCircuitOpen()) {
    onInputs([]);
    return () => undefined;
  }
  try {
    return onSnapshot(
      collection(db, 'fnafShifts', shiftId, 'inputs'),
      (snap) => {
        const list: FnafCoopInputRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          if (!d || typeof d.uid !== 'string') return;
          list.push({
            uid: d.uid,
            actorName: typeof d.actorName === 'string' ? d.actorName : 'Guarda',
            maskOn: Boolean(d.maskOn),
            lookingCam: (typeof d.lookingCam === 'string' ? d.lookingCam : '') as FnafRoomId | '',
            actionSeq: typeof d.actionSeq === 'number' ? d.actionSeq : 0,
            actionKind: (typeof d.actionKind === 'string' ? d.actionKind : '') as FnafClientActionKind | '',
            actionTarget: typeof d.actionTarget === 'string' ? d.actionTarget : '',
            updatedAtMs: toMillis(d.updatedAt),
          });
        });
        onInputs(list);
      },
      () => onInputs([])
    );
  } catch {
    onInputs([]);
    return () => undefined;
  }
}

/**
 * Publicador Host-Autoritativo com throttling (~180ms) para sincronizar `FnafShiftState` no Co-op.
 */
export class FnafHostStatePublisher {
  private lastSentAt = 0;
  private timerId: number | null = null;
  private pending: {
    user: User;
    shiftId: string;
    state: FnafShiftState;
  } | null = null;

  publish(user: User | null, shiftId: string, state: FnafShiftState, immediate = false): void {
    if (!user || !user.emailVerified || !shiftId || isFirestoreCircuitOpen()) return;
    this.pending = { user, shiftId, state };

    const elapsed = Date.now() - this.lastSentAt;
    if (immediate || elapsed >= HOST_STATE_THROTTLE_MS) {
      if (this.timerId !== null && typeof window !== 'undefined') {
        window.clearTimeout(this.timerId);
        this.timerId = null;
      }
      this.flush();
    } else if (this.timerId === null && typeof window !== 'undefined') {
      this.timerId = window.setTimeout(() => {
        this.timerId = null;
        this.flush();
      }, HOST_STATE_THROTTLE_MS - elapsed);
    }
  }

  private flush(): void {
    const item = this.pending;
    if (!item || isFirestoreCircuitOpen()) return;
    this.pending = null;
    this.lastSentAt = Date.now();

    const stateJson = JSON.stringify(item.state);
    if (stateJson.length > 34_000) return;

    void guardFirestoreWrite(
      async () => {
        await updateDoc(doc(db, 'fnafShifts', item.shiftId), {
          status: item.state.status,
          stateJson,
          updatedAt: serverTimestamp(),
        });
      },
      () => undefined
    );
  }

  dispose(): void {
    if (this.timerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    this.pending = null;
  }
}
