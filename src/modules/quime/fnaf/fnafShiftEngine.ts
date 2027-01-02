import {
  FNAF_ANIMATRONIC_ORDER,
  FNAF_ANIMATRONICS,
  FNAF_CAMPAIGN_NIGHTS,
  FNAF_RADIO_PINGS,
  FNAF_ROOMS,
  FNAF_TASKS,
} from './fnafData';
import type {
  FnafAnimatronicId,
  FnafAnimatronicRuntime,
  FnafClientActionKind,
  FnafRadioPingId,
  FnafRoomId,
  FnafShiftConfig,
  FnafShiftState,
  FnafSystemId,
  FnafTaskId,
  FnafUpgradeId,
} from './fnafTypes';

export type FnafShiftAudioEvent =
  | { kind: 'door_slam'; closed: boolean }
  | { kind: 'light_buzz'; danger: boolean }
  | { kind: 'footsteps'; pan: -1 | 0 | 1 }
  | { kind: 'vent_thud'; pan: -1 | 0 | 1 }
  | { kind: 'camera_glitch' }
  | { kind: 'kitchen_pans' }
  | { kind: 'foxy_sprint_bang'; blocked: boolean }
  | { kind: 'audio_lure' }
  | { kind: 'terminal'; sub: 'key' | 'done' | 'reboot' | 'fault' | 'radio' }
  | { kind: 'golden_hallucination' }
  | { kind: 'blackout_start' }
  | { kind: 'six_am' }
  | { kind: 'jumpscare'; by: FnafAnimatronicId };

