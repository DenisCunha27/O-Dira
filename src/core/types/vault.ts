export type EntityType =
  | 'mundo'
  | 'personagem'
  | 'historia'
  | 'lugar'
  | 'faccao'
  | 'artefato'
  | 'diario'
  | 'nota';

export type EditorialStatus = 'rascunho' | 'revisao' | 'canonico' | 'arquivado';

export type EditorMode = 'documento' | 'outliner';

export type BlockType =
  | 'paragraph'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'bullet'
  | 'numbered'
  | 'task'
  | 'quote'
  | 'callout'
  | 'code'
  | 'divider'
  | 'page_break'
  | 'table';

export interface NoteBlock {
  id: string;
  type: BlockType;
  content: string;
  html?: string;
  align?: 'left' | 'center' | 'right';
  indent: number;
  checked?: boolean;
  collapsed?: boolean;
  language?: string;
  tableData?: string[][];
}

export interface NoteSnapshot {
  id: string;
  savedAt: string;
  label: string;
  title: string;
  summary: string;
  blocks: NoteBlock[];
}

export interface NoteProperties {
  status: EditorialStatus;
  mundoNome?: string;
  era?: string;
  ano?: number | null;
  importancia?: number; // 1..5
  papel?: string;
  linhagem?: string;
  localizacao?: string;
  custom: Record<string, string | number | boolean>;
}

export interface FreeformCard {
  id: string;
  kind: 'heading' | 'text' | 'card' | 'quote' | 'checklist' | 'image' | 'divider';
  title?: string;
  content: string;
  bgColor?: string;
  accentColor?: string;
  textColor?: string;
  align?: 'left' | 'center' | 'right';
  span?: 1 | 2;
  fontSize?: 'sm' | 'md' | 'lg' | 'xl';
  imageUrl?: string;
  items?: Array<{ id: string; text: string; checked: boolean }>;
}

export interface CharacterTopic {
  id: string;
  title: string;
  icon?: string;
  color?: string;
  collapsed?: boolean;
  content: string;
  fields?: Array<{ id: string; label: string; value: string }>;
}

