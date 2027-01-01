import {
  AudioLines,
  BookMarked,
  BookOpen,
  Box,
  Calendar,
  Camera,
  CheckSquare,
  Clock,
  Disc,
  FileText,
  Film,
  Folder,
  Grid2x2,
  Highlighter,
  Home,
  Image as ImageIcon,
  Languages,
  Lightbulb,
  Map as MapIcon,
  Music2,
  PenLine,
  Radio,
  SlidersHorizontal,
  Sparkles,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type {
  CalendarSection,
  LibrarySubTool,
  MusicSubTool,
  StudySubTab,
  VisualSubTool,
  WorldBuildingSubTab,
} from '../types/vault';

export interface ModuleModeItem<T extends string> {
  id: T;
  label: string;
  shortLabel?: string;
  desc?: string;
  accent?: string;
  icon: LucideIcon;
}

export const VISUAL_MODES: Array<ModuleModeItem<Exclude<VisualSubTool, 'edicao'>>> = [
  { id: 'inicio', label: 'Início', icon: Home },
  {
    id: 'galeria',
    label: 'Galeria',
    desc: 'Pastas visuais, importação do Pinterest e Google Photos e pessoas.',
    accent: '#EF4444',
    icon: ImageIcon,
  },
  {
    id: 'moodboard',
    label: 'MoodBoard',
    desc: 'Quadro infinito com notas, notas Árvore, conexões diretas, tabelas coladas e grupos.',
    accent: '#F87171',
    icon: Grid2x2,
  },
  {
    id: 'novo',
    label: 'Desenho',
    desc: 'Pintura Pixel, Colorize Mask, Vetor SVG completo com ajustes e rig 2D.',
    accent: '#DC2626',
    icon: PenLine,
  },
  {
    id: 'personagem',
    label: 'Estúdio de Personagens',
    shortLabel: 'Personagens',
    desc: 'Criador 2D de personagens, poses, expressões, guarda-roupas e exportação.',
    accent: '#F59E0B',
    icon: Sparkles,
  },
  {
    id: '3d',
    label: '3D',
    desc: 'Manequim anatômico, referência de luz e estúdio dedicado de animação 3D.',
    accent: '#F87171',
    icon: Box,
  },
  {
    id: 'video',
    label: 'Vídeo & VFX',
    shortLabel: 'Vídeo',
    desc: 'Cortes, transições, keyframes, legendas, VFX e exportação WebM.',
    accent: '#F472B6',
    icon: Film,
  },
];

export type PrimaryLiteraryModeId =
  | 'inicio'
  | 'documentos'
  | 'biblia'
  | 'personagens'
  | 'cronologia'
  | 'mapas'
  | 'dicionario'
  | 'ideias';

export const LIBRARY_MODES: Array<ModuleModeItem<LibrarySubTool>> = [
  {
    id: 'inicio',
    label: 'Início',
    desc: 'Lendo Agora, destaque do dia e fila de leitura.',
    accent: '#818CF8',
    icon: Home,
  },
  {
    id: 'estante',
    label: 'Estantes',
    desc: 'Acervo completo, estantes personalizadas e leitor PDF/EPUB.',
    accent: '#6366F1',
    icon: BookMarked,
  },
  {
    id: 'anotacoes',
    label: 'Destaques',
    desc: 'Caderno unificado de citações, grifos e marcadores.',
    accent: '#A5B4FC',
    icon: Highlighter,
  },
  {
    id: 'editor_pdf',
    label: 'Editor PDF',
    shortLabel: 'PDF',
    desc: 'Editor interativo de páginas, marcações, mesclagem e extração de PDFs.',
    accent: '#C4B5FD',
    icon: FileText,
  },
];

export const LITERARY_MODES: Array<ModuleModeItem<PrimaryLiteraryModeId>> = [
  {
    id: 'inicio',
    label: 'Início',
    desc: 'Ateliê do universo, meta diária e acesso rápido.',
    accent: '#F59E0B',
    icon: Home,
  },
  {
    id: 'documentos',
    label: 'Manuscrito',
    desc: 'Editor em prosa, quadro de cenas e codex lateral.',
    accent: '#F59E0B',
    icon: FileText,
  },
  {
    id: 'biblia',
    label: 'Bíblia',
    desc: 'Cânone, locais, facções, sistemas e artefatos.',
    accent: '#F59E0B',
    icon: BookOpen,
  },
  {
    id: 'personagens',
    label: 'Personagens',
    desc: 'Dossiês, matriz comparativa, relações e estúdio 2D.',
    accent: '#38BDF8',
    icon: Users,
  },
  {
    id: 'cronologia',
    label: 'Cronologia',
    desc: 'Eras, trilhas paralelas e linha de vida do elenco.',
    accent: '#A855F7',
    icon: Clock,
  },
  {
    id: 'mapas',
    label: 'Mapas',
    desc: 'Atlas interativo, camadas, rotas e pinos vinculados.',
    accent: '#10B981',
    icon: MapIcon,
  },
  {
    id: 'dicionario',
    label: 'Dicionário',
    desc: 'Conlangs, léxico, morfologia e barra fonética IPA.',
    accent: '#34D399',
    icon: Languages,
  },
  {
    id: 'ideias',
    label: 'Ideias',
    desc: 'Notas rápidas e mapas mentais com promoção em 1 clique.',
    accent: '#FBBF24',
    icon: Lightbulb,
  },
];

export const WORLD_SUBTABS_REGISTRY: Array<ModuleModeItem<WorldBuildingSubTab>> = [
  { id: 'biblia', label: 'Bíblia', desc: 'Cânone, locais, facções e artefatos.', icon: BookOpen },
  { id: 'personagens', label: 'Personagens', desc: 'Dossiês, relações e estúdio 2D.', icon: Users },
  { id: 'dicionario', label: 'Dicionário', desc: 'Conlangs, léxico e fonologia.', icon: Languages },
  { id: 'mapas', label: 'Mapas', desc: 'Atlas interativo e pinos do mundo.', icon: MapIcon },
  { id: 'cronologia', label: 'Cronologia', desc: 'Eras e linha temporal do universo.', icon: Clock },
];

export const MUSIC_MODES: Array<ModuleModeItem<Exclude<MusicSubTool, 'sfx_pasta'>>> = [
  { id: 'inicio', label: 'Início', desc: 'Visão geral do estúdio musical.', accent: '#F472B6', icon: Home },
  { id: 'estudio', label: 'Estúdio', desc: 'DAW, Piano-Roll e Sequenciador.', accent: '#F472B6', icon: AudioLines },
  {
    id: 'audio',
    label: 'Áudio & Equalização',
    shortLabel: 'Áudio',
    desc: 'Trilhas, cortes precisos, filtros EQ de 3 bandas e exportação WAV.',
    accent: '#EC4899',
    icon: SlidersHorizontal,
  },
  {
    id: 'albuns',
    label: 'Vitrola & Vinis',
    desc: 'Vitrola interativa, discos de vinil e áudios offline.',
    accent: '#F472B6',
    icon: Disc,
  },
  {
    id: 'banco_sfx',
    label: 'Banco & Pastas SFX',
    desc: 'Pastas de efeitos sonoros, catálogo procedural e portais CC0.',
    accent: '#FB7185',
    icon: Folder,
  },
];

export type MusicStudioSubViewId = 'daw' | 'pianoroll' | 'sequencer';

export const MUSIC_STUDIO_SUBTABS_REGISTRY: Array<
  ModuleModeItem<MusicStudioSubViewId> & { sub: string; tip: string }
> = [
  {
    id: 'daw',
    label: 'DAW Multipista',
    shortLabel: 'DAW',
    sub: 'Timeline & Mix',
    accent: '#F472B6',
    tip: 'Estação de trabalho multipista para gravar microfone, organizar clipes, automatizar volume/pan e mixar em .WAV',
    icon: AudioLines,
  },
  {
    id: 'pianoroll',
    label: 'Piano-Roll',
    shortLabel: 'Piano-Roll',
    sub: 'Melodias & Synth',
    accent: '#EC4899',
    tip: 'Editor de partitura em grade com escalas guiadas, carimbo de acordes e sintetizador ADSR polifônico',
    icon: Music2,
  },
  {
    id: 'sequencer',
    label: 'Sequenciador',
    shortLabel: 'Bateria',
    sub: 'Batidas 16 passos',
    accent: '#FB7185',
    tip: 'Caixa de ritmos de 16 passos com 4 bancos (A–D), Swing, kits sintetizados e samples customizados',
    icon: Radio,
  },
];

export const PONTUAL_MODES: Array<{ id: CalendarSection; icon: LucideIcon }> = [
  { id: 'cal_inicio', icon: Home },
  { id: 'cal_agenda', icon: Calendar },
  { id: 'cal_tarefas', icon: CheckSquare },
  { id: 'cal_estudos', icon: BookOpen },
];

export const STUDY_SUBTABS_REGISTRY: Array<ModuleModeItem<StudySubTab> & { accent: string }> = [
  { id: 'horarios', label: 'Horários', accent: '#38BDF8', icon: Clock },
  { id: 'professores', label: 'Professores', accent: '#7DD3FC', icon: Users },
  { id: 'materiais', label: 'Materiais', accent: '#0EA5E9', icon: BookOpen },
  { id: 'lousa', label: 'Lousa', accent: '#38BDF8', icon: Camera },
];