export interface FnafTickContext {
  dt: number;
  /** Câmeras sendo vigiadas ao vivo neste instante (pelo jogador Solo ou por todos os guardas Co-op) */
  watchedCameras: ReadonlyArray<FnafRoomId>;
  /** Se pelo menos um guarda está vestindo a máscara ou acabou de subir o monitor */
  anyGuardMaskedOrMonitorFlipped: boolean;
  /** Níveis de upgrade do host/jogador */
  upgrades: Record<FnafUpgradeId, number>;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function computeNextMoveTimer(
  id: FnafAnimatronicId,
  aiLevel: number,
  guardCount: number
): number {
  const base = FNAF_ANIMATRONICS[id].baseIntervalSec;
  // Escalonamento Co-op: mais guardas no escritório aceleram ligeiramente o ritmo da noite
  const coopFactor = 1 / (1 + Math.max(0, guardCount - 1) * 0.14);
  const aiSpeedup = 1 - clamp(aiLevel, 0, 20) * 0.022;
  const jitter = 0.85 + Math.random() * 0.35;
  return Math.max(1.35, base * aiSpeedup * coopFactor * jitter);
}

export function createInitialShiftState(config: FnafShiftConfig): FnafShiftState {
  const campaignSpec =
    FNAF_CAMPAIGN_NIGHTS.find((n) => n.night === config.nightNumber) ?? FNAF_CAMPAIGN_NIGHTS[0];
  const durationSec = config.shiftKind === 'campaign' ? campaignSpec.durationSec : 240;

  const animatronics = {} as Record<FnafAnimatronicId, FnafAnimatronicRuntime>;
  for (const id of FNAF_ANIMATRONIC_ORDER) {
    const meta = FNAF_ANIMATRONICS[id];
    const ai = clamp(Math.round(config.aiLevels[id] ?? 0), 0, 20);
    animatronics[id] = {
      id,
      aiLevel: ai,
      room: meta.startRoom,
      stage: 0,
      moveTimerSec: computeNextMoveTimer(id, ai, config.guardCount),
      doorWaitSec: 0,
      activeInOffice: false,
      sprinting: false,
      sprintProgress: 0,
      stunSec: 0,
    };
  }

  return {
    status: 'running',
    mode: config.mode,
    shiftId: config.shiftId ?? `solo_${Date.now().toString(36)}`,
    hostUid: config.hostUid ?? 'local-player',
    nightNumber: config.nightNumber,
    isCustomNight: config.shiftKind === 'custom',
    guardCount: clamp(config.guardCount, 1, 4),
    elapsedSec: 0,
    totalNightSec: durationSec,
    hourDisplay: 12,
    battery: 100,
    usageBars: 1,
    temperatureF: 68,
    noiseLevel: 12,
    leftDoorClosed: false,
    rightDoorClosed: false,
    leftLightOn: false,
    rightLightOn: false,
    ventSealed: false,
    fanOn: true,
    musicBoxCharge: 100,
    isWindingMusicBox: false,
    activeCamera: 'show_stage',
    audioLureRoom: null,
    audioLureTimerSec: 0,
    audioLureCooldownSec: 0,
    faults: {
      video: false,
      audio: false,
      ventilation: false,
    },
    rebootingSystem: null,
    rebootProgress: 0,
    activeTask: null,
    taskProgress: {
      print_reports: 0,
      order_supplies: 0,
      calibrate_sensors: 0,
    },
    completedTasksCount: 0,
    tokensEarnedInShift: 0,
    blackoutPhase: 'none',
    blackoutTimerSec: 0,
    jumpscareBy: null,
    jumpscareTimerSec: 0,
    goldenFreddyActive: false,
    goldenFreddyTimerSec: 0,
    kitchenAudioActive: false,
    ventAlertActive: false,
    cameraGlitchRooms: [],
    cameraGlitchTimerSec: 0,
    animatronics,
    lastRadioPing: null,
  };
}

/**
 * Aplica uma ação discreta enviada pelo jogador local (Solo) ou por qualquer guarda (Co-op).
 */
export function applyShiftClientAction(
  prev: FnafShiftState,
  actionKind: FnafClientActionKind,
  actionTarget: string,
  actorName: string
): { state: FnafShiftState; events: FnafShiftAudioEvent[] } {
  const events: FnafShiftAudioEvent[] = [];
  if (prev.status !== 'running') {
    return { state: prev, events };
  }

  const next: FnafShiftState = structuredClone(prev);

  switch (actionKind) {
    case 'toggle_left_door': {
      if (next.battery <= 0) break;
      next.leftDoorClosed = !next.leftDoorClosed;
      events.push({ kind: 'door_slam', closed: next.leftDoorClosed });
      break;
    }
    case 'toggle_right_door': {
      if (next.battery <= 0) break;
      next.rightDoorClosed = !next.rightDoorClosed;
      events.push({ kind: 'door_slam', closed: next.rightDoorClosed });
      break;
    }
    case 'toggle_left_light': {
      if (next.battery <= 0) break;
      next.leftLightOn = !next.leftLightOn;
      if (next.leftLightOn) {
        next.rightLightOn = false;
        const danger =
          next.animatronics.bonnie.room === 'west_door' ||
          next.animatronics.foxy.room === 'west_door' ||
          next.animatronics.foxy.sprinting;
        events.push({ kind: 'light_buzz', danger });
      }
      break;
    }
    case 'toggle_right_light': {
      if (next.battery <= 0) break;
      next.rightLightOn = !next.rightLightOn;
      if (next.rightLightOn) {
        next.leftLightOn = false;
        const danger =
          next.animatronics.chica.room === 'east_door' ||
          next.animatronics.freddy.room === 'east_door';
        events.push({ kind: 'light_buzz', danger });
      }
      break;
    }
    case 'toggle_vent_seal': {
      if (next.battery <= 0) break;
      next.ventSealed = !next.ventSealed;
      events.push({ kind: 'door_slam', closed: next.ventSealed });
      break;
    }
    case 'toggle_fan': {
      if (next.battery <= 0) break;
      next.fanOn = !next.fanOn;
      events.push({ kind: 'terminal', sub: 'key' });
      break;
    }
    case 'set_winding_music_box': {
      next.isWindingMusicBox = actionTarget === '1' || actionTarget === 'true';
      break;
    }
    case 'select_camera': {
      if (actionTarget in FNAF_ROOMS && actionTarget !== 'office') {
        next.activeCamera = actionTarget as FnafRoomId;
      }
      break;
    }
    case 'trigger_audio_lure': {
      if (next.faults.audio || next.audioLureCooldownSec > 0) break;
      const roomId = (actionTarget in FNAF_ROOMS ? actionTarget : next.activeCamera) as FnafRoomId;
      const roomMeta = FNAF_ROOMS[roomId];
      if (!roomMeta?.canAudioLure) break;
      next.audioLureRoom = roomId;
      next.audioLureTimerSec = 5.0;
      next.audioLureCooldownSec = 9.0;
      events.push({ kind: 'audio_lure' });

      // Se Springtrap estiver numa sala/duto adjacente à isca sonora, há alta chance de recuar até ela!
      const sp = next.animatronics.springtrap;
      if (
        sp.aiLevel > 0 &&
        (roomMeta.adjacentLureTargets?.includes(sp.room) ||
          sp.room === 'west_vent' ||
          sp.room === 'east_vent')
      ) {
        if (Math.random() < 0.82) {
          sp.room = roomId;
          sp.doorWaitSec = 0;
          sp.stunSec = 3.6;
        }
      }

      // 18% de chance de sobrecarregar o sistema de áudio após vários usos
      if (Math.random() < 0.18) {
        next.faults.audio = true;
        events.push({ kind: 'terminal', sub: 'fault' });
      }
      break;
    }
    case 'start_reboot': {
      if (
        actionTarget === 'video' ||
        actionTarget === 'audio' ||
        actionTarget === 'ventilation'
      ) {
        next.rebootingSystem = actionTarget;
        next.rebootProgress = 0;
        events.push({ kind: 'terminal', sub: 'reboot' });
      }
      break;
    }
    case 'toggle_task': {
      if (
        actionTarget === 'print_reports' ||
        actionTarget === 'order_supplies' ||
        actionTarget === 'calibrate_sensors'
      ) {
        next.activeTask = next.activeTask === actionTarget ? null : actionTarget;
        events.push({ kind: 'terminal', sub: 'key' });
      } else if (actionTarget === 'stop') {
        next.activeTask = null;
      }
      break;
    }
    case 'dissipate_golden_freddy': {
      if (next.goldenFreddyActive) {
        next.goldenFreddyActive = false;
        next.goldenFreddyTimerSec = 0;
        next.animatronics.golden_freddy.activeInOffice = false;
        next.animatronics.golden_freddy.room = 'backstage';
        next.animatronics.golden_freddy.moveTimerSec = computeNextMoveTimer(
          'golden_freddy',
          next.animatronics.golden_freddy.aiLevel,
          next.guardCount
        );
      }
      break;
    }
    case 'send_radio_ping': {
      const pingSpec = FNAF_RADIO_PINGS.find((p) => p.id === actionTarget);
      if (pingSpec) {
        const nextSeq = (next.lastRadioPing?.seq ?? 0) + 1;
        next.lastRadioPing = {
          id: pingSpec.id as FnafRadioPingId,
          senderName: actorName.trim().slice(0, 32) || 'Guarda',
          text: pingSpec.bubbleText,
          seq: nextSeq,
        };
        events.push({ kind: 'terminal', sub: 'radio' });
      }
      break;
    }
  }

  return { state: next, events };
}

function triggerJumpscare(
  state: FnafShiftState,
  by: FnafAnimatronicId,
  events: FnafShiftAudioEvent[]
): void {
  if (state.status === 'jumpscare' || state.status === 'victory') return;
  state.status = 'jumpscare';
  state.jumpscareBy = by;
  state.jumpscareTimerSec = 0;
  state.leftLightOn = false;
  state.rightLightOn = false;
  state.isWindingMusicBox = false;
  events.push({ kind: 'jumpscare', by });
}

/**
 * Calcula a recompensa base de Fichas de Turno ao sobreviver até as 06:00 AM.
 */
export function calculateShiftVictoryTokens(state: FnafShiftState): number {
  if (!state.isCustomNight) {
    const spec = FNAF_CAMPAIGN_NIGHTS.find((n) => n.night === state.nightNumber);
    return (spec?.rewardTokens ?? 30) + state.tokensEarnedInShift;
  }
  let totalAi = 0;
  for (const id of FNAF_ANIMATRONIC_ORDER) {
    totalAi += state.animatronics[id].aiLevel;
  }
  const customReward = Math.round(totalAi * 1.75);
  return Math.max(15, customReward) + state.tokensEarnedInShift;
}

/**
 * Avança um passo de tempo (`dt` em segundos) na simulação autoritativa do Turno Noturno.
 */
export function stepFnafShiftState(
  prev: FnafShiftState,
  ctx: FnafTickContext
): { state: FnafShiftState; events: FnafShiftAudioEvent[] } {
  const events: FnafShiftAudioEvent[] = [];
  const dt = clamp(ctx.dt, 0.001, 0.25);

  if (prev.status === 'lobby' || prev.status === 'victory') {
    return { state: prev, events };
  }

  const next: FnafShiftState = structuredClone(prev);

  // Animação de Jumpscare (1.45s antes da tela de Fim de Turno)
  if (next.status === 'jumpscare') {
    next.jumpscareTimerSec += dt;
    return { state: next, events };
  }

  // Relógio da noite (12:00 AM -> 06:00 AM) continua correndo até no blecaute!
  next.elapsedSec = Math.min(next.totalNightSec, next.elapsedSec + dt);
  const progress = next.elapsedSec / Math.max(1, next.totalNightSec);
  const rawHour = Math.floor(progress * 6);
  next.hourDisplay =
    rawHour <= 0
      ? 12
      : rawHour >= 6
        ? 6
        : (rawHour as 1 | 2 | 3 | 4 | 5);

  if (next.elapsedSec >= next.totalNightSec) {
    next.status = 'victory';
    next.hourDisplay = 6;
    next.leftLightOn = false;
    next.rightLightOn = false;
    next.isWindingMusicBox = false;
    events.push({ kind: 'six_am' });
    return { state: next, events };
  }

  // Sequência clássica de Blecaute (0% de bateria: escuridão -> olhos do Freddy com Toreador March -> ataque)
  if (next.status === 'blackout') {
    next.blackoutTimerSec += dt;
    if (next.blackoutPhase === 'dark_pause' && next.blackoutTimerSec >= 2.6) {
      next.blackoutPhase = 'freddy_song';
      next.blackoutTimerSec = 0;
      next.animatronics.freddy.room = 'west_door';
      next.animatronics.freddy.activeInOffice = true;
    } else if (next.blackoutPhase === 'freddy_song' && next.blackoutTimerSec >= 9.2) {
      next.blackoutPhase = 'final_dark';
      next.blackoutTimerSec = 0;
    } else if (next.blackoutPhase === 'final_dark' && next.blackoutTimerSec >= 2.0) {
      triggerJumpscare(next, 'freddy', events);
    }
    return { state: next, events };
  }

  // Snapshot de salas antes do tick para detectar movimento em frente às câmeras (Glitch VHS clássico de FNaF!)
  const prevRooms: Record<FnafAnimatronicId, FnafRoomId> = {
    freddy: next.animatronics.freddy.room,
    bonnie: next.animatronics.bonnie.room,
    chica: next.animatronics.chica.room,
    foxy: next.animatronics.foxy.room,
    puppet: next.animatronics.puppet.room,
    golden_freddy: next.animatronics.golden_freddy.room,
    springtrap: next.animatronics.springtrap.room,
  };
  const prevFoxyStage = next.animatronics.foxy.stage;

  if ((next.cameraGlitchTimerSec ?? 0) > 0) {
    next.cameraGlitchTimerSec = Math.max(0, (next.cameraGlitchTimerSec ?? 0) - dt);
    if (next.cameraGlitchTimerSec === 0) {
      next.cameraGlitchRooms = [];
    }
  }

  // --- 1. Consumo de Bateria, Uso, Temperatura e Ruído ---
  const auxLevel = clamp(ctx.upgrades.aux_battery ?? 0, 0, 3);
  const silentFanLevel = clamp(ctx.upgrades.silent_fan ?? 0, 0, 3);
  const ventSensorLevel = clamp(ctx.upgrades.vent_sensor ?? 0, 0, 3);
  const fastWinderLevel = clamp(ctx.upgrades.fast_winder ?? 0, 0, 3);
  const fastRebootLevel = clamp(ctx.upgrades.fast_reboot ?? 0, 0, 3);

  const watchingAnyCam = ctx.watchedCameras.length > 0;
  let loadUnits = 1; // Consumo basal do escritório
  if (next.leftDoorClosed) loadUnits += 1.25;
  if (next.rightDoorClosed) loadUnits += 1.25;
  if (next.leftLightOn || next.rightLightOn) loadUnits += 0.65;
  if (next.ventSealed) loadUnits += 0.9;
  if (watchingAnyCam) loadUnits += 0.55;
  if (next.fanOn) {
    loadUnits += Math.max(0.15, 0.45 - silentFanLevel * 0.11);
  }

  next.usageBars = clamp(Math.round(loadUnits), 1, 5);

  // Calibrado para durar a noite inteira com uso consciente (1 barra basal ~ 0.16%/s => ~38% em 240s)
  const capacityMultiplier = 1 / (1 + auxLevel * 0.12);
  const drainPerSec = (0.145 + (loadUnits - 1) * 0.21) * capacityMultiplier;
  next.battery = Math.max(0, next.battery - drainPerSec * dt);

  if (next.battery <= 0) {
    next.battery = 0;
    next.status = 'blackout';
    next.blackoutPhase = 'dark_pause';
    next.blackoutTimerSec = 0;
    next.leftDoorClosed = false;
    next.rightDoorClosed = false;
    next.leftLightOn = false;
    next.rightLightOn = false;
    next.ventSealed = false;
    next.fanOn = false;
    next.activeTask = null;
    next.isWindingMusicBox = false;
    events.push({ kind: 'blackout_start' });
    return { state: next, events };
  }

  // Temperatura (60°F – 120°F)
  if (next.fanOn && !next.faults.ventilation) {
    const coolRate = 3.2 + silentFanLevel * 0.65;
    next.temperatureF = Math.max(66, next.temperatureF - coolRate * dt);
  } else {
    const heatRate = next.faults.ventilation ? 2.6 : 1.35;
    next.temperatureF = Math.min(120, next.temperatureF + heatRate * dt);
  }

  // Medidor de Ruído (0 – 100)
  let targetNoise = 10;
  if (next.fanOn) targetNoise += Math.max(6, 20 - silentFanLevel * 5);
  if (watchingAnyCam) targetNoise += 8;
  if (next.audioLureTimerSec > 0) targetNoise += 16;
  if (next.rebootingSystem) targetNoise += 18;
  if (next.activeTask) {
    targetNoise += FNAF_TASKS[next.activeTask].noiseAdded * (1 + (next.guardCount - 1) * 0.1);
  }
  const noiseAlpha = Math.min(1, dt * 3.5);
  next.noiseLevel = clamp(next.noiseLevel + (targetNoise - next.noiseLevel) * noiseAlpha, 0, 100);

  // Cooldowns de Audio Lure
  if (next.audioLureTimerSec > 0) {
    next.audioLureTimerSec = Math.max(0, next.audioLureTimerSec - dt);
    if (next.audioLureTimerSec === 0) next.audioLureRoom = null;
  }
  if (next.audioLureCooldownSec > 0) {
    next.audioLureCooldownSec = Math.max(0, next.audioLureCooldownSec - dt);
  }

  // --- 2. Terminal de Serviço / Tarefas do Simulator & Reboot ---
  if (next.rebootingSystem) {
    const sys: FnafSystemId = next.rebootingSystem;
    const rebootSpeed = 24 * (1 + fastRebootLevel * 0.35);
    next.rebootProgress = Math.min(100, next.rebootProgress + rebootSpeed * dt);
    if (next.rebootProgress >= 100) {
      next.faults[sys] = false;
      next.rebootingSystem = null;
      next.rebootProgress = 0;
      events.push({ kind: 'terminal', sub: 'done' });
    }
  }

  if (next.activeTask) {
    const tId: FnafTaskId = next.activeTask;
    const spec = FNAF_TASKS[tId];
    // Em Co-op, tarefas pedem um pouco mais de trabalho mas rendem bônus para toda a equipe
    const effectiveDur = spec.durationSec * (1 + (next.guardCount - 1) * 0.2);
    const nextProg = Math.min(100, (next.taskProgress[tId] ?? 0) + (100 / effectiveDur) * dt);
    next.taskProgress[tId] = nextProg;
    if (nextProg >= 100) {
      next.taskProgress[tId] = 0;
      next.activeTask = null;
      next.completedTasksCount += 1;
      next.tokensEarnedInShift += spec.rewardTokens;
      if (tId === 'order_supplies') {
        next.battery = Math.min(100, next.battery + 4.5);
      } else if (tId === 'calibrate_sensors') {
        next.faults.video = false;
      }
      events.push({ kind: 'terminal', sub: 'done' });
    }
  }

  // Falhas ocasionais de Vídeo / Ventilação conforme a noite avança
  const faultRiskPerSec = 0.0045 + progress * 0.006;
  if (!next.rebootingSystem && Math.random() < faultRiskPerSec * dt) {
    const systems: ReadonlyArray<FnafSystemId> = ['video', 'audio', 'ventilation'];
    const pick = systems[Math.floor(Math.random() * systems.length)];
    if (!next.faults[pick]) {
      next.faults[pick] = true;
      events.push({ kind: 'terminal', sub: 'fault' });
    }
  }

  // --- 3. Music Box & The Puppet (CAM 11 - Prize Corner) ---
  const puppet = next.animatronics.puppet;
  const watchingPrize = ctx.watchedCameras.includes('prize_corner') && !next.faults.video;
  if (next.isWindingMusicBox && watchingPrize) {
    const windSpeed = 24 * (1 + fastWinderLevel * 0.28);
    next.musicBoxCharge = Math.min(100, next.musicBoxCharge + windSpeed * dt);
  } else if (puppet.aiLevel > 0) {
    const unwindRate = 1.15 + puppet.aiLevel * 0.19 + (next.guardCount - 1) * 0.25;
    next.musicBoxCharge = Math.max(0, next.musicBoxCharge - unwindRate * dt);
  }

  if (puppet.aiLevel > 0) {
    if (next.musicBoxCharge > 35) {
      puppet.stage = 0;
      puppet.room = 'prize_corner';
    } else if (next.musicBoxCharge > 0) {
      puppet.stage = next.musicBoxCharge < 15 ? 2 : 1;
      puppet.room = 'prize_corner';
    } else {
      // Corda zerou! Puppet sai da caixa e ignora portas e máscara!
      puppet.stage = 3;
      puppet.moveTimerSec -= dt;
      if (puppet.moveTimerSec <= 0) {
        if (puppet.room === 'prize_corner') {
          puppet.room = 'dining_area';
          puppet.moveTimerSec = Math.max(3.2, 6.5 - puppet.aiLevel * 0.16);
          events.push({ kind: 'footsteps', pan: 1 });
        } else {
          puppet.room = 'office';
          triggerJumpscare(next, 'puppet', events);
          return { state: next, events };
        }
      }
    }
  }

  // --- 4. Golden Freddy (Alucinação súbita dentro do Escritório -> Máscara ou Monitor!) ---
  const gf = next.animatronics.golden_freddy;
  if (gf.aiLevel > 0) {
    if (next.goldenFreddyActive) {
      if (ctx.anyGuardMaskedOrMonitorFlipped) {
        next.goldenFreddyActive = false;
        next.goldenFreddyTimerSec = 0;
        gf.activeInOffice = false;
        gf.room = 'backstage';
        gf.moveTimerSec = computeNextMoveTimer('golden_freddy', gf.aiLevel, next.guardCount) + 5;
      } else {
        next.goldenFreddyTimerSec += dt;
        if (next.goldenFreddyTimerSec >= Math.max(1.9, 3.1 - gf.aiLevel * 0.045)) {
          triggerJumpscare(next, 'golden_freddy', events);
          return { state: next, events };
        }
      }
    } else {
      gf.moveTimerSec -= dt;
      if (gf.moveTimerSec <= 0) {
        gf.moveTimerSec = computeNextMoveTimer('golden_freddy', gf.aiLevel, next.guardCount) + 4;
        const roll = Math.floor(Math.random() * 20) + 1;
        if (roll <= gf.aiLevel && Math.random() < 0.42) {
          next.goldenFreddyActive = true;
          next.goldenFreddyTimerSec = 0;
          gf.activeInOffice = true;
          gf.room = 'office';
          events.push({ kind: 'golden_hallucination' });
        }
      }
    }
  }

  // --- 5. Foxy (Pirate Cove estágios 0..3 -> corrida física pelo Corredor Esquerdo!) ---
  const foxy = next.animatronics.foxy;
  if (foxy.aiLevel > 0) {
    const foxyWatched =
      !next.faults.video &&
      (ctx.watchedCameras.includes('pirate_cove') || ctx.watchedCameras.includes('west_hall'));

    if (foxy.sprinting) {
      foxy.room = 'west_hall';
      foxy.sprintProgress = Math.min(1, foxy.sprintProgress + dt / 2.35);
      if (foxy.sprintProgress >= 1) {
        foxy.sprinting = false;
        foxy.sprintProgress = 0;
        if (next.leftDoorClosed) {
          // Barrado pela Porta Esquerda! Drena energia extra no impacto e recua para Pirate Cove
          const drainHit = Math.max(2.5, 6.0 - auxLevel * 1.1);
          next.battery = Math.max(1, next.battery - drainHit);
          foxy.room = 'pirate_cove';
          foxy.stage = Math.random() < 0.5 ? 0 : 1;
          foxy.moveTimerSec = computeNextMoveTimer('foxy', foxy.aiLevel, next.guardCount) + 3.5;
          events.push({ kind: 'foxy_sprint_bang', blocked: true });
        } else {
          foxy.room = 'office';
          events.push({ kind: 'foxy_sprint_bang', blocked: false });
          triggerJumpscare(next, 'foxy', events);
          return { state: next, events };
        }
      }
    } else if (!foxyWatched) {
      foxy.moveTimerSec -= dt;
      if (foxy.moveTimerSec <= 0) {
        foxy.moveTimerSec = computeNextMoveTimer('foxy', foxy.aiLevel, next.guardCount);
        const roll = Math.floor(Math.random() * 20) + 1;
        if (roll <= foxy.aiLevel) {
          if (foxy.stage < 3) {
            foxy.stage += 1;
            if (foxy.stage === 3) {
              // Prepara a disparada pelo Corredor Esquerdo!
              foxy.moveTimerSec = Math.max(2.2, 4.4 - foxy.aiLevel * 0.1);
            }
          } else {
            foxy.sprinting = true;
            foxy.sprintProgress = 0;
            foxy.room = 'west_hall';
            events.push({ kind: 'footsteps', pan: -1 });
          }
        }
      }
    } else {
      // Vigiar a Pirate Cove segura o avanço do Foxy
      foxy.moveTimerSec = Math.max(foxy.moveTimerSec, 1.4);
    }
  }

  // --- 6. Bonnie (Lado Esquerdo -> Porta Esquerda) ---
  const bonnie = next.animatronics.bonnie;
  if (bonnie.aiLevel > 0) {
    if (bonnie.room === 'west_door') {
      bonnie.doorWaitSec += dt;
      const patience = Math.max(2.8, 6.2 - bonnie.aiLevel * 0.15);
      if (bonnie.doorWaitSec >= patience) {
        bonnie.doorWaitSec = 0;
        if (next.leftDoorClosed) {
          bonnie.room = 'dining_area';
          bonnie.moveTimerSec = computeNextMoveTimer('bonnie', bonnie.aiLevel, next.guardCount) + 2;
          events.push({ kind: 'footsteps', pan: -1 });
        } else {
          bonnie.room = 'office';
          triggerJumpscare(next, 'bonnie', events);
          return { state: next, events };
        }
      }
    } else {
      bonnie.moveTimerSec -= dt;
      if (bonnie.moveTimerSec <= 0) {
        bonnie.moveTimerSec = computeNextMoveTimer('bonnie', bonnie.aiLevel, next.guardCount);
        const roll = Math.floor(Math.random() * 20) + 1;
        if (roll <= bonnie.aiLevel) {
          const route = FNAF_ANIMATRONICS.bonnie.route;
          const idx = route.indexOf(bonnie.room);
          const nextRoom = route[Math.min(route.length - 2, Math.max(0, idx) + 1)];
          // Pode saltar ocasionalmente backstage/supply_closet para imprevisibilidade orgânica
          bonnie.room =
            bonnie.room === 'show_stage' && Math.random() < 0.55
              ? 'dining_area'
              : bonnie.room === 'dining_area' && Math.random() < 0.5
                ? 'west_hall'
                : nextRoom;
          bonnie.doorWaitSec = 0;
          events.push({ kind: 'footsteps', pan: -1 });
        }
      }
    }
  }

  // --- 7. Chica (Cozinha com panelas + Lado Direito -> Porta Direita) ---
  const chica = next.animatronics.chica;
  if (chica.aiLevel > 0) {
    if (chica.room === 'east_door') {
      chica.doorWaitSec += dt;
      const patience = Math.max(2.9, 6.4 - chica.aiLevel * 0.15);
      if (chica.doorWaitSec >= patience) {
        chica.doorWaitSec = 0;
        if (next.rightDoorClosed) {
          chica.room = 'dining_area';
          chica.moveTimerSec = computeNextMoveTimer('chica', chica.aiLevel, next.guardCount) + 2;
          events.push({ kind: 'footsteps', pan: 1 });
        } else {
          chica.room = 'office';
          triggerJumpscare(next, 'chica', events);
          return { state: next, events };
        }
      }
    } else {
      chica.moveTimerSec -= dt;
      if (chica.moveTimerSec <= 0) {
        chica.moveTimerSec = computeNextMoveTimer('chica', chica.aiLevel, next.guardCount);
        const roll = Math.floor(Math.random() * 20) + 1;
        if (roll <= chica.aiLevel) {
          const route = FNAF_ANIMATRONICS.chica.route;
          const idx = route.indexOf(chica.room);
          chica.room = route[Math.min(route.length - 2, Math.max(0, idx) + 1)];
          chica.doorWaitSec = 0;
          if (chica.room === 'kitchen') {
            events.push({ kind: 'kitchen_pans' });
          } else {
            events.push({ kind: 'footsteps', pan: 1 });
          }
        }
      }
    }
  }

  // --- 8. Freddy Fazbear (Sombras Lado Direito; olhar na câmera desacelera; barrar com Porta Direita) ---
  const freddy = next.animatronics.freddy;
  if (freddy.aiLevel > 0) {
    const freddyWatched = !next.faults.video && ctx.watchedCameras.includes(freddy.room);
    if (freddyWatched) {
      freddy.stunSec = Math.max(freddy.stunSec, 1.35);
    } else if (freddy.stunSec > 0) {
      freddy.stunSec = Math.max(0, freddy.stunSec - dt);
    }

    if (freddy.room === 'east_door') {
      if (!freddyWatched) {
        freddy.doorWaitSec += dt;
      }
      const patience = Math.max(2.6, 5.8 - freddy.aiLevel * 0.14);
      if (freddy.doorWaitSec >= patience) {
        freddy.doorWaitSec = 0;
        if (next.rightDoorClosed) {
          freddy.room = 'east_hall';
          freddy.moveTimerSec = computeNextMoveTimer('freddy', freddy.aiLevel, next.guardCount) + 2.5;
        } else {
          freddy.room = 'office';
          triggerJumpscare(next, 'freddy', events);
          return { state: next, events };
        }
      }
    } else if (freddy.stunSec <= 0) {
      freddy.moveTimerSec -= dt;
      if (freddy.moveTimerSec <= 0) {
        freddy.moveTimerSec = computeNextMoveTimer('freddy', freddy.aiLevel, next.guardCount);
        const roll = Math.floor(Math.random() * 20) + 1;
        if (roll <= freddy.aiLevel) {
          const route = FNAF_ANIMATRONICS.freddy.route;
          const idx = route.indexOf(freddy.room);
          freddy.room = route[Math.min(route.length - 2, Math.max(0, idx) + 1)];
          if (freddy.room === 'kitchen') {
            events.push({ kind: 'kitchen_pans' });
          } else {
            events.push({ kind: 'footsteps', pan: 1 });
          }
        }
      }
    }
  }

  // --- 9. Springtrap (Dutos + Reação a Calor Alto & Ruído do Terminal -> Trava de Duto & Audio Lure) ---
  const spring = next.animatronics.springtrap;
  if (spring.aiLevel > 0) {
    if (spring.stunSec > 0) {
      spring.stunSec = Math.max(0, spring.stunSec - dt);
    } else {
      const heatBoost = next.temperatureF > 86 ? 1 + (next.temperatureF - 86) * 0.028 : 1;
      const noiseBoost = next.noiseLevel > 42 ? 1 + (next.noiseLevel - 42) * 0.016 : 1;
      const ventSlow =
        (spring.room === 'west_vent' || spring.room === 'east_vent') && ventSensorLevel > 0
          ? 1 / (1 + ventSensorLevel * 0.16)
          : 1;
      const effectiveDt = dt * heatBoost * noiseBoost * ventSlow;

      if (spring.room === 'west_vent' || spring.room === 'east_vent') {
        spring.doorWaitSec += effectiveDt;
        const crawlTime = Math.max(3.1, 6.8 - spring.aiLevel * 0.16);
        if (spring.doorWaitSec >= crawlTime) {
          spring.doorWaitSec = 0;
          if (next.ventSealed) {
            spring.room = spring.room === 'west_vent' ? 'west_hall' : 'east_hall';
            spring.moveTimerSec = computeNextMoveTimer(
              'springtrap',
              spring.aiLevel,
              next.guardCount
            );
            events.push({ kind: 'door_slam', closed: true });
          } else {
            spring.room = 'office';
            triggerJumpscare(next, 'springtrap', events);
            return { state: next, events };
          }
        }
      } else {
        spring.moveTimerSec -= effectiveDt;
        if (spring.moveTimerSec <= 0) {
          spring.moveTimerSec = computeNextMoveTimer('springtrap', spring.aiLevel, next.guardCount);
          const roll = Math.floor(Math.random() * 20) + 1;
          const aggroBonus = (next.temperatureF > 95 ? 2 : 0) + (next.noiseLevel > 58 ? 2 : 0);
          if (roll <= spring.aiLevel + aggroBonus) {
            if (spring.room === 'backstage') {
              spring.room = 'dining_area';
            } else if (spring.room === 'dining_area') {
              spring.room = Math.random() < 0.5 ? 'west_hall' : 'east_hall';
            } else if (spring.room === 'west_hall' || spring.room === 'supply_closet') {
              spring.room = 'west_vent';
            } else if (spring.room === 'east_hall') {
              spring.room = 'east_vent';
            } else {
              spring.room = 'dining_area';
            }
            spring.doorWaitSec = 0;
            const panDir: -1 | 0 | 1 = spring.room.startsWith('west')
              ? -1
              : spring.room.startsWith('east')
                ? 1
                : 0;
            if (spring.room === 'west_vent' || spring.room === 'east_vent') {
              events.push({ kind: 'vent_thud', pan: panDir });
            } else {
              events.push({ kind: 'footsteps', pan: panDir });
            }
          }
        }
      }
    }
  }

  // Detecta qualquer mudança de sala/estágio para acionar interferência estática nas câmeras afetadas!
  const movedRooms = new Set<FnafRoomId>();
  for (const id of FNAF_ANIMATRONIC_ORDER) {
    const curRoom = next.animatronics[id].room;
    if (curRoom !== prevRooms[id]) {
      movedRooms.add(prevRooms[id]);
      movedRooms.add(curRoom);
    }
  }
  if (next.animatronics.foxy.stage !== prevFoxyStage) {
    movedRooms.add('pirate_cove');
  }
  if (movedRooms.size > 0) {
    const glitchList = Array.from(movedRooms);
    next.cameraGlitchRooms = glitchList;
    next.cameraGlitchTimerSec = 0.65;
    if (ctx.watchedCameras.some((cam) => movedRooms.has(cam))) {
      events.push({ kind: 'camera_glitch' });
    }
  }

  next.kitchenAudioActive =
    next.animatronics.chica.room === 'kitchen' || next.animatronics.freddy.room === 'kitchen';
  next.ventAlertActive =
    ventSensorLevel > 0 &&
    (next.animatronics.springtrap.room === 'west_vent' ||
      next.animatronics.springtrap.room === 'east_vent');

  return { state: next, events };
}
