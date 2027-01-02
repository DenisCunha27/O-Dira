import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import type { FnafEngineBridgeState } from '../engine';
import type { ActiveDialogueState } from '../types';
import { fnafAudio, stopAllFnafAudio } from './fnafAudio';
import {
  createCoopFnafShift,
  FnafHostStatePublisher,
  joinCoopFnafShift,
  leaveOrCloseCoopFnafShift,
  makeFnafShiftPresenceMapId,
  publishFnafClientInput,
  subscribeFnafShiftById,
  subscribeFnafShiftInputs,
  subscribeOpenFnafShifts,
} from './fnafCoopService';
import {
  FNAF_CAMPAIGN_NIGHTS,
  FNAF_CUSTOM_PRESETS,
  FNAF_MAP_IDS,
  FNAF_UPGRADES,
} from './fnafData';
import {
  applyShiftClientAction,
  calculateShiftVictoryTokens,
  createInitialShiftState,
  stepFnafShiftState,
  type FnafShiftAudioEvent,
} from './fnafShiftEngine';
import { loadFnafProgress, saveFnafProgress } from './fnafStorage';
import type {
  FnafAnimatronicId,
  FnafClientActionKind,
  FnafCoopInputRecord,
  FnafCoopLobbySummary,
  FnafPlayerLocalGear,
  FnafRoomId,
  FnafSavedProgress,
  FnafShiftConfig,
  FnafShiftState,
  FnafUpgradeId,
} from './fnafTypes';

export interface UseFnafShiftControllerOptions {
  storageKey: string;
  activeMapId: string;
  authUser: User | null;
  playerDisplayName: string;
  onOpenDialogue: (dialogue: ActiveDialogueState) => void;
  onBroadcastSpeechBubble: (text: string) => void;
}

