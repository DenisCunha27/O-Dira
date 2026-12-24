import {
  AudioLines,
  Book,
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
  GitBranch,
  Globe,
  Grid2x2,
  Home,
  Image as ImageIcon,
  Languages,
  Map as MapIcon,
  Music2,
  PenLine,
  Radio,
  SlidersHorizontal,
  StickyNote,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type {
  CalendarSection,
  LiterarySubTool,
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
    label: 'Novo',
    desc: 'Pintura Pixel, Vetor SVG completo com ajustes e Personagem 2D.',
    accent: '#DC2626',
    icon: PenLine,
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

export const LITERARY_MODES: Array<ModuleModeItem<Exclude<LiterarySubTool, 'personagens'>>> = [
  { id: 'inicio', label: 'Início', icon: Home },
  { id: 'biblioteca', label: 'Biblioteca', icon: Book },
  { id: 'documentos', label: 'Documentos', icon: FileText },
  { id: 'notas_rapidas', label: 'Notas Rápidas', icon: StickyNote },
  { id: 'mapa_mental', label: 'Mapa Mental', icon: GitBranch },
  { id: 'worldbuilding', label: 'WorldBuilding', icon: Globe },
];

export const WORLD_SUBTABS_REGISTRY: Array<ModuleModeItem<WorldBuildingSubTab>> = [
  { id: 'biblia', label: 'Bíblia', desc: 'Cânone, locais, facções e artefatos.', icon: BookOpen },
  { id: 'personagens', label: 'Personagens', desc: 'Dossiês, relações e estúdio 2D.', icon: Users },
  { id: 'dicionario', label: 'Dicionário', desc: 'Conlangs, léxico e fonologia.', icon: Languages },
  { id: 'mapas', label: 'Mapas', desc: 'Atlas interativo e pinos do mundo.', icon: MapIcon },
  { id: 'cronologia', label: 'Cronologia', desc: 'Eras e linha temporal do universo.', icon: Clock },
];

export const MUSIC_MODES: Array<ModuleModeItem<Exclude<MusicSubTool, 'sfx_pasta'>>> = [
  { id: 'inicio', label: 'Início', desc: 'Visão geral do estúdio musical.', icon: Home },
  { id: 'estudio', label: 'Estúdio', desc: 'DAW, Piano-Roll e Sequenciador.', icon: AudioLines },
  {
    id: 'audio',
    label: 'Áudio & Equalização',
    shortLabel: 'Áudio',
    desc: 'Trilhas, cortes precisos, filtros EQ de 3 bandas e exportação WAV.',
    icon: SlidersHorizontal,
  },
  {
    id: 'albuns',
    label: 'Vitrola & Vinis',
    desc: 'Vitrola interativa, discos de vinil e áudios offline.',
    icon: Disc,
  },
  {
    id: 'banco_sfx',
    label: 'Banco & Pastas SFX',
    desc: 'Pastas de efeitos sonoros, catálogo procedural e portais CC0.',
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
    tip: 'Estação de trabalho multipista para gravar microfone, organizar clipes, automatizar volume/pan e mixar em .WAV',
    icon: AudioLines,
  },
  {
    id: 'pianoroll',
    label: 'Piano-Roll',
    shortLabel: 'Piano-Roll',
    sub: 'Melodias & Synth',
    tip: 'Editor de partitura em grade com escalas guiadas, carimbo de acordes e sintetizador ADSR polifônico',
    icon: Music2,
  },
  {
    id: 'sequencer',
    label: 'Sequenciador',
    shortLabel: 'Bateria',
    sub: 'Batidas 16 passos',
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
