import {
  BookMarked,
  BookOpen,
  Calendar,
  Home,
  Music,
  Palette,
  Sprout,
  type LucideIcon,
} from 'lucide-react';
import type { ArtModuleId, Universe } from '../types/vault';

export interface ArtModuleMeta {
  id: ArtModuleId;
  label: string;
  subtitle: string;
  description: string;
  icon: LucideIcon;
  iconName: string;
  accentColor: string;
}

export const ART_MODULES: ArtModuleMeta[] = [
  {
    id: 'base',
    label: 'Início',
    subtitle: 'Acesso Rápido · Módulos do Espaço',
    description: 'Tela inicial limpa para acessar todos os módulos do seu espaço.',
    icon: Home,
    iconName: 'home',
    accentColor: '#A855F7',
  },
  {
    id: 'visual',
    label: 'Visual',
    subtitle: 'Galeria · MoodBoard · Novo · 3D · Vídeo',
    description:
      'Quadro branco, pintura em pixel ou vetor, criador de personagens, estúdio 3D e edição de vídeo com VFX.',
    icon: Palette,
    iconName: 'palette',
    accentColor: '#EF4444',
  },
  {
    id: 'literario',
    label: 'Literário',
    subtitle: 'Manuscrito · Bíblia · Personagens · Cronologia · Mapas · Dicionário · Ideias',
    description:
      'Ateliê literário completo para manuscritos, bíblia do mundo, fichas de personagens, cronologia, atlas interativo, dicionários conlang e central de ideias.',
    icon: BookOpen,
    iconName: 'book-open',
    accentColor: '#F59E0B',
  },
  {
    id: 'biblioteca',
    label: 'Biblioteca',
    subtitle: 'Lendo Agora · Estantes · Destaques & PDF',
    description:
      'Estante digital, leitor PDF/EPUB com anotações, fila de leitura e caderno unificado de destaques.',
    icon: BookMarked,
    iconName: 'book-marked',
    accentColor: '#818CF8',
  },
  {
    id: 'musico',
    label: 'Músico',
    subtitle: 'Estúdio · Áudio · SFX · Álbuns Vinil',
    description:
      'Estúdio musical (DAW, Piano-Roll e Sequenciador), editor de áudio & equalização, banco de SFX em pastas e vitrola de vinil.',
    icon: Music,
    iconName: 'music',
    accentColor: '#F472B6',
  },
  {
    id: 'pontual',
    label: 'Pontual',
    subtitle: 'Hoje · Calendário · Afazeres · Estudos',
    description:
      'Rotina diária, agenda, tarefas e hub de estudos completo com horários, professores, materiais e lousa.',
    icon: Calendar,
    iconName: 'calendar',
    accentColor: '#38BDF8',
  },
  {
    id: 'quime',
    label: 'Quimê',
    subtitle: 'Vila Cozy · Canvas 2D · RPG Maker MZ',
    description:
      'Espaço jogável 2D com clima aconchegante, sprites e tilesets nativos do RPG Maker MZ e Y-sorting real.',
    icon: Sprout,
    iconName: 'sprout',
    accentColor: '#4ADE80',
  },
];

export const ART_MODULE_MAP: Record<ArtModuleId, ArtModuleMeta> = Object.fromEntries(
  ART_MODULES.map((m) => [m.id, m])
) as Record<ArtModuleId, ArtModuleMeta>;

export const DEFAULT_SPACE_ICON = 'sparkles';

export const SPACE_ICON_PRESETS: Array<{ id: string; label: string }> = [
  { id: 'sparkles', label: 'Estrela' },
  { id: 'compass', label: 'Bússola' },
  { id: 'globe', label: 'Mundo' },
  { id: 'book-open', label: 'Livro' },
  { id: 'palette', label: 'Arte' },
  { id: 'music', label: 'Música' },
  { id: 'calendar', label: 'Agenda' },
  { id: 'layers', label: 'Acervo' },
];

export function resolveSpaceIcon(u?: Pick<Universe, 'autoIcon'> | null): string {
  return u?.autoIcon?.trim() || DEFAULT_SPACE_ICON;
}

export function getArtModuleMeta(id: ArtModuleId): ArtModuleMeta {
  return ART_MODULE_MAP[id] || ART_MODULES[0];
}

export function getModuleAccentCss(id: ArtModuleId): string {
  if (id === 'base') return 'var(--odira-mod-base-color, #A855F7)';
  if (id === 'musico') return 'var(--odira-mod-musico-color, #F472B6)';
  return getArtModuleMeta(id).accentColor;
}

export function nextDefaultSpaceName(existingUniverses: Array<{ name: string }>): string {
  const used = new Set(existingUniverses.map((u) => u.name.trim().toLowerCase()));
  let idx = existingUniverses.length + 1;
  while (used.has(`espaço ${idx}`) || used.has(`espaco ${idx}`)) {
    idx += 1;
  }
  return `Espaço ${idx}`;
}
