import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { User } from 'firebase/auth';
import { P2pSessionRoom } from '../../../services/p2pSessionService';
import type { MinigameId } from '../types';
import {
  buildMinigameStationKey,
  claimOrphanedStationHost,
  enterOrSitAtMinigameStation,
  getMaxSeatsForMinigame,
  leaveMinigameStationSeat,
  MinigameHostStatePublisher,
  publishMinigameClientInput,
  resolveActiveHostUid,
  subscribeMinigameStation,
  subscribeMinigameStationInputs,
  type MinigameClientInputRecord,
  type MinigameSeatMember,
  type MinigameStationStatus,
  type MinigameStationSummary,
} from './minigameMultiplayerService';

export interface MinigameFastPacket {
  senderUid: string;
  senderName: string;
  seq: number;
  kind: string;
  payload: Record<string, unknown>;
}

export interface MinigameStationContextValue {
  gameId: MinigameId;
  mapId: string;
  stationId: string;
  stationKey: string;
  maxSeats: 2 | 4;
  isOnlineCapable: boolean;
  onlineActive: boolean;
  setOnlineActive: (active: boolean) => void;
  myUid: string;
  myDisplayName: string;
  mySeatIndex: number;
  isHost: boolean;
  isSpectator: boolean;
  p2pConnectedCount: number;
  station: MinigameStationSummary | null;
  seats: MinigameSeatMember[];
  takeFreeSeat: () => Promise<void>;
  publishHostState: (
    status: MinigameStationStatus,
    state: unknown,
    immediate?: boolean,
  ) => void;
  sendClientAction: (actionKind: string, payload: unknown) => void;
  sendFastPacket: (kind: string, payload: Record<string, unknown>) => void;
  onClientAction: (
    listener: (input: MinigameClientInputRecord) => void,
  ) => () => void;
  onFastPacket: (
    listener: (packet: MinigameFastPacket) => void,
  ) => () => void;
}

const DEFAULT_OFFLINE_CONTEXT: MinigameStationContextValue = {
  gameId: 'chess',
  mapId: 'local',
  stationId: 'local',
  stationKey: 'st_local__local__chess',
  maxSeats: 2,
  isOnlineCapable: false,
  onlineActive: false,
  setOnlineActive: () => undefined,
  myUid: 'local-player',
  myDisplayName: 'Viajante',
  mySeatIndex: -1,
  isHost: false,
  isSpectator: false,
  p2pConnectedCount: 0,
  station: null,
  seats: [],
  takeFreeSeat: async () => undefined,
  publishHostState: () => undefined,
  sendClientAction: () => undefined,
  sendFastPacket: () => undefined,
  onClientAction: () => () => undefined,
  onFastPacket: () => () => undefined,
};

const MinigameStationContext = createContext<MinigameStationContextValue>(
  DEFAULT_OFFLINE_CONTEXT,
);

export function useMinigameStationContext(): MinigameStationContextValue {
  return useContext(MinigameStationContext);
}

export interface MinigameStationProviderProps {
  gameId: MinigameId;
  mapId: string;
  stationId: string;
  authUser: User | null;
  playerDisplayName: string;
  children: React.ReactNode;
}

