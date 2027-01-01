export type MzTilesetSheetKind = 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'B' | 'C' | 'D' | 'E';

export interface MzGridTilesetSpec {
  id: string;
  kind: 'A5' | 'B' | 'C' | 'D' | 'E';
  path: string;
  cols: number;
  rows: number;
  tileSize: number;
}

/**
 * Estrutura preparada para o parser de autotiles A1–A4.
 */
export interface MzAutotileSpec {
  id: string;
  kind: 'A1' | 'A2' | 'A3' | 'A4';
  path: string;
  tileSize: number;
  animated: boolean;
}

export type Direction = 'down' | 'left' | 'right' | 'up';

export type TimeOfDay = 'manha' | 'tarde' | 'noite';

export type ZoomLevel = 1 | 2;

export type NpcEmoteKind = 'heart' | 'music' | 'exclaim' | 'dots';

export interface MzCharacterRef {
  /** Caminho da folha em public/assets/quime/characters/... */
  path: string;
  /** Índice do personagem (0–7) em folhas 12×8. Ignorado em arquivos `$nome.png`. */
  index: number;
  /** Quando true, força leitura 3×4 (mesmo comportamento automático de arquivos `$nome.png`). */
  isSingle?: boolean;
}

export interface MzFacesetRef {
  path: string;
  /** Índice do rosto (0–7) em grade 4×2 de 144×144px. */
  index: number;
}

export interface DialogueLine {
  text: string;
  /** Permite trocar o faceset/expressão em cada fala. */
  face?: MzFacesetRef;
  /** Emote pixelado rápido acima da cabeça do NPC ao exibir esta fala. */
  emote?: NpcEmoteKind;
}

export type TimeDialoguePool = Partial<Record<TimeOfDay, DialogueLine[]>>;

export interface TileRef {
  /** ID do tileset carregado (ex.: 'Outside_A5', 'Outside_B', 'Outside_C', 'Inside_A5'). */
  sheet: string;
  /** Coluna na grade de 48×48px (0-indexado). */
  tx: number;
  /** Linha na grade de 48×48px (0-indexado). */
  ty: number;
}

export interface MapPropInstance {
  id: string;
  sheet: string;
  tx: number;
  ty: number;
  tw: number;
  th: number;
  x: number;
  y: number;
  sortYOffset?: number;
  collision?: {
    ox: number;
    oy: number;
    w: number;
    h: number;
  };
  shadow?: boolean;
}

export interface WanderBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface MapNpcSpawn {
  id: string;
  name: string;
  character: MzCharacterRef;
  face?: MzFacesetRef;
  /** Posição inicial em pixels (pé do personagem). */
  x: number;
  y: number;
  direction: Direction;
  /** Área retangular (em tiles) para passeio calmo e pausas aleatórias. */
  wanderBounds?: WanderBounds;
  /** Emote exibido rapidamente acima da cabeça ao iniciar conversa. */
  defaultEmote?: NpcEmoteKind;
  /** Resumo curto da personalidade (usado no gancho opcional de Gemma local). */
  personality?: string;
  /** Falas padrão fixas. */
  dialogue?: Array<string | DialogueLine>;
  /** Falas rotativas/contextuais por período do dia (Manhã / Tarde / Noite). */
  dialogueByTime?: TimeDialoguePool;
}

export interface LiteraryCharacterSummary {
  id: string;
  name: string;
  summary: string;
  avatarUrl?: string;
}

export interface MapPortal {
  id: string;
  tx: number;
  ty: number;
  tw: number;
  th: number;
  targetMapId: string;
  targetTx: number;
  targetTy: number;
  targetDirection: Direction;
  label: string;
}

export interface MapInteractable {
  id: string;
  label: string;
  tx: number;
  ty: number;
  radiusPx: number;
  lines: string[];
  speaker?: string;
}

export interface CollisionRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface QuimeMapData {
  id: string;
  name: string;
  isIndoor?: boolean;
  lightSources?: ReadonlyArray<[number, number]>;
  width: number;
  height: number;
  tileSize: number;
  tilesets: MzGridTilesetSpec[];
  ground: Array<Array<TileRef | null>>;
  groundDetails: Array<Array<TileRef | null>>;
  propsYSort: MapPropInstance[];
  overhead: Array<{
    sheet: string;
    tx: number;
    ty: number;
    tw: number;
    th: number;
    x: number;
    y: number;
  }>;
  collisions: Array<{
    tx: number;
    ty: number;
    tw: number;
    th: number;
  }>;
  portals?: MapPortal[];
  interactables?: MapInteractable[];
  playerSpawn: {
    tx: number;
    ty: number;
    direction: Direction;
  };
  npcs: MapNpcSpawn[];
}

export interface InteractionPrompt {
  kind: 'npc' | 'object' | 'portal';
  label: string;
  targetId: string;
}

export interface ActiveDialogueState {
  npcId?: string;
  speaker: string;
  face?: MzFacesetRef;
  fallbackAvatarUrl?: string;
  lines: DialogueLine[];
  index: number;
  sourceBadge?: 'ficha' | 'gemma';
}

export interface QuimeHudState {
  mapId: string;
  mapName: string;
  zoom: ZoomLevel;
  timeOfDay: TimeOfDay;
  playerTileX: number;
  playerTileY: number;
  fps: number;
  showDebugHitboxes: boolean;
  prompt: InteractionPrompt | null;
}
