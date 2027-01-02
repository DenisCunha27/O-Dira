export type MzTilesetSheetKind = 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'B' | 'C' | 'D' | 'E';

export interface MzGridTilesetSpec {
  id: string;
  kind: 'A5' | 'B' | 'C' | 'D' | 'E';
  path: string;
  cols: number;
  rows: number;
  tileSize: number;
}

export interface MzAutotileSpec {
  id: string;
  kind: 'A1' | 'A2' | 'A3' | 'A4';
  path: string;
  tileSize: number;
  animated: boolean;
}

export type Direction = 'down' | 'left' | 'right' | 'up';

export type TimeOfDay = 'manha' | 'tarde' | 'noite';

export type WeatherKind =
  | 'clear'
  | 'cloudy'
  | 'rain'
  | 'storm'
  | 'petals'
  | 'fog'
  | 'snow';

export type ObjectActionKind =
  | 'none'
  | 'wardrobe'
  | 'bed'
  | 'minigame'
  | 'seat'
  | 'jukebox'
  | 'sign';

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

export type GlassesLayerStyle = 'none' | 'glasses1' | 'glasses2' | 'glasses3' | 'glasses4' | 'visor';
export type HatLayerStyle = 'none' | 'ribbon' | 'flower' | 'tiara' | 'witch' | 'beret' | 'headband' | 'cap' | 'crown';
export type EarsLayerStyle = 'none' | 'ears1' | 'ears2' | 'ears3';
export type NeckLayerStyle = 'none' | 'choker' | 'necklace' | 'scarf' | 'bowtie';
export type BackLayerStyle = 'none' | 'cloak1' | 'cloak2' | 'wing1' | 'wing2';
export type DetailLayerStyle = 'none' | 'mark1' | 'mark2' | 'blush';

export type TopSeparateStyle = 0 | 1 | 2 | 3 | 4;
export type BottomSeparateStyle = 0 | 1 | 2 | 3;
export type ShoesSeparateStyle = 0 | 1 | 2 | 3;

/**
 * Receita modular completa do Criador de Personagem (Fase 5A -> preparada p/ sync `avatarRecipe` na Fase 5B).
 * Mantém retrocompatibilidade integral com saves anteriores (`hairStyle`, `accessory`, `accessoryHue`).
 */
export interface CharacterLayerRecipe {
  enabled: boolean;
  /** 0..6: tons de pele (inclui tom místico/menta). */
  skinTone: number;
  /** Olhos (formato 1..6 + cor/hue individual). */
  eyesStyle: 1 | 2 | 3 | 4 | 5 | 6;
  eyesHue: number;
  /** Sobrancelhas / Expressão base. */
  eyebrowsStyle?: 1 | 2 | 3 | 4;
  mouthStyle: 1 | 2 | 3 | 4 | 5;
  /** Cabelo frente/franja (1..8) + trás independente (0 = curto/sem traseiro, 1..8). */
  hairStyle: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  frontHairStyle?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  rearHairStyle?: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  hairHue: number;
  rearHairHue?: number;
  /** Roupas: traje inteiro base MZ (0 = nenhum/separado puro, 1..8) + peças separadas com matiz individual. */
  clothingStyle: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  clothingHue: number;
  topStyle?: TopSeparateStyle;
  topHue?: number;
  bottomStyle?: BottomSeparateStyle;
  bottomHue?: number;
  shoesStyle?: ShoesSeparateStyle;
  shoesHue?: number;
  /** Acessórios independentes com cor/hue por camada. */
  glassesStyle?: GlassesLayerStyle;
  glassesHue?: number;
  hatStyle?: HatLayerStyle;
  hatHue?: number;
  earsStyle?: EarsLayerStyle;
  earsHue?: number;
  neckStyle?: NeckLayerStyle;
  neckHue?: number;
  backStyle?: BackLayerStyle;
  backHue?: number;
  detailStyle?: DetailLayerStyle;
  detailHue?: number;
  /** Campo legado preservado para migração automática sem quebrar saves antigos. */
  accessory?: 'none' | 'glasses1' | 'glasses2' | 'ribbon' | 'flower' | 'ears';
  accessoryHue?: number;
}

export type AvatarRecipe = CharacterLayerRecipe;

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
  /** Receita em camadas composta em Canvas offscreen. */
  recipe?: CharacterLayerRecipe;
}

export interface MzFacesetRef {
  path: string;
  /** Índice do rosto (0–7) em grade 4×2 de 144×144px. */
  index: number;
  isExpressionSheet?: boolean;
  /** Receita em camadas para compor o retrato 144×144px. */
  recipe?: CharacterLayerRecipe;
}

export interface SavedWardrobeLook {
  id: string;
  name: string;
  character: MzCharacterRef;
  face?: MzFacesetRef;
  avatarRecipe?: AvatarRecipe;
}

export interface DialogueLine {
  text: string;
  face?: MzFacesetRef;
  emote?: NpcEmoteKind;
  mood?: PortraitMood;
}

export type TimeDialoguePool = Partial<Record<TimeOfDay, DialogueLine[]>>;

