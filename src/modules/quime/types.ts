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

export interface CharacterLayerRecipe {
  enabled: boolean;
  /** 0..5: ajuste de tom de pele (brilho/matiz sutil). */
  skinTone: number;
  eyesStyle: 1 | 2 | 3 | 4;
  eyesHue: number;
  mouthStyle: 1 | 3 | 4;
  hairStyle: 1 | 2 | 3 | 4 | 5;
  hairHue: number;
  clothingStyle: 1 | 2 | 3 | 4 | 5;
  clothingHue: number;
  accessory: 'none' | 'glasses1' | 'glasses2' | 'ribbon' | 'flower' | 'ears';
  accessoryHue: number;
}

export interface MzCharacterRef {
  /** Caminho da folha em public/assets/quime/characters/... */
  path: string;
  /** Índice do personagem (0–7) em folhas 12×8. Ignorado em arquivos `$nome.png` ou receita customizada. */
  index: number;
  /** Quando true, força leitura 3×4 (mesmo comportamento automático de arquivos `$nome.png`). */
  isSingle?: boolean;
  /** Deslocamento de matiz (0–360 graus) aplicado via cache offscreen. */
  hue?: number;
  /** Ajuste opcional de saturação (40–160%, padrão 100). */
  saturation?: number;
  /** Receita opcional em camadas do Generator do RPG Maker MZ (composta em Canvas offscreen). */
  recipe?: CharacterLayerRecipe;
}

export interface MzFacesetRef {
  path: string;
  /** Índice do rosto (0–7) em grade 4×2 de 144×144px. */
  index: number;
  isExpressionSheet?: boolean;
  /** Receita opcional em camadas do Generator do RPG Maker MZ para compor o retrato 144×144px. */
  recipe?: CharacterLayerRecipe;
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
  /** ID do prop físico vinculado (move/apaga junto com o prop no Modo Edição). */
  linkedPropId?: string;
  /** Quando true, não é removida automaticamente mesmo se o tile não tiver prop/detalhe. */
  isInvisibleTrigger?: boolean;
}

export interface CollisionRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MapLightObject {
  id: string;
  /** Coordenada em tiles (suporta frações/pixels livres com Shift). */
  x: number;
  y: number;
  /** Raio da luz em pixels (ex.: 60 a 220). */
  radius: number;
  /** Matiz da luz (0 = âmbar quente padrão; >0 aplica cor customizada). */
  hue?: number;
  /** Intensidade 0.15 a 0.9 (padrão 0.44). */
  intensity?: number;
}

export interface QuimeMapData {
  id: string;
  name: string;
  isIndoor?: boolean;
  /** Legado: lista simples [x, y]. Migrado automaticamente para `lights`. */
  lightSources?: ReadonlyArray<[number, number]>;
  /** Objetos de fonte de luz arrastáveis e configuráveis no mapa. */
  lights?: MapLightObject[];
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
  | 'lights'
  | 'overhead'
  | 'collisions'
  | 'portals';

export type EditorTool = 'select' | 'brush' | 'eraser' | 'eyedropper';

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
  selectedPropId: string | null;
  selectedLightId: string | null;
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
