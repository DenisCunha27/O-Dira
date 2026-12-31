import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Calendar,
  Clock,
  Download,
  FilePlus,
  GitFork,
  Highlighter,
  Home,
  Image as ImageIcon,
  Languages,
  Layers,
  LayoutGrid,
  Lightbulb,
  Map as MapIcon,
  Maximize2,
  MessageSquare,
  Music2,
  Palette,
  Pause,
  PenTool,
  Play,
  Search,
  Settings,
  Sprout,
  Sun,
  Users,
  X,
} from 'lucide-react';
import type {
  ActiveSection,
  AppSettings,
  ArtModuleId,
  GalleryMediaItem,
  GenealogyTree,
  LibraryBook,
  LibrarySubTool,
  MusicTrack,
  TimelineEvent,
  Universe,
  VaultDatabase,
  VaultNote,
  WorldMap,
} from '../../core/types/vault';
import { CALENDAR_SECTION_LABELS, ENTITY_TYPE_LABELS } from '../../core/types/vault';
import { getEntitySingular, getSectionLabel } from '../../core/data/settingsDefaults';
import {
  LIBRARY_MODES,
  LITERARY_MODES,
  MUSIC_MODES,
  MUSIC_STUDIO_SUBTABS_REGISTRY,
  PONTUAL_MODES,
  STUDY_SUBTABS_REGISTRY,
  VISUAL_MODES,
} from '../../core/registry/moduleModesRegistry';
import { ART_MODULES } from '../../core/registry/workspaceFormats';
import { fuzzySearchNotes, normalizeText } from '../utils/vaultLogic';
import { useGlobalAudio } from '../../core/contexts/GlobalAudioContext';
import { AccessibleTooltip } from '../ui';

export interface GlobalSearchTarget {
  universeId: string;
  moduleId: ArtModuleId;
  subTool?: string;
  subTab?: string;
  itemType:
    | 'space'
    | 'module'
    | 'mode'
    | 'note'
    | 'bible'
    | 'map'
    | 'event'
    | 'book'
    | 'highlight'
    | 'dictionary'
    | 'quicknote'
    | 'mindmap'
    | 'moodboard'
    | 'gallery'
    | 'track'
    | 'album'
    | 'sfx'
    | 'study'
    | 'task';
  itemId?: string;
}

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  vault?: VaultDatabase;
  onNavigateTarget?: (target: GlobalSearchTarget) => void;
  universes?: Universe[];
  activeUniverseId?: string;
  notes?: VaultNote[];
  books?: LibraryBook[];
  galleryItems?: GalleryMediaItem[];
  tracks?: MusicTrack[];
  events?: TimelineEvent[];
  maps?: WorldMap[];
  trees?: GenealogyTree[];
  settings?: AppSettings;
  zenMode?: boolean;
  onToggleFocus: () => void;
  onOpenNewUniverse?: () => void;
  onSwitchUniverse?: (id: string) => void;
  onSelectModule?: (mod: ArtModuleId) => void;
  onSelectLibraryTool?: (tool: LibrarySubTool) => void;
  onSelectBook?: (bookId: string) => void;
  onSelectNote?: (noteId: string) => void;
  onNavigate: (section: ActiveSection) => void;
  onOpenNewNote: () => void;
  onOpenQuickCapture: () => void;
  onExportJson: () => void;
  onToggleTheme?: () => void;
}

interface PaletteEntry {
  id: string;
  group: string;
  label: string;
  meta: string;
  icon:
    | 'note'
    | 'character'
    | 'action'
    | 'event'
    | 'map'
    | 'member'
    | 'space'
    | 'module'
    | 'book'
    | 'highlight'
    | 'dictionary'
    | 'idea'
    | 'gallery'
    | 'music'
    | 'game'
    | 'chat'
    | 'dice';
  onRun: () => void;
}

