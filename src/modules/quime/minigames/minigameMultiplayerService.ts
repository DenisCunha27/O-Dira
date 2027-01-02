import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  db,
  guardFirestoreWrite,
  isFirestoreCircuitOpen,
} from '../../../services/firebaseClient';
import type { MinigameId } from '../types';

export const PLAYER_SEAT_PALETTE = [
  '#34d399', // Assento 1: Verde Esmeralda
  '#fb7185', // Assento 2: Rosa Coral
  '#38bdf8', // Assento 3: Ciano Céu
  '#fbbf24', // Assento 4: Âmbar Dourado
] as const;

export const PLAYER_SEAT_SHADE_PALETTE = [
  '#059669',
  '#be123c',
  '#0284c7',
  '#b45309',
] as const;

export const STATION_HOST_STALE_MS = 25_000;
export const STATION_ABANDONED_TTL_MS = 120_000;
const HOST_STATE_THROTTLE_MS = 120;

export type MinigameStationStatus = 'waiting' | 'playing' | 'finished';

export interface MinigameSeatMember {
  uid: string;
  name: string;
  color: string;
  seatIndex: number;
  joinedAtMs: number;
}

export interface MinigameStationSummary {
  stationKey: string;
  mapId: string;
  stationId: string;
  gameId: MinigameId;
  hostUid: string;
  hostName: string;
  status: MinigameStationStatus;
  maxSeats: 2 | 4;
  seatUids: string[];
  seats: MinigameSeatMember[];
  stateSeq: number;
  stateJson: string;
  updatedAtMs: number;
}

export interface MinigameClientInputRecord {
  uid: string;
  actorName: string;
  actionSeq: number;
  actionKind: string;
  payloadJson: string;
  updatedAtMs: number;
}

export interface DeterministicDinoObstacleSpec {
  kind: 'cactus-sm' | 'cactus-lg' | 'cactus-pair' | 'rock' | 'ptero-high' | 'ptero-low';
  gapAfterPx: number;
  pickupKind: 'none' | 'star' | 'shield' | 'magnet';
  pickupYOffset: number;
  bossLane: 'high' | 'low';
}

export interface OnlineSnakeSpawnSpec {
  segments: Array<{ x: number; y: number }>;
  dir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
}

function sanitizeKeySegment(raw: string, maxLen: number): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!cleaned) return 'default';
  if (cleaned.length <= maxLen) return cleaned;
  // Hash tail deterministically so truncated keys never collide
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const suffix = (hash >>> 0).toString(36);
  return `${cleaned.slice(0, Math.max(4, maxLen - suffix.length - 1))}_${suffix}`;
}

/**
 * Gera a chave determinística de documento Firestore (`^[a-zA-Z0-9_-]{1,128}$`)
 * vinculada exatamente à estação física (`mapId + stationId + gameId`).
 */
export function buildMinigameStationKey(
  mapId: string,
  stationId: string,
  gameId: MinigameId,
): string {
  const safeMap = sanitizeKeySegment(mapId || 'vila', 52);
  const safeStation = sanitizeKeySegment(stationId || 'station', 48);
  const safeGame = sanitizeKeySegment(gameId, 16);
  return `st_${safeMap}__${safeStation}__${safeGame}`.slice(0, 128);
}

/**
 * Resolve o ID físico da estação no mapa priorizando o `linkedPropId` do móvel/arcade.
 */
export function resolveInteractableStationId(interactable: {
  id: string;
  linkedPropId?: string;
}): string {
  const propId = interactable.linkedPropId?.trim();
  if (propId) return propId;
  return interactable.id.trim() || 'station';
}

export function getMaxSeatsForMinigame(gameId: MinigameId): 2 | 4 {
  return gameId === 'chess' || gameId === 'tictactoe' ? 2 : 4;
}

export function resolveTwoPlayerSeatRole(seatIndex: number): 'p1' | 'p2' | 'spectator' {
  if (seatIndex === 0) return 'p1';
  if (seatIndex === 1) return 'p2';
  return 'spectator';
}