export interface WorldLocation {
  id: string;
  universeId: string;
  name: string;
  region: string;
  kind: string;
  climate?: string;
  population?: string;
  government?: string;
  summary: string;
  lore: string;
  coverImage?: string;
  parentLocationId?: string | null;
  linkedMapId?: string;
  linkedNoteIds: string[];
  tags: string[];
  folder?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CharacterAbilityItem {
  id: string;
  name: string;
  category: string;
  level: string;
  cost?: string;
  description: string;
}

export interface CharacterRelationItem {
  id: string;
  targetNoteId: string;
  targetName: string;
  kind: string;
  affinity: number; // -100..100
  notes: string;
  boardX?: number;
  boardY?: number;
}

export interface CharacterVisualLink {
  id: string;
  source: 'avatar' | '3d' | 'galeria' | 'moodboard';
  sourceId: string;
  label: string;
  imageUrl: string;
  isPrimary?: boolean;
}

export type CharacterChatModelId = 'gemma-3-27b-it' | 'gemini-2.5-flash';

export interface CharacterChatMessage {
  id: string;
  role: 'user' | 'model';
  swipes: string[];
  activeSwipeIndex: number;
  modelUsed?: CharacterChatModelId;
  createdAt: string;
}

export interface CharacterChatSession {
  id: string;
  characterNoteId: string;
  scenario: string;
  model: CharacterChatModelId;
  messages: CharacterChatMessage[];
  updatedAt: string;
}

export interface CharacterProfileData {
  fullName?: string;
  aliases?: string;
  age?: string;
  species?: string;
  origin?: string;
  occupation?: string;
  status?: string;
  appearance?: string;
  archetype?: string;
  personality?: string;
  desire?: string;
  fear?: string;
  flaw?: string;
  internalArc?: string;
  externalArc?: string;
  voiceTone?: string;
  mbti?: string;
  zodiac?: string;
  zodiacBibleEntryId?: string;
  powerSource?: string;
  combatStyle?: string;
  weaknesses?: string;
  equipment?: string;
  abilities?: CharacterAbilityItem[];
  relations?: CharacterRelationItem[];
  visualLinks?: CharacterVisualLink[];
  roleplayGreeting?: string;
  roleplayTone?: string;
  roleplayExamples?: string;
  roleplayGuidelines?: string;
  quime?: CharacterQuimeConfig;
}

export interface VaultNote {
  id: string;
  universeId: string;
  title: string;
  aliases: string[];
  type: EntityType;
  supertags: string[];
  summary: string;
  coverImage?: string;
  editorMode: EditorMode;
  blocks: NoteBlock[];
  docComments?: DocComment[];
  properties: NoteProperties;
  pinned?: boolean;
  folderId?: string;
  sortOrder?: number;
  journalDate?: string;
  noteStyle?: 'prosa' | 'livre';
  freeformBg?: string;
  freeformFont?: 'sans' | 'serif' | 'display' | 'mono';
  freeformCards?: FreeformCard[];
  characterTopics?: CharacterTopic[];
  characterProfile?: CharacterProfileData;
  characterChats?: CharacterChatSession[];
  avatarId?: string;
  customAvatarUrl?: string;
  snapshots: NoteSnapshot[];
  createdAt: string;
  updatedAt: string;
}

export interface VaultFolder {
  id: string;
  universeId: string;
  name: string;
  parentId?: string | null;
  color?: string;
  order: number;
  createdAt: string;
}

export interface TimelineEra {
  id: string;
  name: string;
  startYear: number;
  endYear: number;
  suffix: string;
  color: string;
  description: string;
}

export type TimelineCategory =
  | 'politica'
  | 'guerra'
  | 'descoberta'
  | 'biografia'
  | 'catastrofe'
  | 'historia';

export interface TimelineEvent {
  id: string;
  universeId: string;
  title: string;
  year: number;
  endYear?: number | null;
  dateLabel: string;
  eraId: string;
  track: string;
  category: TimelineCategory;
  importance: number;
  description: string;
  linkedNoteIds: string[];
}

export type MapPinCategory =
  | 'capital'
  | 'cidade'
  | 'vila'
  | 'templo'
  | 'porto'
  | 'ruina'
  | 'fortaleza'
  | 'portal'
  | 'santuario'
  | 'natureza'
  | 'batalha';

export interface MapPin {
  id: string;
  label: string;
  x: number;
  y: number;
  category: MapPinCategory;
  color?: string;
  layerId?: string;
  region: string;
  description: string;
  linkedNoteId?: string;
  linkedLocationId?: string;
  linkedBibleEntryId?: string;
  childMapId?: string;
  linkedImageUrl?: string;
  linkedGalleryItemId?: string;
}

export interface MapRoute {
  id: string;
  name: string;
  kind: 'maritima' | 'terrestre' | 'fronteira';
  layerId?: string;
  points: Array<{ x: number; y: number }>;
}

export interface MapCustomLayer {
  id: string;
  name: string;
  kind: 'borders' | 'routes' | 'biomes' | 'hidden' | 'custom';
  visible: boolean;
  color: string;
}

export type MapPreset = 'blank' | 'archipelago' | 'citadel' | 'continent' | 'custom';
export type MapPalette = 'nautico' | 'pergaminho' | 'botanico' | 'noturno';
export type MapTerrainKind =
  | 'terra'
  | 'planalto'
  | 'floresta'
  | 'deserto'
  | 'neve'
  | 'agua'
  | 'rio'
  | 'estrada'
  | 'fronteira';

export interface MapShape {
  id: string;
  kind: MapTerrainKind;
  points: Array<{ x: number; y: number }>;
  closed: boolean;
  strokeWidth?: number;
}

export type MapStampKind =
  | 'montanha'
  | 'pico'
  | 'floresta'
  | 'cidade'
  | 'castelo'
  | 'porto'
  | 'farol'
  | 'ruina'
  | 'vulcao'
  | 'navio'
  | 'estrela';

export interface MapStamp {
  id: string;
  kind: MapStampKind;
  x: number;
  y: number;
  size: 'sm' | 'md' | 'lg';
}

export interface MapTextLabel {
  id: string;
  text: string;
  x: number;
  y: number;
  size: 'sm' | 'md' | 'lg';
  italic?: boolean;
}

export interface MapDrawing {
  palette?: MapPalette;
  shapes: MapShape[];
  stamps: MapStamp[];
  labels: MapTextLabel[];
}

export interface WorldMap {
  id: string;
  universeId: string;
  parentMapId?: string | null;
  name: string;
  subtitle: string;
  preset: MapPreset;
  imageUrl?: string;
  drawing?: MapDrawing;
  scaleUnit: string;
  scaleFactor: number;
  customLayers?: MapCustomLayer[];
  pins: MapPin[];
  routes: MapRoute[];
  createdAt: string;
}

export type LifeStatus = 'vivo' | 'falecido' | 'desconhecido';

export interface GenealogyMember {
  id: string;
  name: string;
  epithet: string;
  house: string;
  birthYear: string;
  deathYear: string;
  status: LifeStatus;
  generation: number;
  x: number;
  y: number;
  color: string;
  notes: string;
  portraitUrl?: string;
  linkedNoteId?: string;
}

export type RelationKind = 'filiacao' | 'uniao' | 'adocao' | 'alianca';

export interface GenealogyRelation {
  id: string;
  fromId: string;
  toId: string;
  kind: RelationKind;
  label?: string;
}

export interface GenealogyTree {
  id: string;
  universeId: string;
  name: string;
  description: string;
  members: GenealogyMember[];
  relations: GenealogyRelation[];
}

export type StickyTone = 'ivory' | 'ice' | 'sage' | 'ochre' | 'rose';
export type BoardItemKind = 'sticky' | 'note' | 'shape' | 'text' | 'frame';

export interface BoardItem {
  id: string;
  kind: BoardItemKind;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  title?: string;
  tone?: StickyTone;
  shapeType?: 'rect' | 'ellipse';
  linkedNoteId?: string;
}

export interface BoardConnector {
  id: string;
  fromId: string;
  toId: string;
  label?: string;
  dashed?: boolean;
}

export interface BoardStroke {
  id: string;
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
}

export interface Whiteboard {
  id: string;
  universeId: string;
  name: string;
  description: string;
  items: BoardItem[];
  connectors: BoardConnector[];
  strokes: BoardStroke[];
  updatedAt: string;
}

// --- O-Dirã: Módulos das Artes ---

export type ArtModuleId =
  | 'base'
  | 'visual'
  | 'literario'
  | 'musico'
  | 'casual'
  | 'pontual';

export type WorkspaceKind =
  | ArtModuleId
  | 'universo'
  | 'arquivo'
  | 'calendario'
  | 'arte';

export type LegacyWorkspaceKind =
  | WorkspaceKind
  | 'cinematico'
  | 'biblioteca'
  | 'galeria'
  | 'estudio'
  | 'figcraft'
  | 'cofre_senhas'
  | 'programacao'
  | 'gerenciador'
  | 'arkanyamon';

export type ArchiveSection = 'arq_inicio' | 'arq_biblioteca' | 'arq_museu';
export type WorldBuildingSubTab = 'biblia' | 'personagens' | 'dicionario' | 'mapas' | 'cronologia';
export type StudySubTab = 'horarios' | 'professores' | 'materiais' | 'lousa';

export type VisualSubTool = 'inicio' | 'galeria' | 'moodboard' | 'novo' | 'edicao' | '3d' | 'video';
export type LiterarySubTool =
  | 'inicio'
  | 'biblioteca'
  | 'documentos'
  | 'notas_rapidas'
  | 'mapa_mental'
  | 'worldbuilding'
  | 'personagens';
export type MusicSubTool = 'inicio' | 'estudio' | 'audio' | 'banco_sfx' | 'albuns' | 'sfx_pasta';
export type CasualGameId =
  | 'arkanyamon'
  | 'fogo_agua'
  | 'vizinho'
  | 'pocket_monsters'
  | 'xadrez'
  | 'snake'
  | 'dino'
  | 'velha'
  | 'memoria'
  | 'fnaf1'
  | 'campo_minado'
  | 'fnf'
  | 'soul_battle';

// --- Visual Module (Galeria, MoodBoard Milanote, Novo Px/Vetor/Personagem, Edição, 3D) ---

export type MoodCardKind =
  | 'note'
  | 'column'
  | 'image'
  | 'link'
  | 'todo'
  | 'board'
  | 'heading'
  | 'color'
  | 'tree';

export interface MoodTreeNode {
  id: string;
  parentId: string | null;
  label: string;
  subtitle?: string;
  color?: string;
  collapsed?: boolean;
  order?: number;
}

export interface MoodCard {
  id: string;
  kind: MoodCardKind;
  columnId?: string | null;
  x: number;
  y: number;
  width: number;
  height?: number;
  title: string;
  content: string;
  color: string;
  imageUrl?: string;
  linkUrl?: string;
  todos?: Array<{ id: string; text: string; done: boolean }>;
  nestedBoardId?: string;
  linkedModule?: ArtModuleId;
  linkedTargetId?: string;
  order?: number;
  collapsed?: boolean;
  tableData?: { headers: string[]; rows: string[][] };
  treeData?: { nodes: MoodTreeNode[]; migratedFrom?: string };
}

export type MoodCardSide = 'top' | 'right' | 'bottom' | 'left';

export interface MoodConnector {
  id: string;
  fromId: string;
  toId: string;
  fromSide?: MoodCardSide;
  toSide?: MoodCardSide;
  label?: string;
  color?: string;
  dashed?: boolean;
  curve?: 'curved' | 'straight';
  arrowEnd?: boolean;
  arrowBoth?: boolean;
}

export interface MoodBoardSection {
  id: string;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

export interface MoodBoard {
  id: string;
  name: string;
  description?: string;
  parentBoardId?: string | null;
  cards: MoodCard[];
  connectors: MoodConnector[];
  strokes: BoardStroke[];
  frames?: MoodBoardSection[];
  updatedAt: string;
}

export interface VisualRecentFile {
  id: string;
  tool: Exclude<VisualSubTool, 'inicio'> | 'personagem';
  targetId: string;
  title: string;
  mimeType?: string;
  thumbUrl?: string;
  openedAt: string;
}

export type KritaBrushPresetId =
  | 'hard_round'
  | 'airbrush_soft'
  | 'ink_pen'
  | 'pencil_grain'
  | 'marker_flat'
  | 'watercolor_wet'
  | 'oil_impasto'
  | 'charcoal_rough'
  | 'pastel_chalk'
  | 'calligraphy_nib'
  | 'pixel_crisp'
  | 'scatter_stars'
  | 'glow_fx'
  | 'smudge';

export interface VisualPaintLayer {
  id: string;
  name: string;
  visible: boolean;
  locked?: boolean;
  alphaLocked?: boolean;
  opacity: number;
  blendMode?: GlobalCompositeOperation;
  isGroup?: boolean;
  groupId?: string | null;
  collapsed?: boolean;
  rasterDataUrl?: string;
  strokes: Array<{
    id: string;
    tool: 'brush' | 'eraser' | 'line' | 'rect' | 'circle' | 'smudge';
    brushPreset?: KritaBrushPresetId;
    color: string;
    size: number;
    opacity: number;
    alphaLocked?: boolean;
    hardness?: number;
    flow?: number;
    spacing?: number;
    taper?: boolean;
    mirrorMode?: 'none' | 'x' | 'y' | 'radial4';
    points: Array<{ x: number; y: number; t?: number }>;
  }>;
}

export interface VisualPaintProject {
  id: string;
  name: string;
  mode: 'pixel' | 'vector';
  width: number;
  height: number;
  bgColor: string;
  layers: VisualPaintLayer[];
  vectorShapes: StudioVectorShape[];
  previewDataUrl?: string;
  updatedAt: string;
}

export interface MannequinFingerCurl {
  polegar: number; // 0..90 deg
  indicador: number;
  medio: number;
  anelar: number;
  minimo: number;
}

export interface MannequinDeform {
  height: number;
  headWidth: number;
  headHeight: number;
  shoulders: number;
  torsoWidth: number;
  torsoLength: number;
  waist: number;
  armsThickness: number;
  armsLength: number;
  hips: number;
  legsThickness: number;
  legsLength: number;
}

export interface Scene3DModelInstance {
  id: string;
  name: string;
  kind: 'mannequin' | 'box' | 'sphere' | 'cylinder' | 'cone' | 'torus' | 'sword' | 'external';
  position: [number, number, number];
  rotation: [number, number, number]; // radians
  scale: [number, number, number];
  color: string;
  mass?: {
    torso: number; // 0.6..1.6
    shoulders: number;
    arms: number;
    legs: number;
    hips: number;
    head: number;
  };
  deform?: MannequinDeform;
  showFacePoints?: boolean;
  joints?: Record<string, [number, number, number]>; // Euler XYZ radians for neck, spine, shoulders, elbows, wrists, hips, knees, ankles
  leftFingers?: MannequinFingerCurl;
  rightFingers?: MannequinFingerCurl;
  garmentTop?: 'nenhum' | 'camiseta' | 'jaqueta' | 'capa';
  garmentBottom?: 'nenhum' | 'calca' | 'saia' | 'vestido';
  garmentColor?: string;
  garmentSecondaryColor?: string;
  expression?: 'neutro' | 'feliz' | 'serio' | 'surpreso' | 'triste' | 'raiva';
  clothPhysics?: boolean;
  usdzPreset?: 'procedural';
  externalFormat?: 'obj' | 'gltf' | 'glb';
  externalBlobId?: string;
  externalText?: string;
}

export interface Scene3DData {
  id: string;
  name: string;
  bgColor: string;
  lightAzimuth: number;
  lightElevation: number;
  lightIntensity: number;
  keyLightTemp?: number; // Kelvin 2500..10000
  fillLightIntensity?: number;
  fillLightTemp?: number;
  rimLightIntensity?: number;
  rimLightTemp?: number;
  cameraFov?: number;
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  models: Scene3DModelInstance[];
  previewDataUrl?: string;
  updatedAt: string;
}

export interface VisualWorkspaceData {
  activeTool: VisualSubTool;
  recentFiles: VisualRecentFile[];
  moodboards: MoodBoard[];
  activeMoodboardId: string;
  paintProjects: VisualPaintProject[];
  activePaintProjectId: string;
  scenes3d: Scene3DData[];
  activeScene3dId: string;
}

// --- Pontual / Calendário ---

export type CalendarEventCategory =
  | 'evento'
  | 'aula'
  | 'prova'
  | 'trabalho'
  | 'entrega'
  | 'pessoal'
  | 'feriado';

export interface CalendarEvent {
  id: string;
  title: string;
  date: string;
  endDate?: string;
  allDay: boolean;
  startTime?: string;
  endTime?: string;
  color: string;
  category: CalendarEventCategory;
  location?: string;
  subject?: string;
  professorId?: string;
  sticker?: string;
  notes?: string;
}

export interface CalendarTodoSubtask {
  id: string;
  text: string;
  done: boolean;
}

export interface CalendarTodo {
  id: string;
  text: string;
  checked: boolean;
  dueDate?: string;
  dueTime?: string;
  priority: 'alta' | 'media' | 'baixa';
  subject?: string;
  professorId?: string;
  showOnCalendar?: boolean;
  notes?: string;
  subtasks?: CalendarTodoSubtask[];
  pomodoroSessions?: number;
  createdAt: string;
}

export type TimetableWeekday = 'seg' | 'ter' | 'qua' | 'qui' | 'sex';

export interface TimetableSlot {
  id: string;
  start: string;
  end: string;
  label?: string;
  isBreak?: boolean;
}

export interface TimetableEntry {
  id: string;
  day: TimetableWeekday;
  slotId: string;
  subject: string;
  room?: string;
  professorId?: string;
  color: string;
  notes?: string;
}

export interface EvalMethod {
  id: string;
  name: string;
  weight: number;
  frequency?: string;
  notes?: string;
}

export interface ProfessorProfile {
  id: string;
  name: string;
  subject: string;
  nickname?: string;
  avatarColor: string;
  avatarUrl?: string;
  email?: string;
  room?: string;
  officeHours?: string;
  workloadChance: number;
  strictness: number;
  attendanceStrictness: number;
  evalMethods: EvalMethod[];
  personality: string;
  likes: string;
  dislikes: string;
  catchphrase?: string;
  notes: string;
  customFields: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export type StudyDocStatus = 'em_andamento' | 'revisar' | 'dominado';

export interface StudyDocument {
  id: string;
  title: string;
  subject: string;
  professorId?: string;
  date: string;
  summary: string;
  coverColor: string;
  coverImage?: string;
  icon?: string;
  tags: string[];
  status: StudyDocStatus;
  pinned?: boolean;
  blocks: NoteBlock[];
  createdAt: string;
  updatedAt: string;
}

export interface BlackboardPhoto {
  id: string;
  title?: string;
  caption?: string;
  subject: string;
  date: string;
  notes?: string;
  blobId?: string;
  thumbDataUrl?: string;
  createdAt: string;
}

export interface StudyAiFlashcard {
  id: string;
  subject: string;
  sourceTitle: string;
  front: string;
  back: string;
  hint?: string;
  isAi?: boolean;
  updatedAt?: string;
}

export interface CalendarWorkspaceData {
  events: CalendarEvent[];
  todos: CalendarTodo[];
  timeSlots: TimetableSlot[];
  timetable: TimetableEntry[];
  professors: ProfessorProfile[];
  studyDocs: StudyDocument[];
  blackboardPhotos?: BlackboardPhoto[];
  aiFlashcards?: StudyAiFlashcard[];
  firstDayOfWeek: 0 | 1;
}

export type CalendarSection =
  | 'cal_inicio'
  | 'cal_agenda'
  | 'cal_tarefas'
  | 'cal_estudos'
  | 'cal_horarios'
  | 'cal_professores';

// --- Biblioteca (PdfCraft + EPUB / TXT / MD) ---

export type LibraryFileFormat = 'pdf' | 'epub' | 'txt' | 'md';
export type LibraryReadStatus = 'quero_ler' | 'lendo' | 'lido';
export type LibraryReaderTheme = 'escuro' | 'invertido' | 'sepia' | 'original' | 'oled';
export type LibraryPdfViewMode = 'single' | 'scroll' | 'spread';

export interface PdfOverlayItem {
  id: string;
  page: number;
  kind: 'text' | 'highlight' | 'redact' | 'ink' | 'stamp' | 'rect';
  x: number;
  y: number;
  width?: number;
  height?: number;
  text?: string;
  color: string;
  fontSize?: number;
  opacity?: number;
  strokeWidth?: number;
  points?: Array<{ x: number; y: number }>;
}

export interface LibraryBookmark {
  id: string;
  unit: number;
  label: string;
  color?: string;
  createdAt: string;
}

export interface LibraryAnnotation {
  id: string;
  unit: number;
  quote?: string;
  note: string;
  color: string;
  createdAt: string;
}

export interface LibraryBookshelf {
  id: string;
  name: string;
  woodTone?: 'carvalho' | 'nogueira' | 'ardosia' | 'ebano';
  description?: string;
  createdAt: string;
}

export interface LibraryBook {
  id: string;
  blobId?: string;
  driveFileId?: string;
  cloudChunkCount?: number;
  cloudSyncedAt?: string;
  shelfId?: string | null;
  convertedFrom?: string;
  title: string;
  author: string;
  format: LibraryFileFormat;
  fileName: string;
  fileSize: number;
  coverDataUrl?: string;
  coverColor: string;
  totalUnits: number;
  currentUnit: number;
  status: LibraryReadStatus;
  collection: string;
  tags: string[];
  favorite?: boolean;
  bookmarks: LibraryBookmark[];
  annotations: LibraryAnnotation[];
  pdfOverlays?: PdfOverlayItem[];
  inlineText?: string;
  addedAt: string;
  lastReadAt?: string;
}

export interface LibraryWorkspaceData {
  books: LibraryBook[];
  shelves?: LibraryBookshelf[];
  collections: string[];
  readerTheme: LibraryReaderTheme;
  readerFontSize: number;
  readerFontFamily?: 'serif' | 'sans' | 'mono';
  readerLineHeight?: number;
  pdfViewMode?: LibraryPdfViewMode;
  mindMaps?: MoodBoard[];
  activeMindMapId?: string;
}

// --- Estúdio (PhotoCraft + VectorCraft + SoundCraft + FilmCraft + EffectCraft + AniCraft) ---

export type StudioTab = 'inicio' | 'photo' | 'vector' | 'sound' | 'film';
export type StudioAspectPreset = '1:1' | '9:16' | '16:9' | '4:5' | 'A4';

export interface StudioPhotoAdjustments {
  brightness: number;
  contrast: number;
  saturate: number;
  hue: number;
  blur: number;
  sepia: number;
  grayscale: number;
  vignette: number;
  rotate: number;
  flipH: boolean;
  flipV: boolean;
  zoom?: number;
  panX?: number;
  panY?: number;
}

export interface StudioPhotoOverlay {
  id: string;
  text: string;
  x: number;
  y: number;
  size: number;
  color: string;
  weight: number;
}

export interface StudioPhotoStroke {
  id: string;
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
}

export type StudioVectorKind =
  | 'rect'
  | 'ellipse'
  | 'star'
  | 'polygon'
  | 'line'
  | 'path'
  | 'text';

export interface StudioVectorShape {
  id: string;
  name: string;
  kind: StudioVectorKind;
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  stroke: string;
  strokeWidth: number;
  radius?: number;
  opacity: number;
  rotation: number;
  points?: Array<{ x: number; y: number }>;
  text?: string;
  fontSize?: number;
  fontWeight?: number;
  sides?: number;
  innerRadius?: number;
  visible?: boolean;
  locked?: boolean;
  closed?: boolean;
  smooth?: boolean;
  dash?: 'solid' | 'dashed' | 'dotted';
}

export interface StudioAudioTrackMeta {
  id: string;
  name: string;
  blobId?: string;
  duration: number;
  trimStart: number;
  trimEnd: number;
  gain: number;
  fadeIn: number;
  fadeOut: number;
  speed: number;
  eqLow: number;
  eqMid: number;
  eqHigh: number;
  loop: boolean;
}

export type StudioFilmFilter = 'none' | 'bw' | 'warm' | 'cool' | 'cinematic' | 'vhs' | 'glitch' | 'neon';
export type StudioFilmTransition = 'none' | 'fade' | 'dissolve' | 'slide';

export type StudioKeyframeEasing = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out';
export type StudioSubtitleStyle = 'classic' | 'outline' | 'box' | 'highlight';
export type StudioColorLut = 'none' | 'cinema' | 'noir' | 'warm' | 'cyber';

export interface StudioFilmKeyframe {
  timeOffset: number; // 0..1 normalized within clip
  x: number; // -50..50 %
  y: number; // -50..50 %
  scale: number; // 0.3..2.5
  rotation: number; // -180..180 deg
  opacity: number; // 0..1
  easing?: StudioKeyframeEasing;
  anchorX?: number; // 0..100 %
  anchorY?: number; // 0..100 %
}

export interface StudioFilmClip {
  id: string;
  name: string;
  kind: 'video' | 'image' | 'title';
  blobId?: string;
  thumbUrl?: string;
  duration: number;
  trimStart: number;
  trimEnd: number;
  text?: string;
  textColor?: string;
  bgColor?: string;
  filter: StudioFilmFilter;
  speed: number;
  volume?: number;
  muted?: boolean;
  brightness?: number;
  contrast?: number;
  saturate?: number;
  opacity?: number;
  scale?: number;
  rotation?: number;
  anchorX?: number;
  anchorY?: number;
  fit?: 'cover' | 'contain';
  transition?: StudioFilmTransition;
  transitionDuration?: number;
  caption?: string;
  captionPos?: 'top' | 'center' | 'bottom';
  captionStyle?: StudioSubtitleStyle;
  fontSize?: number;
  effectVfx?: 'none' | 'particles' | 'shake' | 'vignette_pulse' | 'chroma' | 'rain';
  vfxVignette?: number; // 0..100
  vfxChroma?: number; // 0..100
  vfxBlur?: number; // 0..20 px
  vfxGrain?: number; // 0..100
  vfxLut?: StudioColorLut;
  keyframes?: StudioFilmKeyframe[];
}

export interface StudioProject {
  id: string;
  name: string;
  aspect: StudioAspectPreset;
  width: number;
  height: number;
  activeTab: StudioTab;
  bgColor: string;
  photoBlobId?: string;
  photoPreviewUrl?: string;
  photoAdjust: StudioPhotoAdjustments;
  photoOverlays: StudioPhotoOverlay[];
  photoStrokes: StudioPhotoStroke[];
  vectorShapes: StudioVectorShape[];
  vectorSwatches: string[];
  audioTrack?: StudioAudioTrackMeta;
  filmClips: StudioFilmClip[];
  filmAudioBlobId?: string;
  filmAudioName?: string;
  filmTitleOverlay?: string;
  updatedAt: string;
}

export interface StudioWorkspaceData {
  projects: StudioProject[];
  activeProjectId: string;
}

// --- Músico (Álbuns Vinil, Playlists Spotify-style, Pastas SFX c/ Ícones, DB Online, Spotify/YT) ---

export type SfxIconId =
  | 'explosion'
  | 'sword'
  | 'spark'
  | 'wind'
  | 'footstep'
  | 'water'
  | 'fire'
  | 'thunder'
  | 'bell'
  | 'magic'
  | 'laser'
  | 'click'
  | 'heart'
  | 'skull'
  | 'music';

export interface MusicTrack {
  id: string;
  albumId: string;
  title: string;
  artist: string;
  duration: number;
  blobId?: string;
  driveFileId?: string;
  bpm?: number;
  source: 'estudio' | 'upload' | 'synth' | 'youtube_music';
  externalUrl?: string;
  addedAt: string;
}

export interface MusicAlbum {
  id: string;
  title: string;
  artist: string;
  vinylColor: string;
  labelColor: string;
  coverUrl?: string;
  year: string;
  genre: string;
  trackIds: string[];
  createdAt: string;
}

export interface SfxFolder {
  id: string;
  name: string;
  parentId: string | null;
  color: string;
  createdAt: string;
}

export interface SfxAudioItem {
  id: string;
  name: string;
  folderId: string | null;
  iconId: SfxIconId;
  color: string;
  blobId?: string;
  driveFileId?: string;
  duration: number;
  source: 'estudio' | 'banco_online' | 'upload' | 'synth';
  category: string;
  waveformBars?: number[];
  createdAt: string;
}

export interface MusicPlaylist {
  id: string;
  name: string;
  description?: string;
  trackIds: string[];
  createdAt: string;
}

export interface MusicWorkspaceData {
  albums: MusicAlbum[];
  tracks: MusicTrack[];
  playlists: MusicPlaylist[];
  sfxFolders: SfxFolder[];
  sfxItems: SfxAudioItem[];
  activePlayerTrackId?: string | null;
}

// --- Casual Games ---

export interface CasualGameSaves {
  fireWaterStars?: Record<number, number>;
  fnafUcnBestPoints?: number;
  fnafCustomPizzeria?: Record<string, unknown> | null;
  fnafPizzeriaDecor?: Array<Record<string, unknown>>;
  fnafProgression?: Record<string, unknown> | null;
  fnfCustomCharts?: Array<Record<string, unknown>>;
  minesweeperRecords?: Record<string, number | null>;
  updatedAt?: string;
}

export interface CasualWorkspaceData {
  highScores: {
    snake: number;
    dino: number;
    memoryBestMoves: number;
    chessWins: number;
    tttWins: number;
    fnafNightsCleared?: number;
    fnafBestCustomTotal?: number;
    minesweeperIniciante?: number | null;
    minesweeperIntermediario?: number | null;
    minesweeperExperiente?: number | null;
    fireWaterLevelsCleared?: number;
    neighborShiftsCleared?: number;
    pocketDexCaught?: number;
    fnfBestScore?: number;
    soulBattleWins?: number;
  };
  unlockedDinoSkins: string[];
  selectedDinoSkin: string;
  quime?: QuimeSaveData;
  gameSaves?: CasualGameSaves;
}

export interface QuimeAvatarConfig {
  trainerName: string;
  skinTone: string;
  hairStyle: 'spiky' | 'bob' | 'long' | 'cap' | 'ponytail';
  hairColor: string;
  shirtColor: string;
  pantsColor: string;
  accentColor: string;
  outfitStyle?: 'casual' | 'jacket' | 'coat' | 'hoodie' | 'vest';
  hatStyle?: 'none' | 'cap' | 'beanie' | 'headband' | 'crown' | 'cat_ears';
  glassesStyle?: 'none' | 'round' | 'shades' | 'visor';
  shoeColor?: string;
}

export interface QuimeNpcMemorySave {
  npcId: string;
  shortMemories: string[];
  longSummary: string;
  affinity: number;
}

export interface QuimePocketMonsterSave {
  uid: string;
  speciesId: string;
  nickname: string;
  level: number;
  xp: number;
  xpToNext: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  status: 'none' | 'par' | 'brn' | 'psn' | 'slp' | 'frz';
  movePps: number[];
  isShiny?: boolean;
}

export type QuimeFavoriteLocation =
  | 'praca_central'
  | 'ruas_cidade'
  | 'bosque_esmeralda'
  | 'pradaria_dourada'
  | 'lagoa_safira'
  | 'ruinas_antigas'
  | 'canion_rubi'
  | 'casa_repouso'
  | 'fnaf1'
  | 'fogo_agua'
  | 'vizinho'
  | 'arkanyamon'
  | 'snake'
  | 'dino'
  | 'campo_minado'
  | 'poke_center'
  | 'avatar_studio'
  | 'poke_mart';

export interface CharacterQuimePokemonSlot {
  speciesId: string;
  level: number;
  nickname?: string;
}

export interface CharacterQuimeConfig {
  ativoEmQuime?: boolean;
  aparenciaQuime?: Omit<QuimeAvatarConfig, 'trainerName'>;
  localFavorito?: QuimeFavoriteLocation;
  estiloDeFala?: string;
  regrasExtrasQuime?: string;
  sincronizarCamposFicha?: boolean;
  pokemonTeam?: CharacterQuimePokemonSlot[];
  /** Índice (0..5) do Pokémon companheiro no time, ou null para Nenhum. Indefinido usa o 1º do time. */
  followerIndex?: number | null;
  podeBatalhar?: boolean;
}

export interface QuimePocketSave {
  starterChosen: boolean;
  party: QuimePocketMonsterSave[];
  storage: QuimePocketMonsterSave[];
  followerUid?: string | null;
  seenIds: string[];
  caughtIds: string[];
  defeatedTrainers: string[];
  collectedPickups: string[];
  badges: number;
  badgeNames: string[];
  inventory: {
    pokeball: number;
    superball: number;
    ultraball: number;
    potion: number;
    super_potion: number;
    hyper_potion: number;
    antidote: number;
    revive: number;
    coins: number;
  };
}

export interface QuimeEconomyResources {
  fireCrystals: number;
  waterCrystals: number;
  soulFragments: number;
  fossils: number;
  pizzaSnacks: number;
  mysteryKeys: number;
  tacticalRelics: number;
  trophies: number;
}

export interface QuimeEconomyUpgrades {
  turboSneakers: boolean;
  treasureDetector: boolean;
  repelSteps: number;
  musicalPopularity: number;
}

export interface QuimeEconomyBuffs {
  /** Timestamp ms: +25% XP em batalhas Pokémon e -15% consumo de energia no PHP Extreme */
  menteAfiadaUntil: number;
  /** Timestamp ms: reduz velocidade/stress dos animatrônicos na UCN */
  nervosDeAcoUntil: number;
  /** Timestamp ms: +15% HP/defesa em batalhas */
  soulGuardUntil: number;
}

export interface QuimePizzeriaSimState {
  unlockedAnimatronics: string[];
  ucnLevels: Record<string, number>;
  upgrades: {
    stageLevel: number;
    tablesLevel: number;
    kitchenLevel: number;
    securityLevel: number;
    autoStaff: boolean;
  };
  reputationStars: number;
  bestUcnScore: number;
  unlockedTrophies: string[];
  pizzasProducedTotal: number;
}

export interface QuimeEconomyState {
  coins: number;
  arcadeTokens: number;
  resources: QuimeEconomyResources;
  upgrades: QuimeEconomyUpgrades;
  buffs: QuimeEconomyBuffs;
  unlockedCosmetics: string[];
  unlockedArcadeItems: string[];
  unlockedTracks: string[];
  extraItems: Record<string, number>;
  pizzeriaSim?: QuimePizzeriaSimState;
}

export interface QuimeSaveData {
  avatar: QuimeAvatarConfig;
  playerX: number;
  playerY: number;
  facing: 'up' | 'down' | 'left' | 'right';
  activeInteriorId?: string | null;
  overworldReturnPos?: { x: number; y: number };
  dayPhase?: 'manha' | 'tarde' | 'noite';
  pocket: QuimePocketSave;
  npcMemories: Record<string, QuimeNpcMemorySave>;
  economy?: QuimeEconomyState;
  updatedAt?: string;
}

// --- WordCraft document comments ---

export interface DocCommentReply {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface DocComment {
  id: string;
  blockId?: string;
  quote?: string;
  author?: string;
  text: string;
  resolved?: boolean;
  replies?: DocCommentReply[];
  createdAt: string;
}

// --- Worldbuilding Bible & Tabular Conlang Dictionary ---

export type WorldBibleCategory =
  | 'personagem'
  | 'local'
  | 'faccoes'
  | 'artefato'
  | 'evento'
  | 'cosmologia'
  | 'magia'
  | 'bestiario'
  | 'idiomas'
  | 'religioes';

export interface WorldBibleField {
  id: string;
  label: string;
  value: string;
}

export interface WorldBibleLocationMeta {
  region?: string;
  kind?: string;
  climate?: string;
  population?: string;
  government?: string;
  parentLocationId?: string | null;
  linkedMapId?: string;
}

export interface WorldBibleEntry {
  id: string;
  universeId: string;
  category: WorldBibleCategory;
  title: string;
  subtitle?: string;
  summary: string;
  lore: string;
  tags: string[];
  fields: WorldBibleField[];
  coverImage?: string;
  folder?: string;
  linkedNoteIds?: string[];
  linkedEntryIds?: string[];
  locationMeta?: WorldBibleLocationMeta;
  createdAt: string;
  updatedAt: string;
}

export interface ConlangCustomColumn {
  id: string;
  label: string;
}

export interface ConlangAffix {
  id: string;
  kind: 'prefix' | 'root' | 'suffix';
  form: string;
  ipa?: string;
  meaning: string;
}

export interface ConlangEntry {
  id: string;
  word: string;
  ipa: string;
  pos: string;
  root: string;
  translation: string;
  example: string;
  notes: string;
  customValues: Record<string, string>;
  createdAt: string;
}

export interface ConlangDictionary {
  id: string;
  universeId: string;
  name: string;
  family?: string;
  description?: string;
  customColumns: ConlangCustomColumn[];
  hiddenColumns?: string[];
  affixes: ConlangAffix[];
  entries: ConlangEntry[];
  createdAt: string;
  updatedAt: string;
}

// --- Character Avatar Studio (Picrew + Gacha Life 2 — 666+ opções) ---

export type CharacterViewAngle =
  | 'frente'
  | 'tres_quartos'
  | 'perfil_dir'
  | 'perfil_esq'
  | 'costas';

export type CharacterAvatarBaseConfig = Omit<
  CharacterAvatarConfig,
  'activeAngle' | 'angleOverrides'
>;

export interface CharacterAvatarConfig {
  pose: string;
  bodyScale: number;
  headScale: number;
  skinColor: string;
  skinShadeColor: string;
  blushColor: string;
  blushIntensity: number;
  faceShape: string;
  ears: string;
  hairBack: string;
  hairFront: string;
  hairSide: string;
  hairAhoge: string;
  hairColor: string;
  hairTipColor: string;
  hairHighlightColor: string;
  hairUseGradient: boolean;
  hairOffsetY: number;
  eyes: string;
  pupil: string;
  eyeColorLeft: string;
  eyeColorRight: string;
  heterochromia: boolean;
  eyeOffsetY: number;
  eyeSpacing: number;
  eyeScale: number;
  eyeTilt: number;
  eyebrows: string;
  eyebrowColor: string;
  eyebrowOffsetY: number;
  nose: string;
  mouth: string;
  mouthOffsetY: number;
  mouthColor: string;
  faceMark: string;
  faceMarkColor: string;
  outfit: string;
  outfitColor: string;
  outfitAccent: string;
  collar: string;
  collarColor: string;
  handProp: string;
  handPropColor: string;
  glasses: string;
  glassesColor: string;
  headgear: string;
  headgearColor: string;
  earrings: string;
  earringsColor: string;
  necklace: string;
  backAccessory: string;
  backAccessoryColor: string;
  backdrop: string;
  backdropColorA: string;
  backdropColorB: string;
  effect: string;
  frame: string;
  speechBubble?: string;
  nameplate?: boolean;
  outlineColor: string;
  outlineWidth: number;
  shadowIntensity?: number;
  renderStyle?: 'semi_realista' | 'ilustrado' | 'suave' | 'hq' | 'chibi_gacha' | 'sketch_traco' | 'anime_nitido';
  bodyType?: 'esguio' | 'padrao' | 'atletico' | 'robusto';
  jawWidth?: number;
  faceLength?: number;
  ageDetail?: string;
  lightDir?: 'esquerda' | 'direita' | 'topo' | 'baixo' | 'frontal';
  rimLight?: boolean;
  rimLightColor?: string;
  rimLightIntensity?: number;
  eyeGaze?: 'centro' | 'esquerda' | 'direita' | 'cima' | 'baixo';
  eyebrowTilt?: number;
  noseScale?: number;
  noseOffsetY?: number;
  mouthScale?: number;
  lipIntensity?: number;
  facialHair?: string;
  facialHairColor?: string;
  makeup?: string;
  makeupColor?: string;
  makeupIntensity?: number;
  faceDetail?: string;
  faceDetailColor?: string;
  hairShine?: number;
  hairStreak?: string;
  hairStreakColor?: string;
  necklaceColor?: string;
  zoom?: number;
  offsetY?: number;
  flipX?: boolean;
  hairTop?: string;
  hairColorMode?: 'solido' | 'mechas_frontais' | 'ombre' | 'meio_a_meio' | 'mechas_internas';
  hairSecondaryColor?: string;
  hybridHorns?: string;
  hybridHornsColor?: string;
  hybridWings?: string;
  hybridWingsColor?: string;
  hybridMark?: string;
  hybridMarkColor?: string;
  hybridFangs?: 'nenhum' | 'presas' | 'caninos_longos';
  eyebrowScale?: number;
  mouthTilt?: number;
  accessoryOffsetY?: number;
  accessoryScale?: number;
  accessoryTilt?: number;
  armPoseLeft?: string;
  armPoseRight?: string;
  handPoseLeft?: string;
  handPoseRight?: string;
  armSleeves?: string;
  gloves?: string;
  glovesColor?: string;
  wristAccessory?: string;
  wristAccessoryColor?: string;
  nailStyle?: string;
  nailColor?: string;
  armDetail?: string;
  armDetailColor?: string;
  handPropSide?: 'direita' | 'esquerda' | 'ambas';
  armThickness?: number;
  armLength?: number;
  customPicrewLayers?: Record<
    string,
    {
      dataUrl: string;
      tintColor: string;
      opacity?: number;
      scale?: number;
      offsetY?: number;
      name?: string;
    }
  >;
  layerTransforms?: Record<
    string,
    { dx?: number; dy?: number; scale?: number; rotate?: number; skewX?: number; mirror?: boolean }
  >;
  sculptOffsets?: Record<
    string,
    { dx?: number; dy?: number; sx?: number; sy?: number; rot?: number }
  >;
  hiddenParts?: Record<string, boolean>;
  // 360° view & unidirectional inheritance
  activeAngle?: CharacterViewAngle;
  angleOverrides?: Partial<
    Record<
      Exclude<CharacterViewAngle, 'frente'>,
      Partial<Omit<CharacterAvatarConfig, 'activeAngle' | 'angleOverrides'>>
    >
  >;
  // Full anatomy customization
  torsoShape?: string;
  torsoWidth?: number;
  pelvisShape?: string;
  hipWidth?: number;
  legLength?: number;
  legThickness?: number;
  footStyle?: string;
  handSize?: number;
  // Full-body outfits, details & hybrid tail
  outerwear?: string;
  outerwearColor?: string;
  outerwearAccent?: string;
  bottomOutfit?: string;
  bottomColor?: string;
  bottomAccent?: string;
  footwear?: string;
  footwearColor?: string;
  footwearAccent?: string;
  legDetail?: string;
  legDetailColor?: string;
  beltStyle?: string;
  beltColor?: string;
  hybridTail?: string;
  hybridTailColor?: string;
  /** Articulated 2D rig pose (root offset, per-joint angles, hand gestures, limb & layer Z-order) */
  rigPose?: import('../../shared/utils/avatarPoseEngine').AvatarRigPose;
  /** Front bangs opacity (0.3..1) for semi-transparent anime bangs over eyes */
  hairFrontOpacity?: number;
  /** Ombré gradient transition stop (0.25..0.85) */
  hairGradientStop?: number;
  /** Custom freehand or stamped hair strands authored in the Custom Hair Creator */
  customHairStrands?: CustomHairStrand[];
  /** Extra modular mix-and-match hair attachments (up to 3) */
  customHairExtras?: CustomHairExtra[];
  /** Auto or manual hair hiding under full-coverage veils, turbans, hoods */
  hideHairUnderHeadgear?: 'auto' | 'mostrar' | 'esconder';
  /** Articulated prosthetic limbs (follow FK/IK bones) */
  prostheticLeftArm?: 'nenhuma' | 'mecanica' | 'esportiva' | 'steampunk';
  prostheticRightArm?: 'nenhuma' | 'mecanica' | 'esportiva' | 'steampunk';
  prostheticLeftLeg?: 'nenhuma' | 'mecanica' | 'esportiva' | 'steampunk';
  prostheticRightLeg?: 'nenhuma' | 'mecanica' | 'esportiva' | 'steampunk';
  prostheticColor?: string;
  /** Per-accessory direct canvas transforms in parent-bone local coordinates */
  accessoryTransforms?: Record<string, AccessoryDirectTransform>;
  /** Unlimited independent extra parts (eyes, hair, accessories, outfits, etc.) */
  extraParts?: CharacterExtraPart[];
}

export type CharacterExtraPartKind =
  | 'eyes'
  | 'pupil'
  | 'eyebrows'
  | 'nose'
  | 'mouth'
  | 'ears'
  | 'hairBack'
  | 'hairFront'
  | 'hairSide'
  | 'hairAhoge'
  | 'hairTop'
  | 'faceMark'
  | 'facialHair'
  | 'makeup'
  | 'faceDetail'
  | 'glasses'
  | 'headgear'
  | 'earrings'
  | 'necklace'
  | 'backAccessory'
  | 'hybridHorns'
  | 'hybridWings'
  | 'hybridMark'
  | 'hybridTail'
  | 'outfit'
  | 'outerwear'
  | 'bottomOutfit'
  | 'footwear'
  | 'handProp'
  | 'effect';

export interface CharacterExtraPart {
  id: string;
  kind: CharacterExtraPartKind;
  styleId: string;
  label: string;
  dx: number;
  dy: number;
  sx: number;
  sy: number;
  rot: number;
  flipX?: boolean;
  color?: string;
  opacity?: number;
  layerOrder?: 'front' | 'back';
}

export interface AccessoryDirectTransform {
  dx?: number;
  dy?: number;
  sx?: number;
  sy?: number;
  rot?: number;
  flipX?: boolean;
  layerOrder?: 'front' | 'back';
}

export interface CustomHairStrand {
  id: string;
  kind: 'freehand' | 'curl' | 'coil' | 'braid' | 'puff' | 'lock';
  layer: 'front' | 'back';
  points?: Array<{ x: number; y: number }>;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  width: number;
  color?: string;
  mirror?: boolean;
}

export interface CustomHairExtra {
  id: string;
  styleId: string;
  layer: 'front' | 'back';
  dx: number;
  dy: number;
  sx: number;
  sy: number;
  rot: number;
  flipX?: boolean;
  color?: string;
}

export interface CharacterAvatar {
  id: string;
  universeId: string;
  name: string;
  subtitle?: string;
  linkedNoteId?: string;
  config: CharacterAvatarConfig;
  previewDataUrl?: string;
  createdAt: string;
  updatedAt: string;
}

// --- Galeria & Árvore Genealógica ---

export interface MuseumGallery {
  id: string;
  name: string;
  description?: string;
  accentColor?: string;
  createdAt: string;
}

export interface GalleryFolder {
  id: string;
  galleryId?: string | null;
  name: string;
  parentId: string | null;
  color?: string;
  coverItemId?: string;
  createdAt: string;
}

export interface GalleryMediaItem {
  id: string;
  galleryId?: string | null;
  folderId: string | null;
  name: string;
  relativePath: string;
  kind: 'image' | 'video';
  mimeType: string;
  size: number;
  blobId: string;
  driveFileId?: string;
  thumbDataUrl?: string;
  width?: number;
  height?: number;
  duration?: number;
  takenAt?: string;
  location?: string;
  description?: string;
  author?: string;
  categories?: string[];
  linkedModule?: ArtModuleId;
  linkedTargetId?: string;
  scene3dData?: Scene3DData;
  tags: string[];
  personIds: string[];
  favorite?: boolean;
  rotation?: number;
  addedAt: string;
}

export interface GalleryWorkspaceData {
  galleries?: MuseumGallery[];
  activeGalleryId?: string | null;
  folders: GalleryFolder[];
  items: GalleryMediaItem[];
  people: GenealogyMember[];
  relations: GenealogyRelation[];
  viewMode?: 'grid' | 'masonry' | 'timeline' | 'list';
}

// --- Arkanyamon TCG ---

export type ArkEssenceId =
  | 'artifize'
  | 'silicia'
  | 'fervor'
  | 'vetor'
  | 'distincao'
  | 'transicao';

export type ArkFranchiseId =
  | 'arkanis'
  | 'pokemon'
  | 'fnaf'
  | 'steven_universo'
  | 'my_little_pony'
  | 'ordem_paranormal'
  | 'miraculous'
  | 'customizadas';

export type ArkSupportId =
  | 'leo'
  | 'MEDO'
  | 'ruth'
  | 'hugo'
  | 'monah'
  | 'hannya'
  | 'clara'
  | 'araldo';

export type ArkAbilityType = 'ativa' | 'passiva' | 'ofensiva' | 'defensiva';

export type ArkAbilityEffect =
  | 'cura'
  | 'dano'
  | 'escudo'
  | 'bonus_atk'
  | 'drenar'
  | 'comprar'
  | 'enfraquecer'
  | 'essencia';

export type ArkTcgRarity = 'BASICO' | 'ENTIDADE' | 'CUSTOM';

export interface ArkEssenceCost {
  tipo: ArkEssenceId;
  qtd: number;
}

export interface ArkAccount {
  id: string;
  name: string;
  handle: string;
  title?: string;
  bio?: string;
  avatarUrl?: string;
  avatarColor: string;
  bannerColor: string;
  trayColor?: string;
  deckCardIds?: string[];
  deckEssences?: ArkEssenceId[];
  ownedCardIds: Record<string, number>;
  createdAt: string;
}

export interface ArkCardAbility {
  id: string;
  name: string;
  cost?: string;
  description: string;
}

export interface ArkCardTrait {
  id: string;
  label: string;
  value: string;
}

export interface ArkCard {
  id: string;
  tcgCode?: string;
  franchise?: ArkFranchiseId;
  name: string;
  subtitle?: string;
  element: string;
  archetype: string;
  rarity: string;
  tcgRarity?: ArkTcgRarity;
  creatorAccountId?: string;
  artUrl?: string;
  artSigil?: string;
  soundUrl?: string;
  colorPrimary: string;
  colorSecondary: string;
  corHp?: string;
  borderStyle: 'classico' | 'ornamentado' | 'minimal' | 'prismático' | 'sombrio';
  foil?: boolean;
  customizada?: boolean;
  hp?: number;
  atk1?: number;
  atk2?: number;
  nomeAtk1?: string;
  nomeAtk2?: string;
  custo1?: ArkEssenceCost[];
  custo2?: ArkEssenceCost[];
  habNome?: string;
  habTipo?: ArkAbilityType;
  habCargaMax?: number;
  habEfeito?: ArkAbilityEffect;
  habValor?: number;
  habDesc?: string;
  traits: ArkCardTrait[];
  abilities: ArkCardAbility[];
  flavorText?: string;
  lore?: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ArkDeck {
  id: string;
  accountId: string;
  name: string;
  description?: string;
  coverColor: string;
  cards: Array<{ cardId: string; count: number }>;
  essences?: ArkEssenceId[];
  createdAt: string;
  updatedAt: string;
}

export interface ArkanyamonWorkspaceData {
  accounts: ArkAccount[];
  activeAccountId: string;
  player1AccountId?: string;
  player2AccountId?: string;
  cards: ArkCard[];
  decks: ArkDeck[];
  customElements: string[];
  customRarities: string[];
  audioEnabled?: boolean;
  audioVolume?: number;
  arenaAccent?: string;
}

export interface UniverseWorldIdentity {
  crest: 'compass' | 'crown' | 'flame' | 'moon' | 'shield' | 'star';
  accentHex?: string;
  coverImage?: string;
  motto?: string;
}

export interface Universe {
  id: string;
  kind?: WorkspaceKind;
  modules?: ArtModuleId[];
  autoIcon?: string;
  name: string;
  tagline: string;
  genre: string;
  calendarName: string;
  description: string;
  eras: TimelineEra[];
  worldIdentity?: UniverseWorldIdentity;
  createdAt: string;
  updatedAt: string;
}

export interface StandaloneTask {
  id: string;
  universeId: string;
  text: string;
  checked: boolean;
  dueDate?: string;
  priority: 'alta' | 'media' | 'baixa';
  linkedNoteId?: string;
  createdAt: string;
}

export type ThemePresetId =
  | 'noturna'
  | 'obsidiana'
  | 'floresta'
  | 'ameixa'
  | 'ardosia'
  | 'marinho'
  | 'oled'
  | 'carmesim'
  | 'ouro'
  | 'cyber';

export type FontPairingId = 'editorial' | 'literario' | 'moderno' | 'tecnico';
export type CornerStyleId = 'nitido' | 'suave' | 'arredondado' | 'acolhedor';
export type DensityId = 'compacto' | 'equilibrado' | 'arejado';
export type CanvasPatternId = 'pontos' | 'grade' | 'linhas' | 'liso';
export type EditorWidthId = 'estreita' | 'media' | 'larga' | 'cheia';
export type LineHeightId = 'compacto' | 'confortavel' | 'amplo';

export interface AppSettings {
  identity: {
    brandName: string;
    brandSubtitle: string;
    brandIcon: string;
    welcomeNote: string;
    customDisplayName?: string;
  };
  theme: {
    preset: ThemePresetId;
    accentColor: string;
    useCustomAccent: boolean;
    accentMode?: 'solid' | 'iridescent';
    fontPairing: FontPairingId;
    baseFontSize: number;
    cornerStyle: CornerStyleId;
    density: DensityId;
    canvasPattern: CanvasPatternId;
    editorWidth: EditorWidthId;
    lineHeight: LineHeightId;
    animations: boolean;
    tabularNumbers: boolean;
    headingFont?: string;
    bodyFont?: string;
    spacingScale?: 'compact' | 'normal' | 'comfortable';
    glassBlurPx?: number;
  };
  icons: {
    sections: Record<ActiveSection, string>;
    entities: Record<EntityType, string>;
    entityColors: Record<EntityType, string>;
  };
  labels: {
    sections: Partial<Record<ActiveSection, string>>;
    entitiesSingular: Partial<Record<EntityType, string>>;
    entitiesPlural: Partial<Record<EntityType, string>>;
    statuses: Partial<Record<EditorialStatus, string>>;
  };
  modules: Record<Exclude<ActiveSection, 'configuracoes'>, boolean>;
  chrome: {
    sidebarWidth: number;
    sidebarPosition?: 'left' | 'right';
    compactSidebar?: boolean;
    reducedTransparency?: boolean;
    showElementLegends?: boolean;
    showCardDescriptions?: boolean;
    defaultWorkspaceKind?: WorkspaceKind;
    showArchiveTree: boolean;
    showEntityCounts: boolean;
    showEntityIconsInTree: boolean;
    showSearchButton: boolean;
    showQuickCapture: boolean;
    showThemeToggle: boolean;
    showBackupButton: boolean;
    showBreadcrumb: boolean;
    showHeaderNewNote: boolean;
    surfaceOpacity?: number;
    backdropBlurPx?: number;
  };
  home: {
    showTagline: boolean;
    showStats: boolean;
    showPinned: boolean;
    showRecent: boolean;
    showStudios: boolean;
    showInbox: boolean;
    showTasks: boolean;
  };
  editor: {
    defaultMode: EditorMode;
    defaultInspectorOpen: boolean;
    showTabs: boolean;
    showProperties: boolean;
    showAliases: boolean;
    showSupertags: boolean;
    showWordCount: boolean;
    showCoverButton: boolean;
    showSplitButton: boolean;
    showFocusButton: boolean;
    showExportButton: boolean;
    showDuplicateButton: boolean;
    showBacklinks: boolean;
    showUnlinkedMentions: boolean;
    showOutlineTab: boolean;
    showHistoryTab: boolean;
    enableSlashCommands: boolean;
    enableWikilinkAutocomplete: boolean;
    enableHoverPreview: boolean;
    autoCreateWikilinks: boolean;
    spellCheck: boolean;
  };
  databases: {
    enableTable: boolean;
    enableKanban: boolean;
    enableGallery: boolean;
    enableFormulas: boolean;
    showColumnSummaries: boolean;
  };
  timeline: {
    defaultView: 'trilhas' | 'cronica';
    showImportance: boolean;
    showCategories: boolean;
  };
  maps: {
    defaultShowGrid: boolean;
    defaultShowRoutes: boolean;
    defaultShowLabels: boolean;
    showCompass: boolean;
    showScaleBar: boolean;
    showCoordinates: boolean;
    enableVisualCreator: boolean;
    defaultScaleUnit: string;
  };
  genealogy: {
    defaultHighlightLineage: boolean;
    showDates: boolean;
    showEpithet: boolean;
    showPortraits: boolean;
    showLegend: boolean;
  };
  whiteboard: {
    dragGroupMovesChildren: boolean;
    snapToGrid: boolean;
    gridSize: number;
    showFloatingDock: boolean;
    showCounts: boolean;
    enableFreehand: boolean;
    enableConnectorLabels: boolean;
  };
  interaction: {
    enableContextMenus: boolean;
    enableKeyboardShortcuts: boolean;
    showToasts: boolean;
    confirmDeletes: boolean;
    defaultCalendarName: string;
    autoSaveMs?: number;
    focusDimOpacity?: number;
  };
  cloud?: {
    autoSyncMajorChanges: boolean;
    autoSyncContinuous: boolean;
    autoSyncDelaySec: number;
    syncBinaryAssets: boolean;
    confirmBeforeSync: boolean;
  };
  library?: {
    defaultPdfViewMode: LibraryPdfViewMode;
    autoUploadBooksToDrive: boolean;
  };
  audio?: {
    masterVolume: number;
    muted: boolean;
    uiSoundsEnabled: boolean;
    uiSoundsVolume: number;
  };
  ai?: {
    npcAiEnabled: boolean;
    gemmaMinCooldownMs: number;
    gemmaMaxCallsPerMinute: number;
  };
  accessibility?: {
    highContrast: boolean;
  };
  literary?: {
    bibleDefaultSort: 'alfabetica' | 'tipo' | 'pasta';
    dictionaryDefaultView: 'tabela' | 'paginas';
    dictionaryPageSize: number;
  };
  visual?: {
    threeDQuality: 'performance' | 'equilibrado' | 'alta';
    threeDShadows: boolean;
    threeDClothPhysics: boolean;
    moodboardZoomSensitivity: number;
    avatarZoomSensitivity: number;
  };
  music?: {
    continuePlaybackAcrossTabs: boolean;
    showGlobalMiniPlayer: boolean;
    defaultBpm: number;
    metronomeDefaultOn: boolean;
    vinylCrackleDefault: boolean;
  };
  casual?: {
    gameAudioVolume: number;
    gameAudioMuted: boolean;
    movementScheme: 'both' | 'wasd' | 'arrows';
    quimeGraphicsQuality: 'alto' | 'performance';
  };
  background?: {
    mode: 'preset' | 'solid' | 'gradient' | 'image' | 'iridescent';
    solidColor?: string;
    gradientType?: 'linear' | 'radial';
    gradientAngle?: number;
    gradientStops?: string[];
    imageBlobId?: string;
    imageDriveFileId?: string;
    imageUrl?: string;
    blurPx?: number;
    dimPercent?: number;
    sizeMode?: 'cover' | 'contain' | 'repeat';
  };
  perWorkspaceBackgrounds?: Record<
    string,
    {
      mode: 'preset' | 'solid' | 'gradient' | 'image' | 'iridescent';
      solidColor?: string;
      gradientType?: 'linear' | 'radial';
      gradientAngle?: number;
      gradientStops?: string[];
      imageBlobId?: string;
      imageDriveFileId?: string;
      imageUrl?: string;
      blurPx?: number;
      dimPercent?: number;
      sizeMode?: 'cover' | 'contain' | 'repeat';
    }
  >;
  customElements?: Record<
    string,
    {
      label?: string;
      icon?: string;
      bgColor?: string;
      textColor?: string;
      accentColor?: string;
      borderColor?: string;
      borderWidth?: string;
      borderStyle?: 'solid' | 'dashed' | 'double';
      borderGlow?: string;
      borderRadius?: string;
      opacity?: number;
      backdropBlur?: string;
      boxShadow?: 'none' | 'soft' | 'glow' | 'deep';
      fontSize?: string;
      fontWeight?: string;
      paddingScale?: 'compact' | 'normal' | 'spacious';
      hidden?: boolean;
    }
  >;
  elementOrder?: Record<string, string[]>;
  updatedAt?: string;
}

export interface CrossModuleLink {
  id: string;
  universeId?: string;
  fromModule: ArtModuleId;
  fromId: string;
  fromLabel: string;
  toModule: ArtModuleId;
  toId: string;
  toLabel: string;
  relation?: string;
  createdAt: string;
}

export interface QuickNoteItem {
  id: string;
  universeId?: string;
  text: string;
  color?: string;
  moduleTag?: ArtModuleId;
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VaultMergeRecoveryItem {
  id: string;
  collection: string;
  entityId: string;
  title: string;
  overwrittenAt: string;
  winnerUpdatedAt: string;
  source: 'local' | 'remote';
  snapshot: unknown;
}

export interface VaultDatabase {
  version: number;
  schemaVersion?: number;
  activeUniverseId: string;
  tombstones?: Record<string, string>;
  migrations?: {
    locationsToBibleV1?: boolean;
    galleryTreesToMoodBoardV1?: boolean;
  };
  universes: Universe[];
  notes: VaultNote[];
  folders?: VaultFolder[];
  locations?: WorldLocation[];
  worldBibleEntries?: WorldBibleEntry[];
  conlangDictionaries?: ConlangDictionary[];
  characterAvatars?: CharacterAvatar[];
  timelineEvents: TimelineEvent[];
  maps: WorldMap[];
  genealogyTrees: GenealogyTree[];
  whiteboards: Whiteboard[];
  standaloneTasks: StandaloneTask[];
  inboxItems: Array<{
    id: string;
    universeId: string;
    text: string;
    createdAt: string;
  }>;
  quickNotes?: QuickNoteItem[];
  crossLinks?: CrossModuleLink[];
  visualData?: Record<string, VisualWorkspaceData>;
  musicData?: Record<string, MusicWorkspaceData>;
  casualData?: Record<string, CasualWorkspaceData>;
  calendarData?: Record<string, CalendarWorkspaceData>;
  libraryData?: Record<string, LibraryWorkspaceData>;
  studioData?: Record<string, StudioWorkspaceData>;
  galleryData?: Record<string, GalleryWorkspaceData>;
  arkanyamonData?: Record<string, ArkanyamonWorkspaceData>;
  passwordData?: Record<string, any>;
  programmingData?: Record<string, any>;
  financeData?: Record<string, any>;
  settings?: AppSettings;
}

export type ActiveSection =
  | 'inicio'
  | 'documentos'
  | 'notas'
  | 'quadro'
  | 'worldbuilding'
  | 'personagens'
  | 'bases'
  | 'avatar'
  | 'cronologia'
  | 'mapas'
  | 'genealogia'
  | 'diario'
  | 'chat'
  | 'configuracoes';

export const ENTITY_TYPE_LABELS: Record<EntityType, string> = {
  mundo: 'Mundo',
  personagem: 'Personagem',
  historia: 'História',
  lugar: 'Lugar',
  faccao: 'Facção',
  artefato: 'Artefato',
  diario: 'Diário',
  nota: 'Nota',
};

export const ENTITY_TYPE_PLURALS: Record<EntityType, string> = {
  mundo: 'Mundos',
  personagem: 'Personagens',
  historia: 'Histórias',
  lugar: 'Lugares',
  faccao: 'Facções',
  artefato: 'Artefatos',
  diario: 'Diário',
  nota: 'Notas livres',
};

export const STATUS_LABELS: Record<EditorialStatus, string> = {
  rascunho: 'Rascunho',
  revisao: 'Em revisão',
  canonico: 'Canônico',
  arquivado: 'Arquivado',
};

export const TIMELINE_CATEGORY_LABELS: Record<TimelineCategory, string> = {
  politica: 'Política',
  guerra: 'Guerra',
  descoberta: 'Descoberta',
  biografia: 'Biografia',
  catastrofe: 'Catástrofe',
  historia: 'História',
};

export const PIN_CATEGORY_LABELS: Record<MapPinCategory, string> = {
  capital: 'Capital',
  cidade: 'Cidade',
  vila: 'Vila',
  templo: 'Templo',
  porto: 'Porto',
  ruina: 'Ruína',
  fortaleza: 'Fortaleza',
  portal: 'Portal',
  santuario: 'Santuário',
  natureza: 'Natureza',
  batalha: 'Batalha',
};

export const CALENDAR_CATEGORY_LABELS: Record<CalendarEventCategory, string> = {
  evento: 'Evento',
  aula: 'Aula',
  prova: 'Prova',
  trabalho: 'Trabalho',
  entrega: 'Entrega',
  pessoal: 'Pessoal',
  feriado: 'Feriado',
};

export const STUDY_STATUS_LABELS: Record<StudyDocStatus, string> = {
  em_andamento: 'Em andamento',
  revisar: 'Revisar',
  dominado: 'Dominado',
};

export const TIMETABLE_WEEKDAYS: Array<{ id: TimetableWeekday; short: string; full: string; jsDay: number }> = [
  { id: 'seg', short: 'Seg', full: 'Segunda', jsDay: 1 },
  { id: 'ter', short: 'Ter', full: 'Terça', jsDay: 2 },
  { id: 'qua', short: 'Qua', full: 'Quarta', jsDay: 3 },
  { id: 'qui', short: 'Qui', full: 'Quinta', jsDay: 4 },
  { id: 'sex', short: 'Sex', full: 'Sexta', jsDay: 5 },
];

export const CALENDAR_SECTION_LABELS: Record<CalendarSection, string> = {
  cal_inicio: 'Início',
  cal_agenda: 'Calendário',
  cal_tarefas: 'Afazeres',
  cal_estudos: 'Estudos',
  cal_horarios: 'Horários',
  cal_professores: 'Professores',
};

export const LIBRARY_STATUS_LABELS: Record<LibraryReadStatus, string> = {
  quero_ler: 'Quero ler',
  lendo: 'Lendo',
  lido: 'Lido',
};

export const STUDIO_TAB_LABELS: Record<StudioTab, string> = {
  inicio: 'Início',
  photo: 'Photo',
  vector: 'Vetor',
  sound: 'Áudio',
  film: 'Vídeo',
};

export const ARCHIVE_SECTION_LABELS: Record<ArchiveSection, string> = {
  arq_inicio: 'Início',
  arq_biblioteca: 'Biblioteca',
  arq_museu: 'Museu',
};

export type ManagerSection = 'ger_inicio' | 'ger_tarefas' | 'ger_cofre' | 'ger_financas';
export type ProgrammingSection = 'prog_inicio' | 'prog_editor' | 'prog_componentes' | 'prog_logs';

export const MANAGER_SECTION_LABELS: Record<ManagerSection, string> = {
  ger_inicio: 'Início',
  ger_tarefas: 'Tarefas',
  ger_cofre: 'Cofre',
  ger_financas: 'Finanças',
};

export const PROGRAMMING_SECTION_LABELS: Record<ProgrammingSection, string> = {
  prog_inicio: 'Início',
  prog_editor: 'Editor',
  prog_componentes: 'Componentes',
  prog_logs: 'Logs',
};

export interface FinanceWorkspaceData {
  accounts: Array<{ id: string; name: string; balance: number }>;
  transactions: Array<{ id: string; title: string; amount: number; type: 'income' | 'expense'; date: string }>;
}

export interface PasswordVaultData {
  items: Array<{ id: string; title: string; username: string; secret: string; category: string }>;
}

export interface ProgrammingWorkspaceData {
  snippets: Array<{ id: string; title: string; code: string; language: string }>;
}