export function CommandPalette({
  open,
  onClose,
  vault,
  onNavigateTarget,
  universes = [],
  activeUniverseId,
  notes = [],
  books = [],
  galleryItems = [],
  tracks = [],
  events = [],
  maps = [],
  trees = [],
  settings,
  zenMode = false,
  onToggleFocus,
  onOpenNewUniverse,
  onSwitchUniverse,
  onSelectModule,
  onSelectLibraryTool,
  onSelectBook,
  onSelectNote,
  onNavigate,
  onOpenNewNote,
  onOpenQuickCapture,
  onExportJson,
  onToggleTheme,
}: CommandPaletteProps) {
  const audio = useGlobalAudio();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const timer = setTimeout(() => inputRef.current?.focus(), 20);
    const onWinKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onWinKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onWinKey);
    };
  }, [open]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const q = normalizeText(query);
    const list: PaletteEntry[] = [];
    const allUniverses = vault ? vault.universes : universes;
    const resolvedActiveUniverseId = activeUniverseId || vault?.activeUniverseId || allUniverses[0]?.id || '';
    const spaceNameById = new Map<string, string>(allUniverses.map((u) => [u.id, u.name]));
    const getSpaceName = (uid?: string) =>
      (uid && spaceNameById.get(uid)) || (uid === 'local' ? 'Global' : 'Espaço');

    const runTarget = (target: GlobalSearchTarget, legacyFallback: () => void) => {
      if (onNavigateTarget) {
        onNavigateTarget(target);
      } else {
        legacyFallback();
      }
      onClose();
    };

    // 1. Espaços
    if (allUniverses.length > 0 && (onNavigateTarget || onSwitchUniverse)) {
      for (const u of allUniverses) {
        if (!q || normalizeText(`${u.name} ${u.genre || ''} ${u.tagline || ''}`).includes(q)) {
          list.push({
            id: `space_${u.id}`,
            group: 'Espaços',
            label: u.name,
            meta: u.id === resolvedActiveUniverseId ? `${u.name} · Espaço ativo` : u.tagline || 'Alternar espaço',
            icon: 'space',
            onRun: () =>
              runTarget(
                {
                  universeId: u.id,
                  moduleId: 'base',
                  itemType: 'space',
                  itemId: u.id,
                },
                () => onSwitchUniverse?.(u.id)
              ),
          });
        }
      }
    }

    // 2. Módulos & Modos (todos os módulos sempre disponíveis em qualquer espaço)
    if (vault && onNavigateTarget) {
      for (const u of allUniverses) {
        const isCurrentSpace = u.id === resolvedActiveUniverseId;
        if (!q && !isCurrentSpace) continue;
        for (const modMeta of ART_MODULES) {
          const modId = modMeta.id;
          if (!q || normalizeText(`${u.name} ${modMeta.label} ${modMeta.subtitle}`).includes(q)) {
            list.push({
              id: `mod_${u.id}_${modId}`,
              group: 'Módulos',
              label: modMeta.label,
              meta: `${u.name} > ${modMeta.label}`,
              icon: 'module',
              onRun: () =>
                runTarget(
                  {
                    universeId: u.id,
                    moduleId: modId,
                    itemType: 'module',
                    itemId: modId,
                  },
                  () => onSelectModule?.(modId)
                ),
            });
          }

          if (!q) continue;
          const modeList =
            modId === 'literario'
              ? LITERARY_MODES.map((m) => ({
                  id: m.id,
                  label: m.label,
                  keywords:
                    m.id === 'biblia' ||
                    m.id === 'personagens' ||
                    m.id === 'cronologia' ||
                    m.id === 'mapas' ||
                    m.id === 'dicionario'
                      ? `worldbuilding ${m.desc || ''}`
                      : m.id === 'ideias'
                        ? `notas rapidas mapa mental ${m.desc || ''}`
                        : m.desc || '',
                }))
              : modId === 'biblioteca'
                ? LIBRARY_MODES.map((m) => ({
                    id: m.id,
                    label: m.label,
                    keywords: `biblioteca leitura pdf epub ${m.desc || ''}`,
                  }))
                : modId === 'visual'
                  ? VISUAL_MODES.map((m) => ({ id: m.id, label: m.label, keywords: m.desc || '' }))
                  : modId === 'musico'
                    ? MUSIC_MODES.map((m) => ({ id: m.id, label: m.label, keywords: m.desc || '' }))
                    : modId === 'pontual'
                      ? PONTUAL_MODES.map((p) => ({
                          id: p.id,
                          label: CALENDAR_SECTION_LABELS[p.id],
                          keywords: '',
                        }))
                      : [];

          for (const mode of modeList) {
            if (normalizeText(`${u.name} ${modMeta.label} ${mode.label} ${mode.keywords}`).includes(q)) {
              list.push({
                id: `mode_${u.id}_${modId}_${mode.id}`,
                group: 'Modos & Abas',
                label: mode.label,
                meta: `${u.name} > ${modMeta.label} > ${mode.label}`,
                icon: modId === 'biblioteca' ? 'book' : 'module',
                onRun: () =>
                  runTarget(
                    {
                      universeId: u.id,
                      moduleId: modId,
                      subTool: mode.id,
                      itemType: 'mode',
                      itemId: mode.id,
                    },
                    () => {
                      onSelectModule?.(modId);
                      if (modId === 'biblioteca') {
                        onSelectLibraryTool?.(mode.id as LibrarySubTool);
                      }
                    }
                  ),
              });
            }
          }

          if (modId === 'pontual') {
            for (const sub of STUDY_SUBTABS_REGISTRY) {
              if (normalizeText(`${u.name} estudos ${sub.label}`).includes(q)) {
                list.push({
                  id: `study_sub_${u.id}_${sub.id}`,
                  group: 'Modos & Abas',
                  label: `Estudos · ${sub.label}`,
                  meta: `${u.name} > Pontual > Estudos > ${sub.label}`,
                  icon: 'module',
                  onRun: () =>
                    runTarget(
                      {
                        universeId: u.id,
                        moduleId: 'pontual',
                        subTool: 'cal_estudos',
                        subTab: sub.id,
                        itemType: 'mode',
                        itemId: sub.id,
                      },
                      () => onSelectModule?.('pontual')
                    ),
                });
              }
            }
          }

          if (modId === 'musico') {
            for (const sub of MUSIC_STUDIO_SUBTABS_REGISTRY) {
              if (normalizeText(`${u.name} musico estudio ${sub.label} ${sub.sub}`).includes(q)) {
                list.push({
                  id: `mus_sub_${u.id}_${sub.id}`,
                  group: 'Modos & Abas',
                  label: `Estúdio · ${sub.label}`,
                  meta: `${u.name} > Músico > Estúdio > ${sub.label}`,
                  icon: 'music',
                  onRun: () =>
                    runTarget(
                      {
                        universeId: u.id,
                        moduleId: 'musico',
                        subTool: 'estudio',
                        subTab: sub.id,
                        itemType: 'mode',
                        itemId: sub.id,
                      },
                      () => onSelectModule?.('musico')
                    ),
                });
              }
            }
          }
        }
      }
    } else if (onSelectModule) {
      for (const mod of ART_MODULES) {
        if (!q || normalizeText(`${mod.label} ${mod.subtitle}`).includes(q)) {
          list.push({
            id: `mod_${mod.id}`,
            group: 'Módulos',
            label: `Módulo ${mod.label}`,
            meta: mod.subtitle,
            icon: 'module',
            onRun: () => {
              onSelectModule(mod.id);
              onClose();
            },
          });
        }
      }
    }

    // 3. Documentos & Personagens (todos os espaços quando vault está disponível)
    const allNotes = vault ? vault.notes : notes;
    const noteHits = fuzzySearchNotes(query, allNotes).slice(0, q ? 10 : 4);
    for (const hit of noteHits) {
      const spaceName = getSpaceName(hit.note.universeId);
      const isCharacter = hit.note.type === 'personagem';
      const typeLabel = settings ? getEntitySingular(settings, hit.note.type) : ENTITY_TYPE_LABELS[hit.note.type];
      list.push({
        id: `note_${hit.note.id}`,
        group: isCharacter ? 'Personagens' : 'Documentos & Fichas',
        label: hit.note.title,
        meta: isCharacter
          ? `${spaceName} > Literário > Personagens`
          : `${spaceName} > Literário > Manuscrito · ${typeLabel}`,
        icon: isCharacter ? 'character' : 'note',
        onRun: () =>
          runTarget(
            {
              universeId: hit.note.universeId,
              moduleId: 'literario',
              subTool: isCharacter ? 'personagens' : 'documentos',
              ...(isCharacter ? { subTab: 'personagens' } : {}),
              itemType: 'note',
              itemId: hit.note.id,
            },
            () => onSelectNote?.(hit.note.id)
          ),
      });
    }

    // 4. Biblioteca (Livros & Destaques) e Ideias (Mapas Mentais)
    if (vault) {
      for (const u of allUniverses) {
        const lib = vault.libraryData?.[u.id];
        if (!lib) continue;
        for (const b of lib.books || []) {
          if (q && normalizeText(`${u.name} ${b.title} ${b.author || ''} ${(b.tags || []).join(' ')}`).includes(q)) {
            list.push({
              id: `book_${u.id}_${b.id}`,
              group: 'Biblioteca',
              label: b.title,
              meta: `${u.name} > Biblioteca > Estantes${b.author ? ` · ${b.author}` : ''}`,
              icon: 'book',
              onRun: () =>
                runTarget(
                  {
                    universeId: u.id,
                    moduleId: 'biblioteca',
                    subTool: 'estante',
                    itemType: 'book',
                    itemId: b.id,
                  },
                  () => {
                    onSelectModule?.('biblioteca');
                    onSelectLibraryTool?.('estante');
                    onSelectBook?.(b.id);
                  }
                ),
            });
          }
          if (q) {
            for (const ann of b.annotations || []) {
              const annText = (ann.quote || ann.note || '').trim();
              if (annText && normalizeText(`${b.title} ${ann.quote || ''} ${ann.note || ''}`).includes(q)) {
                list.push({
                  id: `ann_${u.id}_${b.id}_${ann.id}`,
                  group: 'Destaques da Biblioteca',
                  label: annText.length > 70 ? `${annText.slice(0, 70)}…` : annText,
                  meta: `${u.name} > Biblioteca > Destaques · ${b.title}`,
                  icon: 'highlight',
                  onRun: () =>
                    runTarget(
                      {
                        universeId: u.id,
                        moduleId: 'biblioteca',
                        subTool: 'anotacoes',
                        itemType: 'highlight',
                        itemId: b.id,
                      },
                      () => {
                        onSelectModule?.('biblioteca');
                        onSelectLibraryTool?.('anotacoes');
                      }
                    ),
                });
              }
            }
          }
        }
        for (const mm of lib.mindMaps || []) {
          if (q && normalizeText(`${u.name} ${mm.name}`).includes(q)) {
            list.push({
              id: `mm_${u.id}_${mm.id}`,
              group: 'Ideias & Mapas Mentais',
              label: mm.name,
              meta: `${u.name} > Literário > Ideias > Mapa Mental`,
              icon: 'idea',
              onRun: () =>
                runTarget(
                  {
                    universeId: u.id,
                    moduleId: 'literario',
                    subTool: 'ideias',
                    subTab: 'mapa_mental',
                    itemType: 'mindmap',
                    itemId: mm.id,
                  },
                  () => onSelectModule?.('literario')
                ),
            });
          }
        }
      }
    } else if (books.length > 0 && onSelectBook) {
      for (const b of books) {
        if (q && normalizeText(`${b.title} ${b.author || ''}`).includes(q)) {
          list.push({
            id: `book_${b.id}`,
            group: 'Biblioteca',
            label: b.title,
            meta: b.author || b.format.toUpperCase(),
            icon: 'book',
            onRun: () => {
              onSelectModule?.('biblioteca');
              onSelectLibraryTool?.('estante');
              onSelectBook(b.id);
              onClose();
            },
          });
        }
      }
    }

    // 5. Demais itens indexados em todos os espaços (quando pesquisando)
    if (q) {
      if (vault) {
        // Entidades Unificadas (nome, apelidos/aliases e tags)
        const seenEntityIds = new Set<string>();
        for (const ent of vault.entities || []) {
          seenEntityIds.add(ent.id);
          if (
            normalizeText(
              `${ent.name} ${(ent.aliases || []).join(' ')} ${(ent.tags || []).join(' ')} ${ent.type} ${ent.summary || ''}`
            ).includes(q)
          ) {
            const targetUniverseId =
              ent.universeId === 'local' ? resolvedActiveUniverseId : ent.universeId;
            list.push({
              id: `entity_${ent.id}`,
              group: 'Entidades do Universo',
              label: ent.name,
              meta: `${getSpaceName(ent.universeId)} · ${ent.type}${
                ent.aliases.length > 0 ? ` · ${ent.aliases.slice(0, 2).join(', ')}` : ''
              }${ent.tags.length > 0 ? ` · #${ent.tags.slice(0, 2).join(' #')}` : ''}`,
              icon: ent.type === 'personagem' ? 'character' : 'note',
              onRun: () =>
                runTarget(
                  {
                    universeId: targetUniverseId,
                    moduleId: 'literario',
                    subTool: 'biblia',
                    subTab: 'biblia',
                    itemType: 'bible',
                    itemId: ent.id,
                  },
                  () => onSelectModule?.('literario')
                ),
            });
          }
        }

        // Bíblia do Mundo (inclui 'local', evitando duplicar se já estiver em entities)
        for (const entry of vault.worldBibleEntries || []) {
          if (seenEntityIds.has(entry.id)) continue;
          if (normalizeText(`${entry.title} ${entry.category} ${entry.summary || ''} ${(entry.tags || []).join(' ')}`).includes(q)) {
            const targetUniverseId =
              entry.universeId === 'local' ? resolvedActiveUniverseId : entry.universeId;
            list.push({
              id: `bible_${entry.id}`,
              group: 'Bíblia do Mundo',
              label: entry.title,
              meta: `${getSpaceName(entry.universeId)} > Literário > Bíblia > ${entry.title}`,
              icon: 'note',
              onRun: () =>
                runTarget(
                  {
                    universeId: targetUniverseId,
                    moduleId: 'literario',
                    subTool: 'biblia',
                    subTab: 'biblia',
                    itemType: 'bible',
                    itemId: entry.id,
                  },
                  () => onSelectModule?.('literario')
                ),
            });
          }
        }

        // Dicionários Conlang
        for (const dict of vault.conlangDictionaries || []) {
          const targetUniverseId =
            dict.universeId === 'local' ? resolvedActiveUniverseId : dict.universeId;
          const wordsMatch = (dict.entries || [])
            .slice(0, 60)
            .map((e) => `${e.word} ${e.translation} ${e.root}`)
            .join(' ');
          if (normalizeText(`${dict.name} ${dict.family || ''} ${dict.description || ''} ${wordsMatch}`).includes(q)) {
            list.push({
              id: `dict_${dict.id}`,
              group: 'Dicionário Conlang',
              label: dict.name,
              meta: `${getSpaceName(dict.universeId)} > Literário > Dicionário${dict.family ? ` · ${dict.family}` : ''}`,
              icon: 'dictionary',
              onRun: () =>
                runTarget(
                  {
                    universeId: targetUniverseId,
                    moduleId: 'literario',
                    subTool: 'dicionario',
                    subTab: 'dicionario',
                    itemType: 'dictionary',
                    itemId: dict.id,
                  },
                  () => onSelectModule?.('literario')
                ),
            });
          }
        }

        // Notas Rápidas (Ideias)
        for (const qn of vault.quickNotes || []) {
          if (normalizeText(qn.text).includes(q)) {
            const targetUniverseId =
              qn.universeId && qn.universeId !== 'local'
                ? qn.universeId
                : resolvedActiveUniverseId;
            list.push({
              id: `qn_${qn.id}`,
              group: 'Ideias & Mapas Mentais',
              label: qn.text.length > 72 ? `${qn.text.slice(0, 72)}…` : qn.text,
              meta: `${getSpaceName(qn.universeId)} > Literário > Ideias > Notas Rápidas`,
              icon: 'idea',
              onRun: () =>
                runTarget(
                  {
                    universeId: targetUniverseId,
                    moduleId: 'literario',
                    subTool: 'ideias',
                    subTab: 'notas',
                    itemType: 'quicknote',
                    itemId: qn.id,
                  },
                  () => onSelectModule?.('literario')
                ),
            });
          }
        }

        // Visual, Músico e Pontual por espaço
        for (const u of allUniverses) {
          const vis = vault.visualData?.[u.id];
          for (const mb of vis?.moodboards || []) {
            if (normalizeText(`${u.name} ${mb.name}`).includes(q)) {
              list.push({
                id: `mb_${u.id}_${mb.id}`,
                group: 'MoodBoards',
                label: mb.name,
                meta: `${u.name} > Visual > MoodBoard > ${mb.name}`,
                icon: 'gallery',
                onRun: () =>
                  runTarget(
                    {
                      universeId: u.id,
                      moduleId: 'visual',
                      subTool: 'moodboard',
                      itemType: 'moodboard',
                      itemId: mb.id,
                    },
                    () => onSelectModule?.('visual')
                  ),
              });
            }
          }

          const gal = vault.galleryData?.[u.id];
          for (const item of gal?.items || []) {
            if (normalizeText(`${u.name} ${item.name} ${item.kind} ${(item.tags || []).join(' ')}`).includes(q)) {
              list.push({
                id: `gal_${u.id}_${item.id}`,
                group: 'Galeria Visual',
                label: item.name,
                meta: `${u.name} > Visual > Galeria > ${item.name}`,
                icon: 'gallery',
                onRun: () =>
                  runTarget(
                    {
                      universeId: u.id,
                      moduleId: 'visual',
                      subTool: 'galeria',
                      itemType: 'gallery',
                      itemId: item.id,
                    },
                    () => onSelectModule?.('visual')
                  ),
              });
            }
          }

          const mus = vault.musicData?.[u.id];
          for (const tr of mus?.tracks || []) {
            if (normalizeText(`${u.name} ${tr.title} ${tr.artist || ''}`).includes(q)) {
              list.push({
                id: `trk_${u.id}_${tr.id}`,
                group: 'Músico',
                label: tr.title,
                meta: `${u.name} > Músico > Vitrola > ${tr.title}`,
                icon: 'music',
                onRun: () =>
                  runTarget(
                    {
                      universeId: u.id,
                      moduleId: 'musico',
                      subTool: 'albuns',
                      itemType: 'track',
                      itemId: tr.id,
                    },
                    () => onSelectModule?.('musico')
                  ),
              });
            }
          }
          for (const alb of mus?.albums || []) {
            if (normalizeText(`${u.name} ${alb.title} ${alb.artist || ''}`).includes(q)) {
              list.push({
                id: `alb_${u.id}_${alb.id}`,
                group: 'Músico',
                label: alb.title,
                meta: `${u.name} > Músico > Vinil${alb.artist ? ` · ${alb.artist}` : ''}`,
                icon: 'music',
                onRun: () =>
                  runTarget(
                    {
                      universeId: u.id,
                      moduleId: 'musico',
                      subTool: 'albuns',
                      itemType: 'album',
                      itemId: alb.id,
                    },
                    () => onSelectModule?.('musico')
                  ),
              });
            }
          }
          for (const sfx of mus?.sfxItems || []) {
            if (normalizeText(`${u.name} ${sfx.name} ${sfx.category || ''}`).includes(q)) {
              list.push({
                id: `sfx_${u.id}_${sfx.id}`,
                group: 'Músico · SFX',
                label: sfx.name,
                meta: `${u.name} > Músico > Banco SFX`,
                icon: 'music',
                onRun: () =>
                  runTarget(
                    {
                      universeId: u.id,
                      moduleId: 'musico',
                      subTool: 'banco_sfx',
                      itemType: 'sfx',
                      itemId: sfx.id,
                    },
                    () => onSelectModule?.('musico')
                  ),
              });
            }
          }

          const cal = vault.calendarData?.[u.id];
          for (const todo of cal?.todos || []) {
            if (normalizeText(`${u.name} ${todo.text} ${todo.subject || ''}`).includes(q)) {
              list.push({
                id: `todo_${u.id}_${todo.id}`,
                group: 'Tarefas & Agenda',
                label: todo.text,
                meta: `${u.name} > Pontual > Tarefas > ${todo.text}`,
                icon: 'action',
                onRun: () =>
                  runTarget(
                    {
                      universeId: u.id,
                      moduleId: 'pontual',
                      subTool: 'cal_tarefas',
                      itemType: 'task',
                      itemId: todo.id,
                    },
                    () => onNavigate('diario')
                  ),
              });
            }
          }
          for (const cev of cal?.events || []) {
            if (normalizeText(`${u.name} ${cev.title} ${cev.notes || ''}`).includes(q)) {
              list.push({
                id: `cev_${u.id}_${cev.id}`,
                group: 'Tarefas & Agenda',
                label: cev.title,
                meta: `${u.name} > Pontual > Agenda · ${cev.date}`,
                icon: 'event',
                onRun: () =>
                  runTarget(
                    {
                      universeId: u.id,
                      moduleId: 'pontual',
                      subTool: 'cal_agenda',
                      itemType: 'event',
                      itemId: cev.id,
                    },
                    () => onNavigate('diario')
                  ),
              });
            }
          }
          for (const sdoc of cal?.studyDocs || []) {
            if (normalizeText(`${u.name} ${sdoc.title} ${sdoc.subject || ''}`).includes(q)) {
              list.push({
                id: `sdoc_${u.id}_${sdoc.id}`,
                group: 'Estudos',
                label: sdoc.title,
                meta: `${u.name} > Pontual > Estudos > Materiais`,
                icon: 'note',
                onRun: () =>
                  runTarget(
                    {
                      universeId: u.id,
                      moduleId: 'pontual',
                      subTool: 'cal_estudos',
                      subTab: 'materiais',
                      itemType: 'study',
                      itemId: sdoc.id,
                    },
                    () => onSelectModule?.('pontual')
                  ),
              });
            }
          }
          for (const prof of cal?.professors || []) {
            if (normalizeText(`${u.name} ${prof.name} ${prof.subject || ''}`).includes(q)) {
              list.push({
                id: `prof_${u.id}_${prof.id}`,
                group: 'Estudos',
                label: prof.name,
                meta: `${u.name} > Pontual > Estudos > Professores${prof.subject ? ` · ${prof.subject}` : ''}`,
                icon: 'character',
                onRun: () =>
                  runTarget(
                    {
                      universeId: u.id,
                      moduleId: 'pontual',
                      subTool: 'cal_estudos',
                      subTab: 'professores',
                      itemType: 'study',
                      itemId: prof.id,
                    },
                    () => onSelectModule?.('pontual')
                  ),
              });
            }
          }
        }

        // Tarefas avulsas (standaloneTasks)
        for (const task of vault.standaloneTasks || []) {
          if (normalizeText(task.text).includes(q)) {
            list.push({
              id: `stask_${task.id}`,
              group: 'Tarefas & Agenda',
              label: task.text,
              meta: `${getSpaceName(task.universeId)} > Pontual > Tarefas > ${task.text}`,
              icon: 'action',
              onRun: () =>
                runTarget(
                  {
                    universeId: task.universeId,
                    moduleId: 'pontual',
                    subTool: 'cal_tarefas',
                    itemType: 'task',
                    itemId: task.id,
                  },
                  () => onNavigate('diario')
                ),
            });
          }
        }
      } else {
        for (const item of galleryItems) {
          if (normalizeText(`${item.name} ${item.kind} ${(item.tags || []).join(' ')}`).includes(q)) {
            list.push({
              id: `gal_${item.id}`,
              group: 'Galeria Visual',
              label: item.name,
              meta: item.kind,
              icon: 'gallery',
              onRun: () => {
                onSelectModule?.('visual');
                onClose();
              },
            });
          }
        }
        for (const tr of tracks) {
          if (normalizeText(tr.title).includes(q)) {
            list.push({
              id: `trk_${tr.id}`,
              group: 'Músico',
              label: tr.title,
              meta: 'Faixa de áudio',
              icon: 'music',
              onRun: () => {
                onSelectModule?.('musico');
                onClose();
              },
            });
          }
        }
      }

      const allEvents = vault ? vault.timelineEvents : events;
      for (const ev of allEvents) {
        if (normalizeText(`${ev.title} ${ev.dateLabel} ${ev.track}`).includes(q)) {
          list.push({
            id: `ev_${ev.id}`,
            group: 'Cronologia',
            label: ev.title,
            meta: `${getSpaceName(ev.universeId)} > Literário > Cronologia · ${ev.dateLabel}`,
            icon: 'event',
            onRun: () =>
              runTarget(
                {
                  universeId: ev.universeId,
                  moduleId: 'literario',
                  subTool: 'cronologia',
                  subTab: 'cronologia',
                  itemType: 'event',
                  itemId: ev.id,
                },
                () => onNavigate('cronologia')
              ),
          });
        }
      }

      const allMaps = vault ? vault.maps : maps;
      for (const m of allMaps) {
        if (normalizeText(`${m.name} ${m.subtitle || ''}`).includes(q)) {
          list.push({
            id: `map_${m.id}`,
            group: 'Atlas e Mapas',
            label: m.name,
            meta: `${getSpaceName(m.universeId)} > Literário > Mapas > ${m.name}`,
            icon: 'map',
            onRun: () =>
              runTarget(
                {
                  universeId: m.universeId,
                  moduleId: 'literario',
                  subTool: 'mapas',
                  subTab: 'mapas',
                  itemType: 'map',
                  itemId: m.id,
                },
                () => onNavigate('mapas')
              ),
          });
        }
        for (const pin of m.pins || []) {
          if (normalizeText(`${pin.label} ${pin.region}`).includes(q)) {
            list.push({
              id: `pin_${pin.id}`,
              group: 'Atlas e Pinos',
              label: pin.label,
              meta: `${getSpaceName(m.universeId)} > Literário > Mapas > ${m.name} · ${pin.region}`,
              icon: 'map',
              onRun: () =>
                runTarget(
                  {
                    universeId: m.universeId,
                    moduleId: 'literario',
                    subTool: 'mapas',
                    subTab: 'mapas',
                    itemType: 'map',
                    itemId: m.id,
                  },
                  () => onNavigate('mapas')
                ),
            });
          }
        }
      }

      const allTrees = vault ? vault.genealogyTrees : trees;
      for (const t of allTrees) {
        for (const member of t.members) {
          if (normalizeText(`${member.name} ${member.house} ${member.epithet}`).includes(q)) {
            list.push({
              id: `gm_${member.id}`,
              group: 'Genealogia',
              label: member.name,
              meta: `${getSpaceName(t.universeId)} > Genealogia > ${member.house}`,
              icon: 'member',
              onRun: () => {
                if (member.linkedNoteId) {
                  runTarget(
                    {
                      universeId: t.universeId,
                      moduleId: 'literario',
                      subTool: 'documentos',
                      itemType: 'note',
                      itemId: member.linkedNoteId,
                    },
                    () => onSelectNote?.(member.linkedNoteId!)
                  );
                } else {
                  runTarget(
                    {
                      universeId: t.universeId,
                      moduleId: 'visual',
                      subTool: 'moodboard',
                      itemType: 'moodboard',
                      itemId: t.id,
                    },
                    () => onSelectModule?.('visual')
                  );
                }
              },
            });
          }
        }
      }
    }

    // 6. Ações rápidas & Navegação
    const actions: PaletteEntry[] = [
      {
        id: 'act_new_note',
        group: 'Ações rápidas',
        label: 'Criar novo documento',
        meta: 'Documento em branco',
        icon: 'action',
        onRun: () => {
          onClose();
          onOpenNewNote();
        },
      },
      {
        id: 'act_capture',
        group: 'Ações rápidas',
        label: 'Captura rápida',
        meta: 'Ctrl+Shift+N',
        icon: 'action',
        onRun: () => {
          onClose();
          onOpenQuickCapture();
        },
      },
      {
        id: 'act_chat',
        group: 'Ações rápidas',
        label: 'Abrir Chat Global em Tempo Real',
        meta: 'Mensagens, anexos e convites de partida',
        icon: 'chat',
        onRun: () => {
          onNavigate('chat');
          onClose();
        },
      },
      {
        id: 'act_settings',
        group: 'Ações rápidas',
        label: 'Abrir Configurações',
        meta: 'Aparência, temas, nuvem e cautela',
        icon: 'action',
        onRun: () => {
          onNavigate('configuracoes');
          onClose();
        },
      },
      {
        id: 'act_export',
        group: 'Ações rápidas',
        label: 'Exportar cofre (.json)',
        meta: 'Cópia local dos espaços e configurações',
        icon: 'action',
        onRun: () => {
          onExportJson();
          onClose();
        },
      },
      ...(onOpenNewUniverse
        ? [
            {
              id: 'act_new_space',
              group: 'Ações rápidas',
              label: 'Criar novo espaço',
              meta: 'Criar um novo espaço de trabalho',
              icon: 'space' as const,
              onRun: () => {
                onClose();
                onOpenNewUniverse();
              },
            },
          ]
        : []),
      {
        id: 'act_focus',
        group: 'Ações rápidas',
        label: zenMode ? 'Sair do modo foco (Zen)' : 'Alternar modo foco (Zen)',
        meta: 'Ctrl+Shift+F · Tela cheia sem barras',
        icon: 'action',
        onRun: () => {
          onToggleFocus();
          onClose();
        },
      },
      ...(
        [
          { id: 'cronologia', meta: 'Linha temporal e eras', icon: 'event' },
          { id: 'mapas', meta: 'Atlas interativo e desenho', icon: 'map' },
          { id: 'diario', meta: 'Calendário e afazeres', icon: 'action' },
        ] as const
      ).map((s) => ({
        id: `nav_${s.id}`,
        group: 'Ferramentas',
        label: `Ir para ${settings ? getSectionLabel(settings, s.id) : s.id}`,
        meta: s.meta,
        icon: s.icon,
        onRun: () => {
          onNavigate(s.id);
          onClose();
        },
      })),
    ];

    for (const act of actions) {
      if (!q || normalizeText(`${act.label} ${act.meta}`).includes(q)) {
        list.push(act);
      }
    }

    return list.slice(0, 24);
  }, [
    query,
    vault,
    onNavigateTarget,
    universes,
    activeUniverseId,
    notes,
    books,
    galleryItems,
    tracks,
    events,
    maps,
    trees,
    settings,
    onClose,
    onExportJson,
    onNavigate,
    onOpenNewNote,
    onOpenQuickCapture,
    onSelectBook,
    onSelectLibraryTool,
    onSelectModule,
    onSelectNote,
    onSwitchUniverse,
    onToggleFocus,
    onOpenNewUniverse,
    zenMode,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const node = itemRefs.current[activeIndex];
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, open]);

  if (!open) return null;

  const renderIcon = (entry: PaletteEntry) => {
    if (entry.id === 'act_new_note') return <FilePlus className="w-4 h-4" />;
    if (entry.id === 'act_focus') return <Maximize2 className="w-4 h-4" />;
    if (entry.id === 'act_settings') return <Settings className="w-4 h-4" />;
    if (entry.id === 'act_export') return <Download className="w-4 h-4" />;
    if (entry.id === 'act_audio') return audio.isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />;
    if (entry.id === 'act_theme') return <Sun className="w-4 h-4" />;
    if (entry.id === 'nav_diario') return <Calendar className="w-4 h-4" />;
    if (entry.id === 'mod_base') return <Home className="w-4 h-4" />;
    if (entry.id === 'mod_visual') return <Palette className="w-4 h-4" />;
    if (entry.id === 'mod_biblioteca') return <BookMarked className="w-4 h-4" />;
    if (entry.id === 'mod_musico') return <Music2 className="w-4 h-4" />;
    if (entry.id === 'mod_pontual') return <Calendar className="w-4 h-4" />;
    if (entry.id === 'mod_quime') return <Sprout className="w-4 h-4" />;
    if (entry.icon === 'book') return <BookMarked className="w-4 h-4" />;
    if (entry.icon === 'highlight') return <Highlighter className="w-4 h-4" />;
    if (entry.icon === 'dictionary') return <Languages className="w-4 h-4" />;
    if (entry.icon === 'idea') return <Lightbulb className="w-4 h-4" />;
    if (entry.icon === 'character') return <Users className="w-4 h-4" />;
    if (entry.icon === 'space') return <Layers className="w-4 h-4" />;
    if (entry.icon === 'module') return <LayoutGrid className="w-4 h-4" />;
    if (entry.icon === 'gallery') return <ImageIcon className="w-4 h-4" />;
    if (entry.icon === 'music') return <Music2 className="w-4 h-4" />;
    if (entry.icon === 'chat') return <MessageSquare className="w-4 h-4" />;
    if (entry.icon === 'event') return <Clock className="w-4 h-4" />;
    if (entry.icon === 'map') return <MapIcon className="w-4 h-4" />;
    if (entry.icon === 'member') return <GitFork className="w-4 h-4" />;
    if (entry.icon === 'action') return <PenTool className="w-4 h-4" />;
    return <BookOpen className="w-4 h-4" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-black/45 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Busca global e comandos rápidos"
        className="w-full max-w-xl odira-surface-elevated odira-popover-enter border border-[var(--border-subtle)] rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--border-subtle)]">
          <Search className="w-4 h-4 text-[var(--text-secondary)] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((prev) => (entries.length ? (prev + 1) % entries.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((prev) =>
                  entries.length ? (prev - 1 + entries.length) % entries.length : 0
                );
              } else if (e.key === 'Enter' && entries[activeIndex]) {
                e.preventDefault();
                entries[activeIndex].onRun();
              }
            }}
            aria-label="Buscar em todos os espaços, módulos e itens"
            placeholder="Buscar em todos os espaços, módulos, itens ou comandos..."
            className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none"
          />
          <AccessibleTooltip content="Fechar busca" shortcut="Esc" side="left">
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar busca"
              className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
        </div>

        {/* Quick Controls Strip */}
        <div className="px-4 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/40 flex flex-wrap items-center gap-1.5 text-[11px]">
          <AccessibleTooltip content="Alternar reprodução da Vitrola" side="bottom">
            <button
              type="button"
              onClick={() => {
                void audio.togglePlayPause();
              }}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:bg-[var(--hover-tint)] text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {audio.isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{audio.isPlaying ? 'Pausar Vitrola' : 'Tocar Vitrola'}</span>
            </button>
          </AccessibleTooltip>
          {onToggleTheme && (
            <AccessibleTooltip content="Alternar entre tema claro e escuro" side="bottom">
              <button
                type="button"
                onClick={onToggleTheme}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:bg-[var(--hover-tint)] text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <Sun className="w-3 h-3" />
                <span>Alternar Tema</span>
              </button>
            </AccessibleTooltip>
          )}
        </div>

        <div
          role="listbox"
          aria-label="Resultados da busca"
          className="max-h-[58vh] overflow-y-auto py-2"
        >
          {entries.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-[var(--cg-ink-muted)]">
              Nenhum resultado encontrado para “{query}”.
            </div>
          ) : (
            entries.map((entry, idx) => {
              const showGroup = idx === 0 || entries[idx - 1].group !== entry.group;
              const isActive = idx === activeIndex;
              return (
                <div key={entry.id}>
                  {showGroup && (
                    <div className="px-4 pt-2.5 pb-1 text-[11px] font-medium text-[var(--cg-ink-muted)]">
                      {entry.group}
                    </div>
                  )}
                  <button
                    ref={(el) => {
                      itemRefs.current[idx] = el;
                    }}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={entry.onRun}
                    className={`w-full flex items-center justify-between gap-3 px-4 py-2 text-left text-sm transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                        : 'text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className="opacity-75 shrink-0">{renderIcon(entry)}</span>
                      <span className="truncate font-medium">{entry.label}</span>
                    </span>
                    <span className="text-xs text-[var(--cg-ink-muted)] truncate max-w-[200px] shrink-0">
                      {entry.meta}
                    </span>
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between px-4 py-2 border-t border-[var(--cg-border)] text-[11px] text-[var(--cg-ink-muted)]">
          <span>Use ↑ ↓ para navegar e Enter para abrir</span>
          <span className="font-mono">Ctrl+K · Esc</span>
        </div>
      </div>
    </div>
  );
}