export function canActInTwoPlayerTurn(
  seatIndex: number,
  activeTurnSeat: 0 | 1,
  bothSeatsOccupied: boolean,
): boolean {
  if (!bothSeatsOccupied) return false;
  if (seatIndex !== 0 && seatIndex !== 1) return false;
  return seatIndex === activeTurnSeat;
}

/**
 * Gira o turno entre 2 a 4 jogadores sentados na Memória Online:
 * - Acertou par (`matchedPair === true`) -> mantém o mesmo `currentTurnSeat` (se ainda estiver ocupado).
 * - Errou (`matchedPair === false`) -> avança circularmente para o próximo assento ocupado.
 */
export function advanceMultiSeatTurn(
  occupiedSeatIndices: readonly number[],
  currentTurnSeat: number,
  matchedPair: boolean,
): number {
  const sorted = [...occupiedSeatIndices].sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  if (matchedPair && sorted.includes(currentTurnSeat)) {
    return currentTurnSeat;
  }
  const nextHigher = sorted.find((idx) => idx > currentTurnSeat);
  return nextHigher !== undefined ? nextHigher : sorted[0]!;
}

export interface DinoRaceStandingEntry {
  uid: string;
  name: string;
  seatIndex: number;
  score: number;
  alive: boolean;
}

export function rankDinoRaceRunners(
  entries: readonly DinoRaceStandingEntry[],
): DinoRaceStandingEntry[] {
  return [...entries].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    return a.seatIndex - b.seatIndex;
  });
}

/**
 * Escala o HP máximo do grupo de heróis e do Chefe na Raid Co-op RPG (1..4 jogadores).
 */
export function scaleCoopRpgBossAndHeroHp(
  baseBossHp: number,
  playerCount: number,
): { heroMaxHp: number; bossMaxHp: number } {
  const safePlayers = Math.max(1, Math.min(4, Math.floor(playerCount)));
  if (safePlayers <= 1) {
    return { heroMaxHp: 100, bossMaxHp: baseBossHp };
  }
  return {
    heroMaxHp: 100 + (safePlayers - 1) * 35,
    bossMaxHp: Math.round(baseBossHp * (1 + (safePlayers - 1) * 0.45)),
  };
}