export function MinigameStationProvider({
  gameId,
  mapId,
  stationId,
  authUser,
  playerDisplayName,
  children,
}: MinigameStationProviderProps) {
  const isOnlineCapable = Boolean(authUser && authUser.emailVerified);
  const myUid = authUser?.uid ?? 'local-player';
  const cleanName = (playerDisplayName.trim() || 'Viajante').slice(0, 60);
  const maxSeats = getMaxSeatsForMinigame(gameId);
  const stationKey = useMemo(
    () => buildMinigameStationKey(mapId, stationId, gameId),
    [gameId, mapId, stationId],
  );

  // If another player is already seated at this physical station, we show it live immediately;
  // When user clicks "Mesa Online" (or auto-joins if someone is already waiting at the station), they sit right in!
  const [onlineActive, setOnlineActiveState] = useState<boolean>(false);
  const [station, setStation] = useState<MinigameStationSummary | null>(null);
  const [p2pConnectedCount, setP2pConnectedCount] = useState<number>(0);

  const autoJoinedOnceRef = useRef<string>('');
  const actionSeqRef = useRef<number>(1);
  const fastSeqRef = useRef<number>(1);
  const seenActionSeqByUidRef = useRef<Map<string, number>>(new Map());
  const actionListenersRef = useRef<Set<(input: MinigameClientInputRecord) => void>>(
    new Set(),
  );
  const fastListenersRef = useRef<Set<(packet: MinigameFastPacket) => void>>(
    new Set(),
  );
  const hostPublisherRef = useRef<MinigameHostStatePublisher | null>(null);
  const p2pRoomRef = useRef<P2pSessionRoom | null>(null);
  const onlineActiveRef = useRef<boolean>(false);

  onlineActiveRef.current = onlineActive;

  // Always subscribe passively to the physical station document so players immediately see
  // if someone else in the map is already sitting at this table/arcade!
  useEffect(() => {
    if (!isOnlineCapable) {
      setStation(null);
      return;
    }
    return subscribeMinigameStation(stationKey, (next) => {
      setStation(next);
      if (next) {
        hostPublisherRef.current?.syncFloorSeq(next.stateSeq);
        // Direct physical station entry: if someone else is already sitting at this physical object,
        // automatically activate Mesa Online on first open so they land on the same table immediately!
        if (
          autoJoinedOnceRef.current !== stationKey &&
          next.seatUids.length > 0 &&
          !onlineActiveRef.current
        ) {
          autoJoinedOnceRef.current = stationKey;
          setOnlineActiveState(true);
        }
      }
    });
  }, [isOnlineCapable, stationKey]);

  // Reset per-station auto-join tracker if stationKey changes
  useEffect(() => {
    seenActionSeqByUidRef.current.clear();
  }, [stationKey]);

  // Host publisher lifecycle
  useEffect(() => {
    const pub = new MinigameHostStatePublisher();
    hostPublisherRef.current = pub;
    return () => {
      pub.dispose();
      hostPublisherRef.current = null;
    };
  }, []);

  // Sit at / leave the physical station when onlineActive toggles or modal unmounts
  useEffect(() => {
    if (!onlineActive || !isOnlineCapable || !authUser) {
      return;
    }

    let cancelled = false;
    void enterOrSitAtMinigameStation({
      user: authUser,
      displayName: cleanName,
      stationKey,
      mapId,
      stationId,
      gameId,
    }).then(() => {
      if (cancelled) {
        void leaveMinigameStationSeat(authUser, stationKey);
      }
    });

    const onBeforeUnload = () => {
      void leaveMinigameStationSeat(authUser, stationKey);
    };
    window.addEventListener('pagehide', onBeforeUnload);
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      cancelled = true;
      window.removeEventListener('pagehide', onBeforeUnload);
      window.removeEventListener('beforeunload', onBeforeUnload);
      void leaveMinigameStationSeat(authUser, stationKey);
    };
  }, [authUser, cleanName, gameId, isOnlineCapable, mapId, onlineActive, stationId, stationKey]);

  const seats = station?.seats ?? [];
  const mySeat = seats.find((s) => s.uid === myUid) ?? null;
  const mySeatIndex = onlineActive && mySeat ? mySeat.seatIndex : -1;
  const isHost = Boolean(
    onlineActive &&
      station &&
      station.hostUid === myUid &&
      mySeatIndex >= 0,
  );
  const isSpectator = Boolean(
    onlineActive &&
      station &&
      mySeatIndex < 0 &&
      station.seatUids.length >= maxSeats,
  );

  // Automatic Host Failover check if current host disconnected without clean leave (>25s stale)
  useEffect(() => {
    if (!onlineActive || !isOnlineCapable || !authUser || !station || mySeatIndex < 0) {
      return;
    }
    const checkFailover = () => {
      const targetHost = resolveActiveHostUid(
        station.seatUids,
        station.hostUid,
        station.updatedAtMs,
        Date.now(),
        authUser.uid,
      );
      if (targetHost === authUser.uid && station.hostUid !== authUser.uid) {
        void claimOrphanedStationHost(authUser, cleanName, station);
      }
    };
    checkFailover();
    const id = window.setInterval(checkFailover, 6_000);
    return () => window.clearInterval(id);
  }, [authUser, cleanName, isOnlineCapable, mySeatIndex, onlineActive, station]);

  // Host keepalive heartbeat every 10s so seated tables never look stale during long Chess turns
  useEffect(() => {
    if (!onlineActive || !isHost || !authUser) return;
    const id = window.setInterval(() => {
      hostPublisherRef.current?.touchHeartbeat(authUser, stationKey);
    }, 10_000);
    return () => window.clearInterval(id);
  }, [authUser, isHost, onlineActive, stationKey]);

  // Subscribe to discrete client inputs whenever onlineActive is true (so Host and newly promoted Host receive actions)
  useEffect(() => {
    if (!onlineActive || !isOnlineCapable) return;
    return subscribeMinigameStationInputs(stationKey, (inputs) => {
      for (const inp of inputs) {
        const prevSeq = seenActionSeqByUidRef.current.get(inp.uid) ?? 0;
        if (inp.actionSeq > prevSeq) {
          seenActionSeqByUidRef.current.set(inp.uid, inp.actionSeq);
          actionListenersRef.current.forEach((cb) => cb(inp));
        }
      }
    });
  }, [isOnlineCapable, onlineActive, stationKey]);

  // Parallel WebRTC DataChannel + BroadcastChannel fast lane (`P2pSessionRoom`)
  useEffect(() => {
    if (!onlineActive || !station) {
      setP2pConnectedCount(0);
      return;
    }
    const amRoomHost = station.hostUid === myUid;
    const room = new P2pSessionRoom({
      roomId: stationKey,
      kind: 'coop',
      isHost: amRoomHost,
      displayName: cleanName,
    });
    p2pRoomRef.current = room;

    const unsubPeers = room.onPeersChange((peers) => {
      setP2pConnectedCount(peers.filter((p) => p.connected).length);
    });
    const unsubPackets = room.onPacket((pkt) => {
      if (pkt.type !== 'minigame_fast' || pkt.stationKey !== stationKey) return;
      if (pkt.senderUid === myUid) return;
      fastListenersRef.current.forEach((cb) =>
        cb({
          senderUid: pkt.senderUid,
          senderName: pkt.senderName,
          seq: pkt.seq,
          kind: pkt.kind,
          payload: pkt.payload,
        }),
      );
    });

    void room.start();

    return () => {
      unsubPeers();
      unsubPackets();
      room.close();
      if (p2pRoomRef.current === room) {
        p2pRoomRef.current = null;
      }
      setP2pConnectedCount(0);
    };
  }, [cleanName, myUid, onlineActive, station?.hostUid, stationKey]);

  const setOnlineActive = useCallback(
    (next: boolean) => {
      if (!isOnlineCapable && next) return;
      autoJoinedOnceRef.current = stationKey;
      setOnlineActiveState(next);
    },
    [isOnlineCapable, stationKey],
  );

  const takeFreeSeat = useCallback(async () => {
    if (!isOnlineCapable || !authUser) return;
    await enterOrSitAtMinigameStation({
      user: authUser,
      displayName: cleanName,
      stationKey,
      mapId,
      stationId,
      gameId,
    });
  }, [authUser, cleanName, gameId, isOnlineCapable, mapId, stationId, stationKey]);

  const publishHostState = useCallback(
    (status: MinigameStationStatus, state: unknown, immediate = false) => {
      if (!authUser || !onlineActiveRef.current) return;
      hostPublisherRef.current?.publish(authUser, stationKey, status, state, immediate);
    },
    [authUser, stationKey],
  );

  const sendClientAction = useCallback(
    (actionKind: string, payload: unknown) => {
      if (!onlineActiveRef.current) return;
      actionSeqRef.current += 1;
      const seq = actionSeqRef.current;

      // Fast P2P echo so Host receives discrete actions with near-zero latency even before Firestore roundtrip!
      p2pRoomRef.current?.send({
        type: 'minigame_fast',
        stationKey,
        senderUid: myUid,
        senderName: cleanName,
        seq,
        kind: `__action:${actionKind}`,
        payload: { actionSeq: seq, data: payload },
      });

      if (authUser) {
        void publishMinigameClientInput(authUser, stationKey, {
          actorName: cleanName,
          actionSeq: seq,
          actionKind,
          payload,
        });
      }
    },
    [authUser, cleanName, myUid, stationKey],
  );

  // Bridge fast-echoed discrete actions into `actionListenersRef` deduplicated by `seenActionSeqByUidRef`
  useEffect(() => {
    const fastActionBridge = (pkt: MinigameFastPacket) => {
      if (!pkt.kind.startsWith('__action:')) return;
      const actionKind = pkt.kind.slice('__action:'.length);
      const rawSeq =
        typeof pkt.payload.actionSeq === 'number' ? pkt.payload.actionSeq : pkt.seq;
      const prevSeq = seenActionSeqByUidRef.current.get(pkt.senderUid) ?? 0;
      if (rawSeq <= prevSeq) return;
      seenActionSeqByUidRef.current.set(pkt.senderUid, rawSeq);
      const record: MinigameClientInputRecord = {
        uid: pkt.senderUid,
        actorName: pkt.senderName,
        actionSeq: rawSeq,
        actionKind,
        payloadJson: JSON.stringify(pkt.payload.data ?? {}),
        updatedAtMs: Date.now(),
      };
      actionListenersRef.current.forEach((cb) => cb(record));
    };
    fastListenersRef.current.add(fastActionBridge);
    return () => {
      fastListenersRef.current.delete(fastActionBridge);
    };
  }, []);

  const sendFastPacket = useCallback(
    (kind: string, payload: Record<string, unknown>) => {
      if (!onlineActiveRef.current) return;
      fastSeqRef.current += 1;
      p2pRoomRef.current?.send({
        type: 'minigame_fast',
        stationKey,
        senderUid: myUid,
        senderName: cleanName,
        seq: fastSeqRef.current,
        kind,
        payload,
      });
    },
    [cleanName, myUid, stationKey],
  );

  const onClientAction = useCallback(
    (listener: (input: MinigameClientInputRecord) => void) => {
      actionListenersRef.current.add(listener);
      return () => {
        actionListenersRef.current.delete(listener);
      };
    },
    [],
  );

  const onFastPacket = useCallback(
    (listener: (packet: MinigameFastPacket) => void) => {
      fastListenersRef.current.add(listener);
      return () => {
        fastListenersRef.current.delete(listener);
      };
    },
    [],
  );

  const value = useMemo<MinigameStationContextValue>(
    () => ({
      gameId,
      mapId,
      stationId,
      stationKey,
      maxSeats,
      isOnlineCapable,
      onlineActive,
      setOnlineActive,
      myUid,
      myDisplayName: cleanName,
      mySeatIndex,
      isHost,
      isSpectator,
      p2pConnectedCount,
      station,
      seats,
      takeFreeSeat,
      publishHostState,
      sendClientAction,
      sendFastPacket,
      onClientAction,
      onFastPacket,
    }),
    [
      cleanName,
      gameId,
      isHost,
      isOnlineCapable,
      isSpectator,
      mapId,
      maxSeats,
      mySeatIndex,
      myUid,
      onClientAction,
      onFastPacket,
      onlineActive,
      p2pConnectedCount,
      publishHostState,
      seats,
      sendClientAction,
      sendFastPacket,
      setOnlineActive,
      station,
      stationId,
      stationKey,
      takeFreeSeat,
    ],
  );

  return (
    <MinigameStationContext.Provider value={value}>
      {children}
    </MinigameStationContext.Provider>
  );
}
