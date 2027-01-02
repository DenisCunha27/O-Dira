export type FnafAnimatronicId =
  | 'freddy'
  | 'bonnie'
  | 'chica'
  | 'foxy'
  | 'puppet'
  | 'golden_freddy'
  | 'springtrap';

export type FnafRoomId =
  | 'show_stage'
  | 'dining_area'
  | 'pirate_cove'
  | 'backstage'
  | 'prize_corner'
  | 'kitchen'
  | 'supply_closet'
  | 'west_hall'
  | 'west_door'
  | 'east_hall'
  | 'east_door'
  | 'west_vent'
  | 'east_vent'
  | 'office';

export type FnafUpgradeId =
  | 'aux_battery'
  | 'silent_fan'
  | 'vent_sensor'
  | 'fast_winder'
  | 'fast_reboot';

export type FnafTaskId =
  | 'print_reports'
  | 'order_supplies'
  | 'calibrate_sensors';

export type FnafSystemId = 'video' | 'audio' | 'ventilation';

export type FnafRadioPingId =
  | 'bonnie_left'
  | 'chica_right'
  | 'foxy_running'
  | 'music_box'
  | 'vent_alert'
  | 'low_power';

export type FnafCustomPropKind =
  | 'facade_sign'
  | 'show_stage_curtain'
  | 'pirate_cove_curtain'
  | 'prize_box'
  | 'steel_door_left'
  | 'steel_door_right'
  | 'door_panel_left'
  | 'door_panel_right'
  | 'vent_hatch'
  | 'office_desk'
  | 'freddy_mask_stand'
  | 'service_terminal'
  | 'punch_clock'
  | 'arcade_machine'
  | 'party_table'
  | 'wall_poster';

export interface FnafCustomPropPlacement {
  id: string;
  kind: FnafCustomPropKind;
  /** Coordenadas em tiles (48px) */
  x: number;
  y: number;
  tw: number;
  th: number;
  sortYOffset?: number;
  variant?: number;
}

export interface FnafRoomMeta {
  id: FnafRoomId;
  camCode: string;
  name: string;
  /** Centro da sala em tiles no mapa fnaf_pizzeria (para posicionar o CCTV real no Canvas) */
  camTileX: number;
  camTileY: number;
  /** Recorte estrito da sala em tiles para isolar a visão da câmera CCTV sem vazar salas vizinhas */
  bounds?: { x1: number; y1: number; x2: number; y2: number };
  /** Amplitude horizontal (em tiles) do pan mecânico lento da câmera CCTV */
  panSpanTiles?: number;
  /** Posições (em tiles) onde os animatrônicos ficam visíveis nesta sala */
  spots: ReadonlyArray<{ tx: number; ty: number }>;
  audioOnly?: boolean;
  canAudioLure?: boolean;
  hasMusicBox?: boolean;
  adjacentLureTargets?: ReadonlyArray<FnafRoomId>;
  /** Posição normalizada (0..100) no minimapa do monitor CCTV */
  miniMapX: number;
  miniMapY: number;
}

export interface FnafAnimatronicMeta {
  id: FnafAnimatronicId;
  name: string;
  shortName: string;
  accentColor: string;
  startRoom: FnafRoomId;
  /** Posição fixa em tiles durante o Modo Exploração / Pré-Turno */
  explorationSpot: { tx: number; ty: number; visible: boolean };
  route: ReadonlyArray<FnafRoomId>;
  baseIntervalSec: number;
  countermeasureHint: string;
}

export interface FnafNightCampaignSpec {
  night: 1 | 2 | 3 | 4 | 5 | 6;
  title: string;
  rewardTokens: number;
  durationSec: number;
  aiLevels: Record<FnafAnimatronicId, number>;
}

export interface FnafCustomNightPreset {
  id: string;
  name: string;
  rewardTokens: number;
  aiLevels: Record<FnafAnimatronicId, number>;
}

export interface FnafUpgradeSpec {
  id: FnafUpgradeId;
  name: string;
  maxLevel: 3;
  costs: readonly [number, number, number];
  effectLabel: string;
}

export interface FnafTaskSpec {
  id: FnafTaskId;
  name: string;
  durationSec: number;
  noiseAdded: number;
  rewardTokens: number;
}

export interface FnafRadioPingSpec {
  id: FnafRadioPingId;
  shortLabel: string;
  bubbleText: string;
  hotkey: string;
}