export function createSeededRng(seed: number): () => number {
  let t = (Math.floor(seed) >>> 0) || 1;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Gera obstáculos, pickups e pistas de chefe 100% determinísticos para a corrida Dino Run 2–4p.
 */
export function generateDeterministicDinoEvent(
  raceSeed: number,
  eventIndex: number,
): DeterministicDinoObstacleSpec {
  const mixedSeed = ((raceSeed >>> 0) ^ Math.imul(eventIndex + 1, 0x9e3779b1)) >>> 0;
  const rng = createSeededRng(mixedSeed);
  const roll = rng();
  const highRoll = rng();
  const gapRoll = rng();
  const pickupRoll = rng();
  const pickupKindRoll = rng();
  const pickupYRoll = rng();
  const bossRoll = rng();

  let kind: DeterministicDinoObstacleSpec['kind'];
  if (eventIndex >= 5 && roll < 0.34) {
    kind = highRoll < 0.55 ? 'ptero-high' : 'ptero-low';
  } else if (roll < 0.52) {
    kind = 'cactus-sm';
  } else if (roll < 0.72) {
    kind = 'cactus-lg';
  } else if (roll < 0.88) {
    kind = 'cactus-pair';
  } else {
    kind = 'rock';
  }

  let pickupKind: DeterministicDinoObstacleSpec['pickupKind'] = 'none';
  if (pickupRoll < 0.38) {
    if (pickupKindRoll < 0.22) pickupKind = 'shield';
    else if (pickupKindRoll < 0.44) pickupKind = 'magnet';
    else pickupKind = 'star';
  }

  return {
    kind,
    gapAfterPx: Math.round(135 + gapRoll * 115),
    pickupKind,
    pickupYOffset: Math.round(26 + pickupYRoll * 44),
    bossLane: bossRoll < 0.5 ? 'high' : 'low',
  };
}

/**
 * Posições iniciais seguras nos 4 quadrantes da grade 20×16 da Cobrinha Online (2–4p).
 */
export function getOnlineSnakeCornerSpawn(seatIndex: number): OnlineSnakeSpawnSpec {
  const slot = ((seatIndex % 4) + 4) % 4;
  if (slot === 0) {
    return {
      segments: [
        { x: 4, y: 3 },
        { x: 3, y: 3 },
        { x: 2, y: 3 },
      ],
      dir: 'RIGHT',
    };
  }
  if (slot === 1) {
    return {
      segments: [
        { x: 15, y: 12 },
        { x: 16, y: 12 },
        { x: 17, y: 12 },
      ],
      dir: 'LEFT',
    };
  }
  if (slot === 2) {
    return {
      segments: [
        { x: 15, y: 3 },
        { x: 16, y: 3 },
        { x: 17, y: 3 },
      ],
      dir: 'LEFT',
    };
  }
  return {
    segments: [
      { x: 4, y: 12 },
      { x: 3, y: 12 },
      { x: 2, y: 12 },
    ],
    dir: 'RIGHT',
  };
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export function parseStationSeats(raw: unknown, maxSeats: 2 | 4): MinigameSeatMember[] {
  if (typeof raw !== 'string' || !raw.startsWith('[')) return [];
  try {
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return [];
    const seenUids = new Set<string>();
    const seenIdx = new Set<number>();
    const out: MinigameSeatMember[] = [];
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Partial<MinigameSeatMember>;
      if (typeof rec.uid !== 'string' || !rec.uid || seenUids.has(rec.uid)) continue;
      const idx =
        typeof rec.seatIndex === 'number' &&
        Number.isInteger(rec.seatIndex) &&
        rec.seatIndex >= 0 &&
        rec.seatIndex < maxSeats &&
        !seenIdx.has(rec.seatIndex)
          ? rec.seatIndex
          : -1;
      if (idx < 0) continue;
      seenUids.add(rec.uid);
      seenIdx.add(idx);
      out.push({
        uid: rec.uid,
        name: (typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim() : 'Jogador').slice(
          0,
          60,
        ),
        color: PLAYER_SEAT_PALETTE[idx] ?? PLAYER_SEAT_PALETTE[0],
        seatIndex: idx,
        joinedAtMs: typeof rec.joinedAtMs === 'number' ? rec.joinedAtMs : Date.now(),
      });
    }
    out.sort((a, b) => a.seatIndex - b.seatIndex);
    return out.slice(0, maxSeats);
  } catch {
    return [];
  }
}

/**
 * Atribui o menor `seatIndex` livre (`0..maxSeats-1`) ou atualiza o nome caso já esteja sentado.
 * Se a mesa já estiver lotada, mantém `joined: false` e `seatIndex: -1` (modo Espectador).
 */
export function assignOrUpdateStationSeats(
  existingSeats: readonly MinigameSeatMember[],
  uid: string,
  displayName: string,
  maxSeats: 2 | 4,
  nowMs = Date.now(),
): {
  joined: boolean;
  seatIndex: number;
  seats: MinigameSeatMember[];
  seatUids: string[];
} {
  const cleanName = (displayName.trim() || 'Jogador').slice(0, 60);
  const sorted = [...existingSeats]
    .filter((s) => s.seatIndex >= 0 && s.seatIndex < maxSeats)
    .sort((a, b) => a.seatIndex - b.seatIndex);

  const already = sorted.find((s) => s.uid === uid);
  if (already) {
    const updated = sorted.map((s) =>
      s.uid === uid
        ? {
            ...s,
            name: cleanName,
            color: PLAYER_SEAT_PALETTE[s.seatIndex] ?? PLAYER_SEAT_PALETTE[0],
          }
        : s,
    );
    return {
      joined: true,
      seatIndex: already.seatIndex,
      seats: updated,
      seatUids: updated.map((s) => s.uid),
    };
  }

  if (sorted.length >= maxSeats) {
    return {
      joined: false,
      seatIndex: -1,
      seats: sorted,
      seatUids: sorted.map((s) => s.uid),
    };
  }

  const occupied = new Set(sorted.map((s) => s.seatIndex));
  let freeIndex = 0;
  while (occupied.has(freeIndex) && freeIndex < maxSeats) {
    freeIndex += 1;
  }

  const nextSeats = [
    ...sorted,
    {
      uid,
      name: cleanName,
      color: PLAYER_SEAT_PALETTE[freeIndex] ?? PLAYER_SEAT_PALETTE[0],
      seatIndex: freeIndex,
      joinedAtMs: nowMs,
    },
  ].sort((a, b) => a.seatIndex - b.seatIndex);

  return {
    joined: true,
    seatIndex: freeIndex,
    seats: nextSeats,
    seatUids: nextSeats.map((s) => s.uid),
  };
}

export function removePlayerFromStationSeats(
  existingSeats: readonly MinigameSeatMember[],
  uid: string,
): {
  seats: MinigameSeatMember[];
  seatUids: string[];
} {
  const nextSeats = existingSeats
    .filter((s) => s.uid !== uid)
    .sort((a, b) => a.seatIndex - b.seatIndex);
  return {
    seats: nextSeats,
    seatUids: nextSeats.map((s) => s.uid),
  };
}

/**
 * Determina o Host ativo da mesa:
 * - Se `currentHostUid` ainda está em `seatUids` e atualizou dentro de `STATION_HOST_STALE_MS`, permanece ele.
 * - Se `currentHostUid` saiu de `seatUids`, promove o primeiro UID sentado (`seatUids[0]`).
 * - Se o documento ficou obsoleto (>25s) e existe `candidateUid` sentado diferente do host travado, permite failover.
 */
export function resolveActiveHostUid(
  seatUids: readonly string[],
  currentHostUid: string,
  updatedAtMs: number,
  nowMs = Date.now(),
  candidateUid?: string,
): string {
  if (seatUids.length === 0) return '';
  const hostStillSeated = seatUids.includes(currentHostUid);
  const isStale = nowMs - updatedAtMs > STATION_HOST_STALE_MS;

  if (hostStillSeated && !isStale) {
    return currentHostUid;
  }
  if (!hostStillSeated) {
    return seatUids[0] ?? '';
  }
  if (candidateUid && candidateUid !== currentHostUid && seatUids.includes(candidateUid)) {
    return candidateUid;
  }
  const alternate = seatUids.find((u) => u !== currentHostUid);
  return alternate ?? seatUids[0] ?? currentHostUid;
}

function docToSummary(stationKey: string, d: Record<string, unknown>): MinigameStationSummary | null {
  if (typeof d.gameId !== 'string') return null;
  const maxSeats: 2 | 4 = d.maxSeats === 2 ? 2 : 4;
  const seats = parseStationSeats(d.seatsJson, maxSeats);
  const rawUids = Array.isArray(d.seatUids)
    ? d.seatUids.filter((u): u is string => typeof u === 'string')
    : seats.map((s) => s.uid);

  // Reconcile seats if seatUids has an entry missing from seatsJson
  let reconciledSeats = seats.filter((s) => rawUids.includes(s.uid));
  for (const uid of rawUids) {
    if (!reconciledSeats.some((s) => s.uid === uid) && reconciledSeats.length < maxSeats) {
      const assigned = assignOrUpdateStationSeats(reconciledSeats, uid, 'Jogador', maxSeats);
      reconciledSeats = assigned.seats;
    }
  }

  return {
    stationKey,
    mapId: typeof d.mapId === 'string' ? d.mapId : 'vila',
    stationId: typeof d.stationId === 'string' ? d.stationId : 'station',
    gameId: d.gameId as MinigameId,
    hostUid: typeof d.hostUid === 'string' ? d.hostUid : rawUids[0] ?? '',
    hostName: typeof d.hostName === 'string' ? d.hostName : 'Anfitrião',
    status:
      d.status === 'playing' || d.status === 'finished' ? d.status : 'waiting',
    maxSeats,
    seatUids: reconciledSeats.map((s) => s.uid),
    seats: reconciledSeats,
    stateSeq: typeof d.stateSeq === 'number' ? d.stateSeq : 0,
    stateJson: typeof d.stateJson === 'string' ? d.stateJson : '',
    updatedAtMs: toMillis(d.updatedAt),
  };
}

/**
 * Assina o estado em tempo real de uma estação física de minigame (`/quime_minigames/{stationKey}`).
 */
export function subscribeMinigameStation(
  stationKey: string,
  onUpdate: (summary: MinigameStationSummary | null) => void,
): () => void {
  if (!stationKey || isFirestoreCircuitOpen()) {
    onUpdate(null);
    return () => undefined;
  }
  try {
    return onSnapshot(
      doc(db, 'quime_minigames', stationKey),
      (snap) => {
        if (!snap.exists()) {
          onUpdate(null);
          return;
        }
        const parsed = docToSummary(stationKey, snap.data() as Record<string, unknown>);
        if (parsed && Date.now() - parsed.updatedAtMs > STATION_ABANDONED_TTL_MS * 3) {
          onUpdate(null);
          return;
        }
        onUpdate(parsed);
      },
      () => onUpdate(null),
    );
  } catch {
    onUpdate(null);
    return () => undefined;
  }
}

/**
 * Senta automaticamente na estação física (criando a mesa se estiver vazia/abandonada,
 * ocupando assento livre se houver vaga, ou entrando como Espectador se já estiver lotada).
 */
export async function enterOrSitAtMinigameStation(opts: {
  user: User | null;
  displayName: string;
  stationKey: string;
  mapId: string;
  stationId: string;
  gameId: MinigameId;
}): Promise<{ joinedSeat: boolean; seatIndex: number } | null> {
  const { user, displayName, stationKey, mapId, stationId, gameId } = opts;
  if (!user || !user.emailVerified || !stationKey || isFirestoreCircuitOpen()) {
    return null;
  }

  const maxSeats = getMaxSeatsForMinigame(gameId);
  const cleanName = (displayName.trim() || 'Jogador').slice(0, 60);
  const stationRef = doc(db, 'quime_minigames', stationKey);

  const res = await guardFirestoreWrite(
    async () => {
      const snap = await getDoc(stationRef);
      const nowMs = Date.now();

      if (!snap.exists()) {
        const initial = assignOrUpdateStationSeats([], user.uid, cleanName, maxSeats, nowMs);
        await setDoc(stationRef, {
          hubId: 'global',
          stationKey,
          mapId: mapId.slice(0, 160),
          stationId: stationId.slice(0, 120),
          gameId,
          hostUid: user.uid,
          hostName: cleanName,
          status: 'waiting',
          maxSeats,
          seatUids: initial.seatUids,
          seatsJson: JSON.stringify(initial.seats),
          stateSeq: 0,
          stateJson: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return { joinedSeat: true, seatIndex: 0 };
      }

      const existing = docToSummary(stationKey, snap.data() as Record<string, unknown>);
      if (!existing || nowMs - existing.updatedAtMs > STATION_ABANDONED_TTL_MS) {
        // Mesa abandonada (>120s sem atividade): reinicia limpa com o novo jogador como Host
        const fresh = assignOrUpdateStationSeats([], user.uid, cleanName, maxSeats, nowMs);
        await updateDoc(stationRef, {
          hostUid: user.uid,
          hostName: cleanName,
          status: 'waiting',
          seatUids: fresh.seatUids,
          seatsJson: JSON.stringify(fresh.seats),
          stateSeq: (existing?.stateSeq ?? 0) + 1,
          stateJson: '',
          updatedAt: serverTimestamp(),
        });
        return { joinedSeat: true, seatIndex: 0 };
      }

      const assigned = assignOrUpdateStationSeats(
        existing.seats,
        user.uid,
        cleanName,
        maxSeats,
        nowMs,
      );
      if (!assigned.joined) {
        return { joinedSeat: false, seatIndex: -1 };
      }

      await updateDoc(stationRef, {
        seatUids: assigned.seatUids,
        seatsJson: JSON.stringify(assigned.seats),
        updatedAt: serverTimestamp(),
      });
      return { joinedSeat: true, seatIndex: assigned.seatIndex };
    },
    () => undefined,
  );

  return res ?? null;
}

/**
 * Promove o jogador sentado atual a Host caso o antigo Host tenha saído ou ficado inativo (>25s).
 */
export async function claimOrphanedStationHost(
  user: User | null,
  displayName: string,
  summary: MinigameStationSummary,
): Promise<boolean> {
  if (!user || !user.emailVerified || isFirestoreCircuitOpen()) return false;
  if (!summary.seatUids.includes(user.uid) || summary.hostUid === user.uid) return false;

  const expectedHost = resolveActiveHostUid(
    summary.seatUids,
    summary.hostUid,
    summary.updatedAtMs,
    Date.now(),
    user.uid,
  );
  if (expectedHost !== user.uid) return false;

  const cleanName = (displayName.trim() || 'Jogador').slice(0, 60);
  const ok = await guardFirestoreWrite(
    async () => {
      await updateDoc(doc(db, 'quime_minigames', summary.stationKey), {
        hostUid: user.uid,
        hostName: cleanName,
        updatedAt: serverTimestamp(),
      });
      return true;
    },
    () => undefined,
  );
  return Boolean(ok);
}

/**
 * Levanta da estação física:
 * - Se era o último jogador sentado, remove o documento da estação e os inputs.
 * - Se era o Host e restam outros jogadores sentados, transfere `hostUid` ao próximo jogador sentado!
 */
export async function leaveMinigameStationSeat(
  user: User | null,
  stationKey: string,
): Promise<void> {
  if (!user || !user.emailVerified || !stationKey || isFirestoreCircuitOpen()) return;

  try {
    await deleteDoc(doc(db, 'quime_minigames', stationKey, 'inputs', user.uid));
  } catch {
    // Ignore if input doc didn't exist yet
  }

  const stationRef = doc(db, 'quime_minigames', stationKey);
  await guardFirestoreWrite(
    async () => {
      const snap = await getDoc(stationRef);
      if (!snap.exists()) return;
      const existing = docToSummary(stationKey, snap.data() as Record<string, unknown>);
      if (!existing || !existing.seatUids.includes(user.uid)) return;

      const remaining = removePlayerFromStationSeats(existing.seats, user.uid);
      if (remaining.seatUids.length === 0) {
        const inputsSnap = await getDocs(collection(db, 'quime_minigames', stationKey, 'inputs'));
        for (const d of inputsSnap.docs) {
          await deleteDoc(d.ref);
        }
        await deleteDoc(stationRef);
        return;
      }

      const nextHostSeat =
        existing.hostUid === user.uid
          ? remaining.seats[0]
          : remaining.seats.find((s) => s.uid === existing.hostUid) ?? remaining.seats[0];

      await updateDoc(stationRef, {
        hostUid: nextHostSeat.uid,
        hostName: nextHostSeat.name,
        seatUids: remaining.seatUids,
        seatsJson: JSON.stringify(remaining.seats),
        updatedAt: serverTimestamp(),
      });
    },
    () => undefined,
  );
}

/**
 * Publica uma ação discreta sem contenção em `/quime_minigames/{stationKey}/inputs/{uid}`.
 */
export async function publishMinigameClientInput(
  user: User | null,
  stationKey: string,
  input: {
    actorName: string;
    actionSeq: number;
    actionKind: string;
    payload: unknown;
  },
): Promise<void> {
  if (!user || !user.emailVerified || !stationKey || isFirestoreCircuitOpen()) return;
  const payloadJson = JSON.stringify(input.payload ?? {});
  if (payloadJson.length > 3950) return;

  await guardFirestoreWrite(
    async () => {
      await setDoc(doc(db, 'quime_minigames', stationKey, 'inputs', user.uid), {
        uid: user.uid,
        actorName: (input.actorName.trim() || 'Jogador').slice(0, 60),
        actionSeq: Math.max(0, Math.round(input.actionSeq)),
        actionKind: input.actionKind.slice(0, 40),
        payloadJson,
        updatedAt: serverTimestamp(),
      });
    },
    () => undefined,
  );
}

/**
 * Assina todos os inputs discretos dos jogadores da estação (processados pelo Host).
 */
export function subscribeMinigameStationInputs(
  stationKey: string,
  onInputs: (inputs: MinigameClientInputRecord[]) => void,
): () => void {
  if (!stationKey || isFirestoreCircuitOpen()) {
    onInputs([]);
    return () => undefined;
  }
  try {
    return onSnapshot(
      collection(db, 'quime_minigames', stationKey, 'inputs'),
      (snap) => {
        const list: MinigameClientInputRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          if (!d || typeof d.uid !== 'string') return;
          list.push({
            uid: d.uid,
            actorName: typeof d.actorName === 'string' ? d.actorName : 'Jogador',
            actionSeq: typeof d.actionSeq === 'number' ? d.actionSeq : 0,
            actionKind: typeof d.actionKind === 'string' ? d.actionKind : '',
            payloadJson: typeof d.payloadJson === 'string' ? d.payloadJson : '{}',
            updatedAtMs: toMillis(d.updatedAt),
          });
        });
        onInputs(list);
      },
      () => onInputs([]),
    );
  } catch {
    onInputs([]);
    return () => undefined;
  }
}

/**
 * Publicador Host-Autoritativo com throttling (~120 ms) e heartbeat p/ manter a estação viva.
 */
export class MinigameHostStatePublisher {
  private lastSentAt = 0;
  private timerId: number | null = null;
  private seq = 0;
  private pending: {
    user: User;
    stationKey: string;
    status: MinigameStationStatus;
    stateJson: string;
  } | null = null;

  syncFloorSeq(floorSeq: number): void {
    if (floorSeq > this.seq) {
      this.seq = floorSeq;
    }
  }

  publish(
    user: User | null,
    stationKey: string,
    status: MinigameStationStatus,
    state: unknown,
    immediate = false,
  ): void {
    if (!user || !user.emailVerified || !stationKey || isFirestoreCircuitOpen()) return;
    const stateJson = typeof state === 'string' ? state : JSON.stringify(state);
    if (stateJson.length > 44_500) return;

    this.pending = { user, stationKey, status, stateJson };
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

  touchHeartbeat(user: User | null, stationKey: string): void {
    if (!user || !user.emailVerified || !stationKey || isFirestoreCircuitOpen()) return;
    void guardFirestoreWrite(
      async () => {
        await updateDoc(doc(db, 'quime_minigames', stationKey), {
          updatedAt: serverTimestamp(),
        });
      },
      () => undefined,
    );
  }

  private flush(): void {
    const item = this.pending;
    if (!item || isFirestoreCircuitOpen()) return;
    this.pending = null;
    this.lastSentAt = Date.now();
    this.seq += 1;
    const nextSeq = this.seq;

    void guardFirestoreWrite(
      async () => {
        await updateDoc(doc(db, 'quime_minigames', item.stationKey), {
          status: item.status,
          stateSeq: nextSeq,
          stateJson: item.stateJson,
          updatedAt: serverTimestamp(),
        });
      },
      () => undefined,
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