export interface TileRef {
  sheet: string;
  tx: number;
  ty: number;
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
  /** Rotação em graus (0–360°) integrada ao cache offscreen junto com o Hue Shift. */
  rotation?: number;
  /** Descrição opcional vinculada diretamente ao objeto (sincronizada com interactables). */
  description?: string;
  /** Função diegética opcional atribuída ao objeto. */
  objectAction?: ObjectActionKind;
  /** ID do minigame vinculado quando `objectAction === 'minigame'`. */
  minigameId?: MinigameId;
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
  x: number;
  y: number;
  direction: Direction;
  wanderBounds?: WanderBounds;
  defaultEmote?: NpcEmoteKind;
  personality?: string;
  dialogue?: Array<string | DialogueLine>;
  dialogueByTime?: TimeDialoguePool;
}

export interface PlayerAppearance {
  name: string;
  character: MzCharacterRef;
  face?: MzFacesetRef;
  /** Schema limpo preparado para sincronização multiplayer na Fase 5B. */
  avatarRecipe?: AvatarRecipe;
}

export interface LiteraryCharacterSummary {
  id: string;
  name: string;
  summary: string;
  avatarUrl?: string;
  personality?: string;
  appearance?: string;
  voiceTone?: string;
  archetype?: string;
  occupation?: string;
  origin?: string;
  roleplayGreeting?: string;
  roleplayTone?: string;
  relations?: string[];
  loreExcerpt?: string;
}

export interface LiteraryResidentRecord {
  id: string;
  characterId: string;
  mapId: string;
  character: MzCharacterRef;
  face?: MzFacesetRef;
  spawnTx?: number;
  spawnTy?: number;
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
  /** Ação diegética atribuída ao objeto (`wardrobe`, `bed`, `minigame`, `seat`, `jukebox`, `sign`). */
  objectAction?: ObjectActionKind;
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
  x: number;
  y: number;
  radius: number;
  hue?: number;
  intensity?: number;
}

export interface QuimeMapData {
  id: string;
  /** Alias explícito de sincronização p/ Fase 5B (`mapId === id`). */
  mapId?: string;
  /** UID do dono do lote/casa individual na Fase 5B (`null` para mapas públicos/molde). */
  ownerUid?: string | null;
  /** Clima padrão sugerido para mapas externos. */
  weather?: WeatherKind;
  name: string;
  isIndoor?: boolean;
  lightSources?: ReadonlyArray<[number, number]>;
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
  /** Schema preparado p/ sincronização multiplayer (Fase 5B). */
  ownerUid?: string | null;
  mapId?: string;
  weather?: WeatherKind;
  timeOfDay?: TimeOfDay;
  avatarRecipe?: AvatarRecipe;
  savedLooks?: SavedWardrobeLook[];
  player: PlayerAppearance;
  maps: Record<string, QuimeMapData>;
  npcAssignments: Record<string, string>;
  /** Moradores trazidos diretamente das fichas do módulo Literário por mapa. */
  literaryResidents?: LiteraryResidentRecord[];
}

export interface InteractionPrompt {
  kind: 'npc' | 'object' | 'portal' | 'minigame' | 'action';
  label: string;
  targetId: string;
  stationId?: string;
  objectAction?: ObjectActionKind;
  minigameId?: MinigameId;
}

export interface DialogueHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ActiveDialogueState {
  npcId?: string;
  speaker: string;
  face?: MzFacesetRef;
  fallbackAvatarUrl?: string;
  lines: DialogueLine[];
  index: number;
  sourceBadge?: 'ficha' | 'ia' | 'gemma';
  isLoadingAi?: boolean;
  canReply?: boolean;
  history?: DialogueHistoryTurn[];
}

export const QUIME_ADMIN_EMAIL = 'orlandocunhagraf@gmail.com';
export const PROXIMITY_CHAT_RADIUS_PX = 260;

export interface LocalPlayerPose {
  mapId: string;
  x: number;
  y: number;
  direction: Direction;
  isMoving: boolean;
  isSitting: boolean;
}

export interface RemotePlayerSnapshot {
  uid: string;
  displayName: string;
  mapId: string;
  x: number;
  y: number;
  direction: Direction;
  isMoving: boolean;
  isSitting: boolean;
  character: MzCharacterRef;
  emote: NpcEmoteKind | null;
  bubbleText: string;
  bubbleId: string;
  updatedAtMs: number;
}

export interface QuimeHouseRecord {
  ownerUid: string;
  ownerName: string;
  lotIndex: number;
  roofHue: number;
  map: QuimeMapData;
  updatedAtMs: number;
}

export interface QuimeHudState {
  mapId: string;
  mapName: string;
  isIndoor: boolean;
  zoom: ZoomLevel;
  timeOfDay: TimeOfDay;
  weather: WeatherKind;
  jukeboxPlaying: boolean;
  isSeated: boolean;
  playerTileX: number;
  playerTileY: number;
  fps: number;
  showDebugHitboxes: boolean;
  prompt: InteractionPrompt | null;
  onlinePlayersInMap?: number;
}