export function useFnafShiftController({
  storageKey,
  activeMapId,
  authUser,
  playerDisplayName,
  onOpenDialogue,
  onBroadcastSpeechBubble,
}: UseFnafShiftControllerOptions) {
  const isOnForestMap = activeMapId === FNAF_MAP_IDS.forest;
  const isOnPizzeriaMap = activeMapId === FNAF_MAP_IDS.pizzeria;
  const isOnlineReady = Boolean(authUser && authUser.emailVerified);

  const [progress, setProgress] = useState<FnafSavedProgress>(() =>
    loadFnafProgress(storageKey)
  );
  const [punchClockOpen, setPunchClockOpen] = useState(false);
  const [upgradesModalOpen, setUpgradesModalOpen] = useState(false);
  const [punchTab, setPunchTab] = useState<'campaign' | 'custom' | 'coop'>('campaign');
  const [selectedNight, setSelectedNight] = useState<1 | 2 | 3 | 4 | 5 | 6>(() =>
    loadFnafProgress(storageKey).unlockedNight
  );
  const [customAiLevels, setCustomAiLevels] = useState<Record<FnafAnimatronicId, number>>(
    () => ({ ...FNAF_CUSTOM_PRESETS[0].aiLevels })
  );

  const [soloShift, setSoloShift] = useState<FnafShiftState | null>(null);
  const [lastSoloConfig, setLastSoloConfig] = useState<FnafShiftConfig | null>(null);
  const [openLobbies, setOpenLobbies] = useState<FnafCoopLobbySummary[]>([]);
  const [activeCoopShiftId, setActiveCoopShiftId] = useState<string | null>(null);
  const [activeLobby, setActiveLobby] = useState<FnafCoopLobbySummary | null>(null);
  const [coopInputs, setCoopInputs] = useState<FnafCoopInputRecord[]>([]);
  const [hostShiftState, setHostShiftState] = useState<FnafShiftState | null>(null);
  const [lastVictoryTokens, setLastVictoryTokens] = useState(0);

  const [gear, setGear] = useState<FnafPlayerLocalGear>({
    cctvOpen: false,
    terminalOpen: false,
    maskOn: false,
    selectedCam: 'show_stage',
  });

  const hostPublisherRef = useRef<FnafHostStatePublisher | null>(null);
  const actionSeqRef = useRef(0);
  const processedClientSeqRef = useRef<Record<string, number>>({});
  const rewardedShiftIdRef = useRef<string>('');
  const prevClientSnapRef = useRef<{
    status: string;
    leftDoor: boolean;
    rightDoor: boolean;
    vent: boolean;
    pingSeq: number;
  } | null>(null);
  const melodyStepRef = useRef(0);

  const isCoopHost = Boolean(
    activeLobby && authUser && activeLobby.hostUid === authUser.uid
  );

  const activeShift: FnafShiftState | null = useMemo(() => {
    if (soloShift) return soloShift;
    if (activeLobby) {
      if (isCoopHost && hostShiftState) return hostShiftState;
      return activeLobby.state;
    }
    return null;
  }, [activeLobby, hostShiftState, isCoopHost, soloShift]);

  const playEvents = useCallback((events: ReadonlyArray<FnafShiftAudioEvent>) => {
    for (const ev of events) {
      switch (ev.kind) {
        case 'door_slam':
          fnafAudio.playDoorSlam(ev.closed);
          break;
        case 'light_buzz':
          fnafAudio.playLightBuzz(ev.danger);
          break;
        case 'footsteps':
          fnafAudio.playFootsteps(ev.pan);
          break;
        case 'vent_thud':
          fnafAudio.playVentThud(ev.pan);
          break;
        case 'camera_glitch':
          fnafAudio.playCameraBlip(true);
          break;
        case 'kitchen_pans':
          fnafAudio.playKitchenPans();
          break;
        case 'foxy_sprint_bang':
          fnafAudio.playFoxyRunAndBang(ev.blocked);
          break;
        case 'audio_lure':
          fnafAudio.playAudioLure();
          break;
        case 'terminal':
          fnafAudio.playTerminalSfx(ev.sub);
          break;
        case 'golden_hallucination':
          fnafAudio.playGoldenHallucination();
          break;
        case 'blackout_start':
          fnafAudio.playDoorSlam(false);
          break;
        case 'six_am':
          fnafAudio.playSixAmBells();
          break;
        case 'jumpscare':
          fnafAudio.playJumpscare(ev.by);
          break;
      }
    }
  }, []);

  // Persiste progresso e configura volume/mudo/modo suave no sintetizador Web Audio
  useEffect(() => {
    saveFnafProgress(storageKey, progress);
    fnafAudio.configure({
      muted: progress.muted,
      volume: progress.volume,
      gentleMode: progress.gentleMode,
    });
  }, [progress, storageKey]);

  // Ciclo de vida do publicador Host Co-op + limpeza total de áudio ao desmontar
  useEffect(() => {
    hostPublisherRef.current = new FnafHostStatePublisher();
    return () => {
      hostPublisherRef.current?.dispose();
      hostPublisherRef.current = null;
      stopAllFnafAudio();
    };
  }, []);

  // Limpa turno local e áudio imediatamente ao sair dos mapas FNaF
  useEffect(() => {
    if (!isOnForestMap && !isOnPizzeriaMap) {
      stopAllFnafAudio();
      setPunchClockOpen(false);
      setUpgradesModalOpen(false);
      if (soloShift) {
        setSoloShift(null);
      }
      setGear({
        cctvOpen: false,
        terminalOpen: false,
        maskOn: false,
        selectedCam: 'show_stage',
      });
      return;
    }

    if (isOnForestMap) {
      fnafAudio.setFanActive(false);
      fnafAudio.setAmbienceMode('forest');
      if (soloShift) setSoloShift(null);
      return;
    }

    if (!activeShift) {
      fnafAudio.setFanActive(false);
      fnafAudio.setAmbienceMode('exploration');
    } else if (activeShift.status === 'running') {
      fnafAudio.setAmbienceMode('shift');
      fnafAudio.setFanActive(activeShift.fanOn, progress.upgrades.silent_fan);
    } else if (activeShift.status === 'blackout') {
      fnafAudio.setFanActive(false);
      fnafAudio.setAmbienceMode('blackout');
    } else {
      fnafAudio.setFanActive(false);
      fnafAudio.setAmbienceMode('off');
    }
  }, [
    activeShift?.fanOn,
    activeShift?.status,
    isOnForestMap,
    isOnPizzeriaMap,
    progress.upgrades.silent_fan,
    soloShift,
    activeShift,
  ]);

  // Melodias periódicas: Music Box na CAM 11 & Toreador March no Blecaute
  useEffect(() => {
    if (!isOnPizzeriaMap || !activeShift) return;
    const isToreador =
      activeShift.status === 'blackout' && activeShift.blackoutPhase === 'freddy_song';
    const isPrizeMusic =
      activeShift.status === 'running' &&
      gear.cctvOpen &&
      gear.selectedCam === 'prize_corner' &&
      activeShift.musicBoxCharge > 0;

    if (!isToreador && !isPrizeMusic) return;

    const intervalMs = isToreador ? 320 : 560;
    const timer = window.setInterval(() => {
      melodyStepRef.current += 1;
      if (isToreador) {
        fnafAudio.playToreadorStep(melodyStepRef.current);
      } else {
        fnafAudio.playMusicBoxStep(melodyStepRef.current);
        if (activeShift.isWindingMusicBox) {
          fnafAudio.playWindClick();
        }
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [
    activeShift,
    gear.cctvOpen,
    gear.selectedCam,
    isOnPizzeriaMap,
  ]);

  // Lista salas Co-op abertas quando estiver na pizzaria
  useEffect(() => {
    if (!isOnPizzeriaMap || !isOnlineReady) {
      setOpenLobbies([]);
      return;
    }
    return subscribeOpenFnafShifts(setOpenLobbies);
  }, [isOnPizzeriaMap, isOnlineReady]);

  // Assina a sala Co-op atual + inputs dos colegas
  useEffect(() => {
    if (!activeCoopShiftId || !isOnlineReady) {
      setActiveLobby(null);
      setCoopInputs([]);
      return;
    }
    const unsubShift = subscribeFnafShiftById(activeCoopShiftId, (summary) => {
      setActiveLobby(summary);
      if (!summary || summary.status === 'closed') {
        setActiveCoopShiftId(null);
        setHostShiftState(null);
      }
    });
    const unsubInputs = subscribeFnafShiftInputs(activeCoopShiftId, setCoopInputs);
    return () => {
      unsubShift();
      unsubInputs();
    };
  }, [activeCoopShiftId, isOnlineReady]);

  // Publica estado contínuo de máscara / câmera vigiada do cliente no Co-op
  useEffect(() => {
    if (!activeCoopShiftId || !authUser || !isOnlineReady) return;
    void publishFnafClientInput(authUser, activeCoopShiftId, {
      actorName: playerDisplayName,
      maskOn: gear.maskOn,
      lookingCam: gear.cctvOpen ? gear.selectedCam : '',
      actionSeq: actionSeqRef.current,
      actionKind: '',
      actionTarget: '',
    });
  }, [
    activeCoopShiftId,
    authUser,
    gear.cctvOpen,
    gear.maskOn,
    gear.selectedCam,
    isOnlineReady,
    playerDisplayName,
  ]);

  // Host processa ações discretas enviadas pelos outros guardas da equipe Co-op
  useEffect(() => {
    if (!isCoopHost || !hostShiftState || !authUser || !activeCoopShiftId) return;
    let updated = hostShiftState;
    let changed = false;
    const allEvents: FnafShiftAudioEvent[] = [];

    for (const inp of coopInputs) {
      if (inp.uid === authUser.uid) continue;
      const prevSeq = processedClientSeqRef.current[inp.uid] ?? 0;
      if (inp.actionSeq > prevSeq && inp.actionKind) {
        processedClientSeqRef.current[inp.uid] = inp.actionSeq;
        const res = applyShiftClientAction(
          updated,
          inp.actionKind,
          inp.actionTarget,
          inp.actorName
        );
        updated = res.state;
        allEvents.push(...res.events);
        changed = true;
      }
    }

    if (changed) {
      setHostShiftState(updated);
      playEvents(allEvents);
      hostPublisherRef.current?.publish(authUser, activeCoopShiftId, updated, true);
    }
  }, [activeCoopShiftId, authUser, coopInputs, hostShiftState, isCoopHost, playEvents]);

  // Clientes não-Host tocam efeitos sonoros em transições do estado sincronizado pelo Host
  useEffect(() => {
    if (isCoopHost || !activeLobby?.state) {
      prevClientSnapRef.current = null;
      return;
    }
    const st = activeLobby.state;
    const prev = prevClientSnapRef.current;
    if (prev) {
      if (prev.leftDoor !== st.leftDoorClosed) fnafAudio.playDoorSlam(st.leftDoorClosed);
      if (prev.rightDoor !== st.rightDoorClosed) fnafAudio.playDoorSlam(st.rightDoorClosed);
      if (prev.vent !== st.ventSealed) fnafAudio.playDoorSlam(st.ventSealed);
      if (prev.pingSeq !== (st.lastRadioPing?.seq ?? 0) && st.lastRadioPing) {
        fnafAudio.playTerminalSfx('radio');
      }
      if (prev.status !== st.status) {
        if (st.status === 'victory') fnafAudio.playSixAmBells();
        else if (st.status === 'jumpscare' && st.jumpscareBy) {
          fnafAudio.playJumpscare(st.jumpscareBy);
        }
      }
    }
    prevClientSnapRef.current = {
      status: st.status,
      leftDoor: st.leftDoorClosed,
      rightDoor: st.rightDoorClosed,
      vent: st.ventSealed,
      pingSeq: st.lastRadioPing?.seq ?? 0,
    };
  }, [activeLobby?.state, isCoopHost]);

  // Loop de Simulação em Tempo Real (Solo ou Host Co-op)
  const gearRef = useRef(gear);
  const coopInputsRef = useRef(coopInputs);
  const upgradesRef = useRef(progress.upgrades);
  gearRef.current = gear;
  coopInputsRef.current = coopInputs;
  upgradesRef.current = progress.upgrades;

  useEffect(() => {
    const runningSolo = Boolean(
      isOnPizzeriaMap &&
        soloShift &&
        (soloShift.status === 'running' ||
          soloShift.status === 'blackout' ||
          soloShift.status === 'jumpscare')
    );
    const runningCoopHost = Boolean(
      isOnPizzeriaMap &&
        isCoopHost &&
        hostShiftState &&
        (hostShiftState.status === 'running' ||
          hostShiftState.status === 'blackout' ||
          hostShiftState.status === 'jumpscare')
    );

    if (!runningSolo && !runningCoopHost) return;

    let lastTick = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.15, Math.max(0.01, (now - lastTick) / 1000));
      lastTick = now;

      const g = gearRef.current;
      const watched: FnafRoomId[] = [];
      if (g.cctvOpen) watched.push(g.selectedCam);
      let anyMaskedOrMonitor = g.maskOn || g.cctvOpen;

      if (runningCoopHost) {
        for (const inp of coopInputsRef.current) {
          if (inp.lookingCam) watched.push(inp.lookingCam);
          if (inp.maskOn || inp.lookingCam) anyMaskedOrMonitor = true;
        }
      }

      if (runningSolo) {
        setSoloShift((prev) => {
          if (!prev) return null;
          const res = stepFnafShiftState(prev, {
            dt,
            watchedCameras: watched,
            anyGuardMaskedOrMonitorFlipped: anyMaskedOrMonitor,
            upgrades: upgradesRef.current,
          });
          if (res.events.length > 0) playEvents(res.events);
          return res.state;
        });
      } else if (runningCoopHost && activeCoopShiftId && authUser) {
        setHostShiftState((prev) => {
          if (!prev) return null;
          const res = stepFnafShiftState(prev, {
            dt,
            watchedCameras: watched,
            anyGuardMaskedOrMonitorFlipped: anyMaskedOrMonitor,
            upgrades: upgradesRef.current,
          });
          if (res.events.length > 0) playEvents(res.events);
          const immediate = res.state.status !== prev.status;
          hostPublisherRef.current?.publish(authUser, activeCoopShiftId, res.state, immediate);
          return res.state;
        });
      }
    }, 60);

    return () => window.clearInterval(timer);
  }, [
    activeCoopShiftId,
    authUser,
    hostShiftState?.status,
    isCoopHost,
    isOnPizzeriaMap,
    playEvents,
    soloShift?.status,
    hostShiftState,
    soloShift,
  ]);

  // Fecha CCTV/Terminal automaticamente se acabar a bateria ou terminar o turno
  useEffect(() => {
    if (!activeShift || activeShift.status !== 'running') {
      setGear((prev) =>
        prev.cctvOpen || prev.terminalOpen || prev.maskOn
          ? { ...prev, cctvOpen: false, terminalOpen: false, maskOn: false }
          : prev
      );
    }
  }, [activeShift]);

  // Premiação de Fichas de Turno & Desbloqueio de Noites às 06:00 AM (Solo & Co-op Coletivo!)
  useEffect(() => {
    if (!activeShift || activeShift.status !== 'victory') return;
    if (rewardedShiftIdRef.current === activeShift.shiftId) return;
    rewardedShiftIdRef.current = activeShift.shiftId;

    const earned = calculateShiftVictoryTokens(activeShift);
    setLastVictoryTokens(earned);

    setProgress((prev) => {
      let nextUnlocked = prev.unlockedNight;
      let completed6 = prev.completedNight6;
      if (!activeShift.isCustomNight) {
        if (activeShift.nightNumber >= prev.unlockedNight && prev.unlockedNight < 6) {
          nextUnlocked = (prev.unlockedNight + 1) as 1 | 2 | 3 | 4 | 5 | 6;
        }
        if (activeShift.nightNumber === 6) completed6 = true;
      }
      return {
        ...prev,
        unlockedNight: nextUnlocked,
        completedNight6: completed6,
        tokens: prev.tokens + earned,
      };
    });
  }, [activeShift]);

  const handleShiftAction = useCallback(
    (kind: FnafClientActionKind, target = '') => {
      if (kind === 'send_radio_ping') {
        // Também dispara bolha de fala por proximidade sobre a cabeça do guarda!
        const labelMap: Record<string, string> = {
          bonnie_left: '📻 BONNIE ESQ!',
          chica_right: '📻 CHICA DIR!',
          foxy_running: '📻 FOXY CORRENDO!',
          music_box: '📻 MUSIC BOX!',
          vent_alert: '📻 DUTO!',
          low_power: '📻 ENERGIA!',
        };
        if (labelMap[target]) {
          onBroadcastSpeechBubble(labelMap[target]);
        }
      }

      if (soloShift) {
        const res = applyShiftClientAction(soloShift, kind, target, playerDisplayName);
        setSoloShift(res.state);
        playEvents(res.events);
        return;
      }

      if (activeCoopShiftId && authUser) {
        if (isCoopHost && hostShiftState) {
          const res = applyShiftClientAction(hostShiftState, kind, target, playerDisplayName);
          setHostShiftState(res.state);
          playEvents(res.events);
          hostPublisherRef.current?.publish(authUser, activeCoopShiftId, res.state, true);
        } else {
          actionSeqRef.current += 1;
          void publishFnafClientInput(authUser, activeCoopShiftId, {
            actorName: playerDisplayName,
            maskOn: gear.maskOn,
            lookingCam: gear.cctvOpen ? gear.selectedCam : '',
            actionSeq: actionSeqRef.current,
            actionKind: kind,
            actionTarget: target,
          });
        }
      }
    },
    [
      activeCoopShiftId,
      authUser,
      gear.cctvOpen,
      gear.maskOn,
      gear.selectedCam,
      hostShiftState,
      isCoopHost,
      onBroadcastSpeechBubble,
      playEvents,
      playerDisplayName,
      soloShift,
    ]
  );

  const handleToggleLocalCctv = useCallback(() => {
    if (!activeShift || activeShift.status !== 'running') return;
    fnafAudio.playCameraBlip(true);
    setGear((prev) => {
      const nextOpen = !prev.cctvOpen;
      if (nextOpen && activeShift.goldenFreddyActive) {
        handleShiftAction('dissipate_golden_freddy');
      }
      if (!nextOpen && activeShift.isWindingMusicBox) {
        handleShiftAction('set_winding_music_box', '0');
      }
      return {
        ...prev,
        cctvOpen: nextOpen,
        terminalOpen: false,
        maskOn: nextOpen ? false : prev.maskOn,
      };
    });
  }, [activeShift, handleShiftAction]);

  const handleToggleLocalTerminal = useCallback(() => {
    if (!activeShift || activeShift.status !== 'running') return;
    fnafAudio.playTerminalSfx('key');
    setGear((prev) => ({
      ...prev,
      terminalOpen: !prev.terminalOpen,
      cctvOpen: false,
      maskOn: false,
    }));
  }, [activeShift]);

  const handleToggleLocalMask = useCallback(() => {
    if (!activeShift || activeShift.status !== 'running') return;
    fnafAudio.playCameraBlip(false);
    setGear((prev) => {
      const nextMask = !prev.maskOn;
      if (nextMask && activeShift.goldenFreddyActive) {
        handleShiftAction('dissipate_golden_freddy');
      }
      return {
        ...prev,
        maskOn: nextMask,
        cctvOpen: false,
        terminalOpen: false,
      };
    });
  }, [activeShift, handleShiftAction]);

  const handleSelectLocalCamera = useCallback(
    (roomId: FnafRoomId) => {
      fnafAudio.playCameraBlip(true);
      setGear((prev) => ({ ...prev, selectedCam: roomId }));
      if (activeShift?.isWindingMusicBox && roomId !== 'prize_corner') {
        handleShiftAction('set_winding_music_box', '0');
      }
    },
    [activeShift?.isWindingMusicBox, handleShiftAction]
  );

  const handleStartSoloShift = useCallback(
    (kind: 'campaign' | 'custom') => {
      const campaignSpec =
        FNAF_CAMPAIGN_NIGHTS.find((n) => n.night === selectedNight) ?? FNAF_CAMPAIGN_NIGHTS[0];
      const cfg: FnafShiftConfig = {
        mode: 'solo',
        shiftKind: kind,
        nightNumber: selectedNight,
        aiLevels: kind === 'campaign' ? { ...campaignSpec.aiLevels } : { ...customAiLevels },
        guardCount: 1,
        upgrades: { ...progress.upgrades },
      };
      setLastSoloConfig(cfg);
      setSoloShift(createInitialShiftState(cfg));
      setPunchClockOpen(false);
      setUpgradesModalOpen(false);
      setGear({
        cctvOpen: false,
        terminalOpen: false,
        maskOn: false,
        selectedCam: 'show_stage',
      });
      fnafAudio.playDoorSlam(true);
    },
    [customAiLevels, progress.upgrades, selectedNight]
  );

  const handleCreateCoopLobby = useCallback(
    async (kind: 'campaign' | 'custom') => {
      if (!authUser || !isOnlineReady) return;
      const created = await createCoopFnafShift(
        authUser,
        playerDisplayName,
        selectedNight,
        kind === 'custom'
      );
      if (created) {
        setSoloShift(null);
        processedClientSeqRef.current = {};
        setActiveCoopShiftId(created.shiftId);
        setActiveLobby(created);
        setPunchTab('coop');
        fnafAudio.playTerminalSfx('done');
      }
    },
    [authUser, isOnlineReady, playerDisplayName, selectedNight]
  );

  const handleJoinCoopLobby = useCallback(
    async (lobby: FnafCoopLobbySummary) => {
      if (!authUser || !isOnlineReady) return;
      const ok = await joinCoopFnafShift(authUser, playerDisplayName, lobby);
      if (ok) {
        setSoloShift(null);
        setActiveCoopShiftId(lobby.shiftId);
        setPunchTab('coop');
        fnafAudio.playTerminalSfx('done');
      }
    },
    [authUser, isOnlineReady, playerDisplayName]
  );

  const handleLeaveCoopLobby = useCallback(async () => {
    if (activeLobby && authUser) {
      await leaveOrCloseCoopFnafShift(authUser, activeLobby);
    }
    setActiveCoopShiftId(null);
    setActiveLobby(null);
    setHostShiftState(null);
  }, [activeLobby, authUser]);

  const handleHostLaunchCoopShift = useCallback(() => {
    if (!activeLobby || !authUser || activeLobby.hostUid !== authUser.uid) return;
    const nNum = Math.max(1, Math.min(6, activeLobby.nightNumber)) as 1 | 2 | 3 | 4 | 5 | 6;
    const campaignSpec =
      FNAF_CAMPAIGN_NIGHTS.find((n) => n.night === nNum) ?? FNAF_CAMPAIGN_NIGHTS[0];
    const initial = createInitialShiftState({
      mode: 'coop',
      shiftKind: activeLobby.isCustomNight ? 'custom' : 'campaign',
      nightNumber: nNum,
      aiLevels: activeLobby.isCustomNight
        ? { ...customAiLevels }
        : { ...campaignSpec.aiLevels },
      guardCount: Math.max(1, activeLobby.memberUids.length),
      upgrades: { ...progress.upgrades },
      shiftId: activeLobby.shiftId,
      hostUid: authUser.uid,
    });
    processedClientSeqRef.current = {};
    setHostShiftState(initial);
    setPunchClockOpen(false);
    setUpgradesModalOpen(false);
    hostPublisherRef.current?.publish(authUser, activeLobby.shiftId, initial, true);
    fnafAudio.playDoorSlam(true);
  }, [activeLobby, authUser, customAiLevels, progress.upgrades]);

  const handleAbortOrFinishShift = useCallback(() => {
    if (soloShift) {
      setSoloShift(null);
    }
    if (activeLobby && authUser) {
      void leaveOrCloseCoopFnafShift(authUser, activeLobby);
    }
    setActiveCoopShiftId(null);
    setActiveLobby(null);
    setHostShiftState(null);
    setGear({
      cctvOpen: false,
      terminalOpen: false,
      maskOn: false,
      selectedCam: 'show_stage',
    });
  }, [activeLobby, authUser, soloShift]);

  const handleReplayShift = useCallback(() => {
    if (!lastSoloConfig) return;
    const freshCfg: FnafShiftConfig = {
      ...lastSoloConfig,
      shiftId: `solo_${Date.now().toString(36)}`,
      upgrades: { ...progress.upgrades },
    };
    setSoloShift(createInitialShiftState(freshCfg));
    setGear({
      cctvOpen: false,
      terminalOpen: false,
      maskOn: false,
      selectedCam: 'show_stage',
    });
    fnafAudio.playDoorSlam(true);
  }, [lastSoloConfig, progress.upgrades]);

  const handleBuyUpgrade = useCallback((id: FnafUpgradeId) => {
    setProgress((prev) => {
      const spec = FNAF_UPGRADES[id];
      const curLv = prev.upgrades[id] ?? 0;
      if (curLv >= spec.maxLevel) return prev;
      const cost = spec.costs[curLv];
      if (prev.tokens < cost) return prev;
      fnafAudio.playTerminalSfx('done');
      return {
        ...prev,
        tokens: prev.tokens - cost,
        upgrades: {
          ...prev.upgrades,
          [id]: curLv + 1,
        },
      };
    });
  }, []);

  /**
   * Trata a interação física (E / Espaço / Click-to-Walk) com qualquer estação do Escritório de Segurança no mapa!
   */
  const handleFnafMapInteract = useCallback(
    (targetId: string) => {
      const running = Boolean(activeShift && activeShift.status === 'running');

      if (targetId === 'fnaf-poster-honk') {
        fnafAudio.playPosterHonk();
        return;
      }

      if (targetId === 'fnaf-panel-left-light') {
        if (running) {
          handleShiftAction('toggle_left_light');
        }
        return;
      }

      if (targetId === 'fnaf-panel-right-light') {
        if (running) {
          handleShiftAction('toggle_right_light');
        }
        return;
      }

      if (targetId === 'fnaf-desk-fan') {
        if (running) {
          handleShiftAction('toggle_fan');
        } else {
          fnafAudio.playTerminalSfx('key');
        }
        return;
      }

      if (targetId === 'fnaf-punch-clock') {
        if (!running) {
          setUpgradesModalOpen(false);
          setPunchClockOpen(true);
          fnafAudio.playTerminalSfx('key');
        } else {
          handleToggleLocalCctv();
        }
        return;
      }

      if (targetId === 'fnaf-terminal') {
        if (!running) {
          setPunchClockOpen(false);
          setUpgradesModalOpen(true);
          fnafAudio.playTerminalSfx('key');
        } else {
          handleToggleLocalTerminal();
        }
        return;
      }

      if (targetId === 'fnaf-cctv-monitor') {
        if (running) {
          handleToggleLocalCctv();
        } else {
          onOpenDialogue({
            speaker: 'Monitor CCTV',
            lines: [
              {
                text: 'Bancada com 13 câmeras ao vivo conectadas às salas reais da pizzaria. Interaja com o Relógio de Ponto logo abaixo para iniciar o Turno Noturno (Solo ou Co-op)!',
              },
            ],
            index: 0,
          });
        }
        return;
      }

      if (targetId === 'fnaf-mask') {
        if (running) {
          handleToggleLocalMask();
        } else {
          onOpenDialogue({
            speaker: 'Máscara do Freddy',
            lines: [
              {
                text: 'Cabeça reserva oca do Freddy Fazbear. Durante o turno noturno (atalho [M]), vista-a imediatamente se Golden Freddy aparecer sentado no escritório!',
              },
            ],
            index: 0,
          });
        }
        return;
      }

      if (targetId === 'fnaf-panel-left') {
        if (running) {
          handleShiftAction('toggle_left_door');
        } else {
          onOpenDialogue({
            speaker: 'Painel Esquerdo',
            lines: [
              {
                text: 'Controles hidráulicos da Porta de Aço Esquerda [Q] e Luz do Corredor [Z] para barrar Bonnie e a corrida do Foxy.',
              },
            ],
            index: 0,
          });
        }
        return;
      }

      if (targetId === 'fnaf-panel-right') {
        if (running) {
          handleShiftAction('toggle_right_door');
        } else {
          onOpenDialogue({
            speaker: 'Painel Direito',
            lines: [
              {
                text: 'Controles hidráulicos da Porta de Aço Direita [R] e Luz do Corredor [X] para barrar Chica e Freddy Fazbear.',
              },
            ],
            index: 0,
          });
        }
        return;
      }

      if (targetId === 'fnaf-vent-hatch') {
        if (running) {
          handleShiftAction('toggle_vent_seal');
        } else {
          onOpenDialogue({
            speaker: 'Trava do Duto Central',
            lines: [
              {
                text: 'Comporta térmica de ventilação [V]. Sele-a quando Springtrap rastejar pelos dutos atraído por calor ou ruído do terminal!',
              },
            ],
            index: 0,
          });
        }
      }
    },
    [
      activeShift,
      handleShiftAction,
      handleToggleLocalCctv,
      handleToggleLocalMask,
      handleToggleLocalTerminal,
      onOpenDialogue,
    ]
  );

  // Isolamento de instância de presença (`fnaf_shift:<shiftId>` no Co-op, isolado no Solo)
  const presenceChannelMapId = useMemo(() => {
    if (isOnPizzeriaMap && activeCoopShiftId) {
      return makeFnafShiftPresenceMapId(activeCoopShiftId);
    }
    if (isOnPizzeriaMap && soloShift) {
      return `fnaf_solo_${authUser?.uid ?? 'local'}`;
    }
    return activeMapId;
  }, [activeCoopShiftId, activeMapId, authUser?.uid, isOnPizzeriaMap, soloShift]);

  const maskedRemoteUids = useMemo(
    () => coopInputs.filter((i) => i.maskOn).map((i) => i.uid),
    [coopInputs]
  );

  const engineBridge = useMemo<FnafEngineBridgeState>(
    () => ({
      shift: activeShift,
      gear,
      gentleMode: progress.gentleMode,
      maskedRemoteUids,
    }),
    [activeShift, gear, maskedRemoteUids, progress.gentleMode]
  );

  return {
    isOnForestMap,
    isOnPizzeriaMap,
    progress,
    activeShift,
    gear,
    punchClockOpen,
    upgradesModalOpen,
    punchTab,
    selectedNight,
    customAiLevels,
    openLobbies,
    activeLobby,
    lastVictoryTokens,
    presenceChannelMapId,
    isSoloIsolated: Boolean(isOnPizzeriaMap && soloShift),
    engineBridge,
    setPunchTab: (tab: 'campaign' | 'custom' | 'coop') => {
      setPunchTab(tab);
      setPunchClockOpen(true);
    },
    setSelectedNight,
    setCustomAiLevel: (id: FnafAnimatronicId, lv: number) =>
      setCustomAiLevels((prev) => ({ ...prev, [id]: lv })),
    applyPreset: (levels: Record<FnafAnimatronicId, number>) =>
      setCustomAiLevels({ ...levels }),
    closePunchClock: () => setPunchClockOpen(false),
    closeUpgradesModal: () => setUpgradesModalOpen(false),
    buyUpgrade: handleBuyUpgrade,
    toggleMute: () =>
      setProgress((prev) => ({ ...prev, muted: !prev.muted })),
    toggleGentleMode: () =>
      setProgress((prev) => ({ ...prev, gentleMode: !prev.gentleMode })),
    startSoloShift: handleStartSoloShift,
    createCoopLobby: (kind: 'campaign' | 'custom') => void handleCreateCoopLobby(kind),
    joinCoopLobby: (lobby: FnafCoopLobbySummary) => void handleJoinCoopLobby(lobby),
    leaveCoopLobby: () => void handleLeaveCoopLobby(),
    hostLaunchCoopShift: handleHostLaunchCoopShift,
    abortOrFinishShift: handleAbortOrFinishShift,
    replayShift: handleReplayShift,
    shiftAction: handleShiftAction,
    toggleLocalCctv: handleToggleLocalCctv,
    toggleLocalTerminal: handleToggleLocalTerminal,
    toggleLocalMask: handleToggleLocalMask,
    selectLocalCamera: handleSelectLocalCamera,
    handleFnafMapInteract,
  };
}