export interface FnafAnimatronicRuntime {
  id: FnafAnimatronicId;
  aiLevel: number;
  room: FnafRoomId;
  /** Estágio interno (0..3 p/ Pirate Cove do Foxy ou caixa da Puppet) */
  stage: number;
  moveTimerSec: number;
  doorWaitSec: number;
  activeInOffice: boolean;
  sprinting: boolean;
  sprintProgress: number;
  stunSec: number;
}

export type FnafShiftStatus =
  | 'lobby'
  | 'running'
  | 'blackout'
  | 'jumpscare'
  | 'victory';

export interface FnafShiftConfig {
  mode: 'solo' | 'coop';
  shiftKind: 'campaign' | 'custom';
  nightNumber: 1 | 2 | 3 | 4 | 5 | 6;
  aiLevels: Record<FnafAnimatronicId, number>;
  guardCount: number;
  upgrades: Record<FnafUpgradeId, number>;
  shiftId?: string;
  hostUid?: string;
}

export interface FnafShiftState {
  status: FnafShiftStatus;
  mode: 'solo' | 'coop';
  shiftId: string;
  hostUid: string;
  nightNumber: number;
  isCustomNight: boolean;
  guardCount: number;
  elapsedSec: number;
  totalNightSec: number;
  hourDisplay: 12 | 1 | 2 | 3 | 4 | 5 | 6;
  battery: number;
  usageBars: number;
  temperatureF: number;
  noiseLevel: number;
  leftDoorClosed: boolean;
  rightDoorClosed: boolean;
  leftLightOn: boolean;
  rightLightOn: boolean;
  ventSealed: boolean;
  fanOn: boolean;
  musicBoxCharge: number;
  isWindingMusicBox: boolean;
  activeCamera: FnafRoomId;
  audioLureRoom: FnafRoomId | null;
  audioLureTimerSec: number;
  audioLureCooldownSec: number;
  faults: Record<FnafSystemId, boolean>;
  rebootingSystem: FnafSystemId | null;
  rebootProgress: number;
  activeTask: FnafTaskId | null;
  taskProgress: Record<FnafTaskId, number>;
  completedTasksCount: number;
  tokensEarnedInShift: number;
  blackoutPhase: 'none' | 'dark_pause' | 'freddy_song' | 'final_dark';
  blackoutTimerSec: number;
  jumpscareBy: FnafAnimatronicId | null;
  jumpscareTimerSec: number;
  goldenFreddyActive: boolean;
  goldenFreddyTimerSec: number;
  kitchenAudioActive: boolean;
  ventAlertActive: boolean;
  cameraGlitchRooms?: ReadonlyArray<FnafRoomId>;
  cameraGlitchTimerSec?: number;
  animatronics: Record<FnafAnimatronicId, FnafAnimatronicRuntime>;
  lastRadioPing: {
    id: FnafRadioPingId;
    senderName: string;
    text: string;
    seq: number;
  } | null;
}

export interface FnafPlayerLocalGear {
  cctvOpen: boolean;
  terminalOpen: boolean;
  maskOn: boolean;
  selectedCam: FnafRoomId;
}

export interface FnafSavedProgress {
  version: 1;
  unlockedNight: 1 | 2 | 3 | 4 | 5 | 6;
  completedNight6: boolean;
  completedCustom20: boolean;
  tokens: number;
  upgrades: Record<FnafUpgradeId, number>;
  muted: boolean;
  volume: number;
  gentleMode: boolean;
}

export type FnafClientActionKind =
  | 'toggle_left_door'
  | 'toggle_right_door'
  | 'toggle_left_light'
  | 'toggle_right_light'
  | 'toggle_vent_seal'
  | 'toggle_fan'
  | 'set_winding_music_box'
  | 'trigger_audio_lure'
  | 'start_reboot'
  | 'toggle_task'
  | 'select_camera'
  | 'dissipate_golden_freddy'
  | 'send_radio_ping';

export interface FnafCoopMember {
  uid: string;
  name: string;
  maskOn: boolean;
  ready: boolean;
}

export interface FnafCoopInputRecord {
  uid: string;
  actorName: string;
  maskOn: boolean;
  lookingCam: FnafRoomId | '';
  actionSeq: number;
  actionKind: FnafClientActionKind | '';
  actionTarget: string;
  updatedAtMs: number;
}

export interface FnafCoopLobbySummary {
  shiftId: string;
  roomCode: string;
  hostUid: string;
  hostName: string;
  status: FnafShiftStatus | 'closed';
  nightNumber: number;
  isCustomNight: boolean;
  memberUids: string[];
  members: FnafCoopMember[];
  state: FnafShiftState | null;
  updatedAtMs: number;
}
