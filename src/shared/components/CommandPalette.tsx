import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Clock,
  Download,
  FilePlus,
  GitFork,
  Home,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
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
  Sun,
  Volume2,
  X,
} from 'lucide-react';
import type {
  ActiveSection,
  AppSettings,
  ArtModuleId,
  GalleryMediaItem,
  GenealogyTree,
  LibraryBook,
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
  LITERARY_MODES,
  MUSIC_MODES,
  MUSIC_STUDIO_SUBTABS_REGISTRY,
  PONTUAL_MODES,
  STUDY_SUBTABS_REGISTRY,
  VISUAL_MODES,
  WORLD_SUBTABS_REGISTRY,
} from '../../core/registry/moduleModesRegistry';
import { ART_MODULES, getArtModuleMeta, getUniverseModules } from '../../core/registry/workspaceFormats';
import { fuzzySearchNotes, normalizeText } from '../utils/vaultLogic';
import { playUiSound, toggleUiSound } from '../../services/uiSoundService';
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
    | 'mindmap'
    | 'moodboard'
    | 'gallery'
    | 'track'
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
  onOpenCrossSpace?: () => void;
  onOpenNewUniverse?: () => void;
  onSwitchUniverse?: (id: string) => void;
  onSelectModule?: (mod: ArtModuleId) => void;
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
    | 'action'
    | 'event'
    | 'map'
    | 'member'
    | 'space'
    | 'module'
    | 'book'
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
  onOpenCrossSpace,
  onOpenNewUniverse,
  onSwitchUniverse,
  onSelectModule,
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

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    playUiSound('palette');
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
          const mods = getUniverseModules(u);
          list.push({
            id: `space_${u.id}`,
            group: 'Espaços',
            label: u.name,
            meta: u.id === resolvedActiveUniverseId ? `${u.name} · Espaço ativo` : u.genre || 'Alternar espaço',
            icon: 'space',
            onRun: () =>
              runTarget(
                {
                  universeId: u.id,
                  moduleId: mods[0] || 'base',
                  itemType: 'space',
                  itemId: u.id,
                },
                () => onSwitchUniverse?.(u.id)
              ),
          });
        }
      }
    }

    // 2. Módulos & Modos (global quando pesquisando, e espaço ativo sempre disponível)
    if (vault && onNavigateTarget) {
      for (const u of allUniverses) {
        const isCurrentSpace = u.id === resolvedActiveUniverseId;
        if (!q && !isCurrentSpace) continue;
        const mods = getUniverseModules(u);
        for (const modId of mods) {
          const modMeta = getArtModuleMeta(modId);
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
              ? LITERARY_MODES
              : modId === 'visual'
                ? VISUAL_MODES
                : modId === 'musico'
                  ? MUSIC_MODES
                  : modId === 'pontual'
                    ? PONTUAL_MODES.map((p) => ({
                        id: p.id,
                        label: CALENDAR_SECTION_LABELS[p.id],
                      }))
                    : [];

          for (const mode of modeList) {
            if (normalizeText(`${u.name} ${modMeta.label} ${mode.label}`).includes(q)) {
              list.push({
                id: `mode_${u.id}_${modId}_${mode.id}`,
                group: 'Modos & Abas',
                label: mode.label,
                meta: `${u.name} > ${modMeta.label} > ${mode.label}`,
                icon: 'module',
                onRun: () =>
                  runTarget(
                    {
                      universeId: u.id,
                      moduleId: modId,
                      subTool: mode.id,
                      itemType: 'mode',
                      itemId: mode.id,
                    },
                    () => onSelectModule?.(modId)
                  ),
              });
            }
          }

          if (modId === 'literario') {
            for (const sub of WORLD_SUBTABS_REGISTRY) {
              if (normalizeText(`${u.name} worldbuilding ${sub.label} ${sub.desc || ''}`).includes(q)) {
                list.push({
                  id: `wb_sub_${u.id}_${sub.id}`,
                  group: 'Modos & Abas',
                  label: `WorldBuilding · ${sub.label}`,
                  meta: `${u.name} > Literário > WorldBuilding > ${sub.label}`,
                  icon: 'module',
                  onRun: () =>
                    runTarget(
                      {
                        universeId: u.id,
                        moduleId: 'literario',
                        subTool: 'worldbuilding',
                        subTab: sub.id,
                        itemType: 'mode',
                        itemId: sub.id,
                      },
                      () => onSelectModule?.('literario')
                    ),
                });
              }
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
      const typeLabel = settings ? getEntitySingular(settings, hit.note.type) : ENTITY_TYPE_LABELS[hit.note.type];
      list.push({
        id: `note_${hit.note.id}`,
        group: 'Documentos & Fichas',
        label: hit.note.title,
        meta: `${spaceName} > Literário > Documentos · ${typeLabel}`,
        icon: 'note',
        onRun: () =>
          runTarget(
            {
              universeId: hit.note.universeId,
              moduleId: 'literario',
              subTool: 'documentos',
              itemType: 'note',
              itemId: hit.note.id,
            },
            () => onSelectNote?.(hit.note.id)
          ),
      });
    }

    // 4. Livros da Biblioteca & Mapas Mentais (todos os espaços)
    if (vault) {
      for (const u of allUniverses) {
        const lib = vault.libraryData?.[u.id];
        if (!lib) continue;
        for (const b of lib.books || []) {
          if (q && normalizeText(`${u.name} ${b.title} ${b.author || ''}`).includes(q)) {
            list.push({
              id: `book_${u.id}_${b.id}`,
              group: 'Biblioteca',
              label: b.title,
              meta: `${u.name} > Literário > Biblioteca > ${b.title}`,
              icon: 'book',
              onRun: () =>
                runTarget(
                  {
                    universeId: u.id,
                    moduleId: 'literario',
                    subTool: 'biblioteca',
                    itemType: 'book',
                    itemId: b.id,
                  },
                  () => onSelectBook?.(b.id)
                ),
            });
          }
        }
        for (const mm of lib.mindMaps || []) {
          if (q && normalizeText(`${u.name} ${mm.name}`).includes(q)) {
            list.push({
              id: `mm_${u.id}_${mm.id}`,
              group: 'Mapas Mentais',
              label: mm.name,
              meta: `${u.name} > Literário > Mapa Mental > ${mm.name}`,
              icon: 'member',
              onRun: () =>
                runTarget(
                  {
                    universeId: u.id,
                    moduleId: 'literario',
                    subTool: 'mapa_mental',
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
        // Bíblia do Mundo (inclui 'local')
        for (const entry of vault.worldBibleEntries || []) {
          if (normalizeText(`${entry.title} ${entry.category} ${entry.summary || ''} ${(entry.tags || []).join(' ')}`).includes(q)) {
            const targetUniverseId =
              entry.universeId === 'local' ? resolvedActiveUniverseId : entry.universeId;
            list.push({
              id: `bible_${entry.id}`,
              group: 'WorldBuilding',
              label: entry.title,
              meta: `${getSpaceName(entry.universeId)} > Literário > WorldBuilding > ${entry.title}`,
              icon: 'note',
              onRun: () =>
                runTarget(
                  {
                    universeId: targetUniverseId,
                    moduleId: 'literario',
                    subTool: 'worldbuilding',
                    itemType: 'bible',
                    itemId: entry.id,
                  },
                  () => onSelectModule?.('literario')
                ),
            });
          }
        }

        // Visual: MoodBoards & Galeria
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
                  subTool: 'worldbuilding',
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
                  subTool: 'worldbuilding',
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
              meta: `${getSpaceName(m.universeId)} > Mapas > ${m.name} · ${pin.region}`,
              icon: 'map',
              onRun: () =>
                runTarget(
                  {
                    universeId: m.universeId,
                    moduleId: 'literario',
                    subTool: 'worldbuilding',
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
              meta: 'Combinar módulos em um novo espaço',
              icon: 'space' as const,
              onRun: () => {
                onClose();
                onOpenNewUniverse();
              },
            },
          ]
        : []),
      ...(onOpenCrossSpace
        ? [
            {
              id: 'act_cross_space',
              group: 'Ações rápidas',
              label: 'Abrir ativos entre espaços',
              meta: 'Importar ou consultar itens de outros espaços',
              icon: 'space' as const,
              onRun: () => {
                onClose();
                onOpenCrossSpace();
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
    onSelectModule,
    onSelectNote,
    onSwitchUniverse,
    onToggleFocus,
    onOpenCrossSpace,
    onOpenNewUniverse,
    zenMode,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const renderIcon = (entry: PaletteEntry) => {
    if (entry.id === 'act_new_note') return <FilePlus className="w-4 h-4" />;
    if (entry.id === 'act_focus') return <Maximize2 className="w-4 h-4" />;
    if (entry.id === 'act_settings') return <Settings className="w-4 h-4" />;
    if (entry.id === 'act_export') return <Download className="w-4 h-4" />;
    if (entry.id === 'act_audio') return audio.isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />;
    if (entry.id === 'act_theme') return <Sun className="w-4 h-4" />;
    if (entry.id === 'act_ui_sound') return <Volume2 className="w-4 h-4" />;
    if (entry.id === 'nav_diario') return <Calendar className="w-4 h-4" />;
    if (entry.id === 'mod_base') return <Home className="w-4 h-4" />;
    if (entry.id === 'mod_visual') return <Palette className="w-4 h-4" />;
    if (entry.id === 'mod_musico') return <Music2 className="w-4 h-4" />;
    if (entry.id === 'mod_pontual') return <Calendar className="w-4 h-4" />;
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
                playUiSound('click');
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
                playUiSound('click');
                void audio.togglePlayPause();
              }}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:bg-[var(--hover-tint)] text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {audio.isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{audio.isPlaying ? 'Pausar Vitrola' : 'Tocar Vitrola'}</span>
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Ativar ou silenciar os efeitos sonoros da interface" side="bottom">
            <button
              type="button"
              onClick={() => toggleUiSound()}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:bg-[var(--hover-tint)] text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <Volume2 className="w-3 h-3" />
              <span>Sons UI</span>
            </button>
          </AccessibleTooltip>
          {onToggleTheme && (
            <AccessibleTooltip content="Alternar entre tema claro e escuro" side="bottom">
              <button
                type="button"
                onClick={() => {
                  playUiSound('toggle');
                  onToggleTheme();
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:bg-[var(--hover-tint)] text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <Sun className="w-3 h-3" />
                <span>Alternar Tema</span>
              </button>
            </AccessibleTooltip>
          )}
        </div>

        <div className="max-h-[58vh] overflow-y-auto py-2">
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
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={entry.onRun}
                    className={`w-full flex items-center justify-between gap-3 px-4 py-2 text-left text-sm transition-colors ${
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
