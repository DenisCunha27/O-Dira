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
  /** Coordenada inicial do recorte no tileset (em tiles). */
  tx: number;
  ty: number;
  /** Largura/altura do recorte no tileset (em tiles). */
  tw: number;
  th: number;
  /** Posição no mapa em coordenadas de tile (canto superior esquerdo). */
  x: number;
  y: number;
  /**
   * Offset vertical (em pixels a partir do topo do prop) usado como base do Y-sorting.
   * Por padrão usa `th * tileSize`.
   */
  sortYOffset?: number;
  /** Caixa de colisão opcional relativa ao canto superior esquerdo do prop (em pixels). */
  collision?: {
    ox: number;
    oy: number;
    w: number;
    h: number;
  };
  /** Sombra suave elíptica desenhada sob o prop. */
  shadow?: boolean;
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
  /** Linhas curtas de diálogo cozy ao interagir (E / Espaço / Enter / clique). */
  dialogue?: string[];
}

export interface MapPortal {
  id: string;
  /** Retângulo do portal em coordenadas de tile. */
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
  /** Posição central em coordenadas de tile. */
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
  /** Posições opcionais (em tiles) para brilho quente de lampiões/lareira. */
  lightSources?: ReadonlyArray<[number, number]>;
  width: number;
  height: number;
  tileSize: number;
  tilesets: MzGridTilesetSpec[];
  /** Camada 0: piso base (grama, terra, pedra, tábuas). */
  ground: Array<Array<TileRef | null>>;
  /** Camada 1: detalhes do chão (flores baixas, pedrinhas, tapetes, janelas). */
  groundDetails: Array<Array<TileRef | null>>;
  /** Camada 2: props e construções ordenados dinamicamente por eixo Y junto ao jogador. */
  propsYSort: MapPropInstance[];
  /** Camada 3: elementos sempre acima do jogador (copas extras, beirais, arcos). */
  overhead: Array<{
    sheet: string;
    tx: number;
    ty: number;
    tw: number;
    th: number;
    x: number;
    y: number;
  }>;
  /** Retângulos sólidos extras em coordenadas de tile (convertidos para px no engine). */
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
  speaker: string;
  face?: MzFacesetRef;
  lines: string[];
  index: number;
}

export type TimeOfDay = 'manha' | 'tarde' | 'noite';

export type ZoomLevel = 1 | 2;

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
