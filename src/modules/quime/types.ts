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

export type NpcEmoteKind = 'heart' | 'music' | 'exclaim' | 'question' | 'sweat' | 'dots';

export type PortraitMood = 'idle' | 'happy' | 'surprised';

export type MinigameId =
  | 'tictactoe'
  | 'memory'
  | 'minesweeper'
  | 'snake'
  | 'dino'
  | 'chess';

export interface MzCharacterRef {
  /** Caminho da folha em public/assets/quime/characters/... */
  path: string;
  /** Índice do personagem (0–7) em folhas 12×8. Ignorado em arquivos `$nome.png`. */
  index: number;
  /** Quando true, força leitura 3×4 (mesmo comportamento automático de arquivos `$nome.png`). */
  isSingle?: boolean;
  /** Deslocamento de matiz (0–360 graus) aplicado via cache offscreen. */
  hue?: number;
  /** Ajuste opcional de saturação (40–160%, padrão 100). */
  saturation?: number;
}

export interface MzFacesetRef {
  path: string;
  /** Índice do rosto (0–7) em grade 4×2 de 144×144px. */
  index: number;
  /**
   * Em folhas padrão 4×2 do RPG Maker MZ, cada célula é um personagem diferente.
   * Só permita alterar `index` entre falas quando isto for explicitamente `true`.
   */
  isExpressionSheet?: boolean;
}

export interface DialogueLine {
  text: string;
  /** Só usado se a folha do personagem tiver `isExpressionSheet: true`. */
  face?: MzFacesetRef;
  /** Emote pixelado rápido acima da cabeça do NPC ao exibir esta fala. */
  emote?: NpcEmoteKind;
  /** Micro-animação sutil do retrato dentro da caixa de diálogo. */
  mood?: PortraitMood;
}

export type TimeDialoguePool = Partial<Record<TimeOfDay, DialogueLine[]>>;

export interface TileRef {
  sheet: string;
  tx: number;
  ty: number;
  /** Deslocamento opcional de matiz (0–360°) salvo no JSON do mapa. */
  hue?: number;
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
  /** Deslocamento opcional de matiz (0–360°) salvo no JSON do mapa. */
  hue?: number;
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

export interface PlayerAppearance {
  name: string;
  character: MzCharacterRef;
  face?: MzFacesetRef;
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
  /** Quando definido, interagir abre este minigame no Host unificado do Quimê. */
  minigameId?: MinigameId;
  /** Quando true, não é removida automaticamente mesmo se o tile não tiver prop/detalhe. */
  isInvisibleTrigger?: boolean;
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
    hue?: number;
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

export type EditorLayer =
  | 'ground'
  | 'groundDetails'
  | 'propsYSort'
  | 'overhead'
  | 'collisions'
  | 'portals';

export type EditorTool = 'brush' | 'eraser' | 'eyedropper';

export interface TileSelection {
  sheet: string;
  tx: number;
  ty: number;
  tw: number;
  th: number;
  hue?: number;
}

export interface QuimeEditorState {
  active: boolean;
  layer: EditorLayer;
  tool: EditorTool;
  selection: TileSelection;
  placingNpcId: string | null;
}

export interface QuimeProjectSave {
  version: number;
  player: PlayerAppearance;
  maps: Record<string, QuimeMapData>;
  npcAssignments: Record<string, string>;
}

export interface InteractionPrompt {
  kind: 'npc' | 'object' | 'portal' | 'minigame';
  label: string;
  targetId: string;
  minigameId?: MinigameId;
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
