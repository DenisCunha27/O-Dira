import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Box,
  Check,
  Eye,
  EyeOff,
  Folder,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Link2,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Star,
  Swords,
  Table2,
  Trash2,
  Upload,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  CharacterAbilityItem,
  CharacterAvatar,
  CharacterBodyDetails,
  CharacterBrainRegionData,
  CharacterInventoryItem,
  CharacterProfileData,
  CharacterRelationItem,
  CharacterStrengthAttribute,
  CharacterTopic,
  CharacterVisualLink,
  CrossModuleLink,
  GalleryMediaItem,
  MoodBoard,
  Scene3DData,
  TimelineEra,
  TimelineEvent,
  UniverseCustomCategory,
  VaultNote,
  VisualBoardData,
  WorldBibleEntry,
  WorldEntity,
  WorldLocation,
  WorldMap,
} from '../../../../../core/types/vault';
import {
  collectUnifiedBacklinks,
  convertCharacterNoteToEntity,
  type UnifiedBacklink,
} from '../../../../../core/entities/entityRegistry';
import { EntityForm } from '../../../../../components/domain/EntityForm';
import {
  findBacklinksForTarget,
  type BacklinkMatch,
} from '../../../../../services/crossModuleService';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import { AvatarSvg } from '../../../../visual/modes/novo/tabs/avatar/AvatarSvg';
import { CharacterStudioView } from '../../../../visual/modes/novo/tabs/avatar/CharacterStudioView';
import { CharacterDossierView } from './DossierReaderOverlay';
import {
  MbtiVisualSelector,
  StatusImportanceVisualControls,
  ZodiacVisualSelector,
} from './CharacterVisualPickers';
import { CharacterRelationsBoard } from './CharacterRelationsBoard';
import {
  BRAIN_REGIONS,
  CharacterBrainSvg,
  type BrainRegionId,
} from './CharacterBrainSvg';
import {
  BODY_REGIONS,
  CharacterBodyMap,
  type BodyRegionId,
} from './CharacterBodyMap';
import {
  BackpackSvgButton,
  CharacterBackpackModal,
} from './CharacterBackpackModal';
import { useContextMenu } from '../../../../../shared/ui/ContextMenu';
import { AccessibleTooltip, Button, SearchInput } from '../../../../../shared/ui';
import {
  WbEditorialRule,
  WbEmptyState,
  WbSectionCard,
  WbSectionHeader,
  WbToolbarIconBtn,
} from '../WorldBuildingPrimitives';
import { useBufferedEntityDraft } from '../../../../../core/hooks/useBufferedEntityDraft';
import {
  buildCharacterMatrixRows,
  sortCharacterMatrixRows,
  type CharacterMatrixSortField,
} from '../../../literaryStudioHelpers';
import {
  CHARACTER_TEMPLATES,
  collectWritingMentions,
  normalizeFolderOnBlur,
  normalizeFolderOnChange,
  resolveNextSelectionAfterDelete,
  resolvePinnedActiveId,
  type CharacterTemplatePreset,
  type WorldBuildingTargetKind,
} from '../worldBuildingWave1Utils';

interface CharactersViewProps {
  universeId: string;
  notes: VaultNote[];
  avatars: CharacterAvatar[];
  locations?: WorldLocation[];
  bibleEntries?: WorldBibleEntry[];
  entities?: WorldEntity[];
  customCategories?: UniverseCustomCategory[];
  eras?: TimelineEra[];
  visualBoard?: VisualBoardData;
  events?: TimelineEvent[];
  maps?: WorldMap[];
  focusedCharacterId?: string | null;
  galleryItems?: GalleryMediaItem[];
  moodboards?: MoodBoard[];
  scenes3d?: Scene3DData[];
  crossLinks?: CrossModuleLink[];
  onSelectNote?: (noteId: string) => void;
  onNavigateTarget?: (kind: WorldBuildingTargetKind, id: string) => void;
  onNavigateBacklink?: (link: UnifiedBacklink) => void;
  onSaveEntity?: (entity: WorldEntity) => void;
  onCreateCharacter: () => VaultNote;
  onUpdateNote: (id: string, patch: Partial<VaultNote>) => void;
  onPatchNote?: (id: string, updater: (current: VaultNote) => VaultNote) => void;
  onDeleteNote: (id: string) => void;
  onSaveAvatar: (avatar: CharacterAvatar, isNew: boolean) => void;
  onDeleteAvatar: (id: string) => void;
  onApplyAvatarToNote: (noteId: string, previewDataUrl: string, avatarId?: string) => void;
  onSaveBibleEntry?: (entry: WorldBibleEntry) => void;
  onNotify: (msg: string) => void;
}

type CharacterSheetTab = 'identidade' | 'psicologia' | 'habilidades' | 'galeria' | 'blocos';

const SHEET_TABS: Array<{ id: CharacterSheetTab; label: string; icon: typeof User }> = [
  { id: 'identidade', label: 'Identidade', icon: User },
  { id: 'psicologia', label: 'Psicologia', icon: Sparkles },
  { id: 'habilidades', label: 'Força', icon: Swords },
  { id: 'galeria', label: 'Galeria', icon: ImageIcon },
  { id: 'blocos', label: 'Debug', icon: Layers },
];

export const DEFAULT_DOSSIER_SECTIONS: Array<{ id: string; label: string }> = [
  { id: 'metadata', label: 'Identidade & Metadados' },
  { id: 'body', label: 'Anatomia & Corpo (ao clicar)' },
  { id: 'psychology', label: 'Psicologia & Cérebro (ao clicar)' },
  { id: 'relations', label: 'Relações (ao clicar no cérebro)' },
  { id: 'strength', label: 'Força, Habilidades & Inventário' },
  { id: 'roleplay', label: 'Perfil de Interpretação' },
  { id: 'gallery', label: 'Referências Visuais' },
  { id: 'topics', label: 'Tópicos Extras' },
  { id: 'backlinks', label: 'Menções & Backlinks' },
];

const TOPIC_COLORS = ['#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#EC4899', '#06B6D4'];

export function createDefaultCharacterTopics(): CharacterTopic[] {
  return [
    {
      id: generateId('ctop'),
      title: 'Notas Livres da Ficha',
      color: '#3B82F6',
      collapsed: true,
      content: '',
      fields: [],
    },
  ];
}

export function CharactersView({
  universeId,
  notes,
  avatars,
  locations: _locations = [],
  bibleEntries = [],
  entities = [],
  customCategories = [],
  eras = [],
  visualBoard,
  events = [],
  maps = [],
  focusedCharacterId,
  galleryItems = [],
  moodboards = [],
  scenes3d = [],
  crossLinks = [],
  onSelectNote,
  onNavigateTarget,
  onNavigateBacklink,
  onSaveEntity,
  onCreateCharacter,
  onUpdateNote,
  onPatchNote,
  onDeleteNote,
  onSaveAvatar,
  onDeleteAvatar,
  onApplyAvatarToNote,
  onSaveBibleEntry,
  onNotify,
}: CharactersViewProps) {
  const { openMenu } = useContextMenu();
  const characters = useMemo(
    () =>
      notes
        .filter((n) => n.type === 'personagem')
        .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR')),
    [notes]
  );

  const [selectedId, setSelectedId] = useState<string>(focusedCharacterId || characters[0]?.id || '');
  useEffect(() => {
    if (focusedCharacterId) {
      setSelectedId(focusedCharacterId);
    }
  }, [focusedCharacterId]);
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'editor' | 'gallery' | 'matrix'>('editor');
  const [matrixSortKey, setMatrixSortKey] = useState<CharacterMatrixSortField>('name');
  const [matrixSortAsc, setMatrixSortAsc] = useState(true);
  const [draggedCharId, setDraggedCharId] = useState<string | null>(null);
  const [dragOverFolder, setDragOverFolder] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<CharacterSheetTab>('identidade');
  const [selectedBrainRegion, setSelectedBrainRegion] = useState<BrainRegionId>('prefrontal');
  const [selectedBodyRegion, setSelectedBodyRegion] = useState<BodyRegionId>('general');
  const [backpackOpen, setBackpackOpen] = useState(false);
  const [dossierMode, setDossierMode] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [roleplayExpanded, setRoleplayExpanded] = useState(false);
  const [visualPickerOpen, setVisualPickerOpen] = useState(false);
  const [topicsCollapsed, setTopicsCollapsed] = useState(true);
  const [backlinksCollapsed, setBacklinksCollapsed] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const charactersRef = useRef(characters);
  charactersRef.current = characters;

  useEffect(() => {
    if (!confirmDeleteId) return;
    const t = setTimeout(() => setConfirmDeleteId(null), 3000);
    return () => clearTimeout(t);
  }, [confirmDeleteId]);

  const folderNames = useMemo(
    () =>
      Array.from(new Set(characters.map((c) => (c.folderId || '').trim()).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, 'pt-BR')
      ),
    [characters]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return characters.filter((c) => {
      const cf = (c.folderId || '').trim();
      if (folderFilter === 'none' && cf) return false;
      if (folderFilter !== 'all' && folderFilter !== 'none' && cf !== folderFilter) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q) ||
        (c.properties.papel || '').toLowerCase().includes(q)
      );
    });
  }, [characters, query, folderFilter]);

  const pinnedSelectedId = useMemo(
    () => resolvePinnedActiveId(characters, filtered, selectedId),
    [characters, filtered, selectedId]
  );

  useEffect(() => {
    if (pinnedSelectedId && pinnedSelectedId !== selectedId) {
      setSelectedId(pinnedSelectedId);
    }
  }, [pinnedSelectedId, selectedId]);

  const activeSource = useMemo(
    () => characters.find((c) => c.id === pinnedSelectedId) || null,
    [characters, pinnedSelectedId]
  );

  const commitCharacterPatch = useCallback(
    (id: string, updater: (current: VaultNote) => VaultNote) => {
      if (onPatchNote) {
        onPatchNote(id, updater);
        return;
      }
      const latest = charactersRef.current.find((c) => c.id === id);
      if (latest) {
        const next = updater(latest);
        onUpdateNote(id, next);
      }
    },
    [onPatchNote, onUpdateNote]
  );

  const {
    draft: active,
    patch: patchActiveChar,
    commitImmediate: commitActiveCharImmediate,
    patchById: patchCharById,
    flush: flushActiveChar,
  } = useBufferedEntityDraft<VaultNote>({
    entity: activeSource,
    onCommit: commitCharacterPatch,
    delayMs: 180,
  });

  const profile: CharacterProfileData = useMemo(
    () => active?.characterProfile || {},
    [active?.characterProfile]
  );

  const writingMentions = useMemo(
    () =>
      active
        ? collectWritingMentions(active.title, active.aliases || [], notes, active.id)
        : [],
    [active, notes]
  );

  const patchProfile = (patch: Partial<CharacterProfileData>) => {
    if (!active) return;
    patchActiveChar({
      characterProfile: {
        ...(active.characterProfile || {}),
        ...patch,
      },
    });
  };

  const patchBrainRegion = (regionId: BrainRegionId, patch: Partial<CharacterBrainRegionData>) => {
    const cur = profile.brainRegions || {};
    patchProfile({
      brainRegions: {
        ...cur,
        [regionId]: {
          ...(cur[regionId] || {}),
          ...patch,
        },
      },
    });
  };

  const patchBodyRegion = <K extends keyof CharacterBodyDetails>(
    regionId: K,
    patch: Partial<NonNullable<CharacterBodyDetails[K]>>
  ) => {
    const cur = profile.bodyDetails || {};
    patchProfile({
      bodyDetails: {
        ...cur,
        [regionId]: {
          ...(cur[regionId] || {}),
          ...patch,
        },
      },
    });
  };

  const addStrengthAttribute = () => {
    const next: CharacterStrengthAttribute = {
      id: generateId('attr'),
      label: '',
      value: '',
    };
    patchProfile({
      strengthAttributes: [...(profile.strengthAttributes || []), next],
    });
  };

  const updateStrengthAttribute = (id: string, patch: Partial<CharacterStrengthAttribute>) => {
    patchProfile({
      strengthAttributes: (profile.strengthAttributes || []).map((attr) =>
        attr.id === id ? { ...attr, ...patch } : attr
      ),
    });
  };

  const removeStrengthAttribute = (id: string) => {
    patchProfile({
      strengthAttributes: (profile.strengthAttributes || []).filter((attr) => attr.id !== id),
    });
  };

  const handleUploadAbilityImage = (abilityId: string, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateAbility(abilityId, { imageUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const characterBacklinks = useMemo<BacklinkMatch[]>(() => {
    if (!active) return [];
    const base = findBacklinksForTarget(notes, active.title, active.id, crossLinks);
    const seen = new Set(base.map((m) => m.noteId));
    const extras: BacklinkMatch[] = [];
    for (const link of crossLinks) {
      const otherId =
        link.toId === active.id ? link.fromId : link.fromId === active.id ? link.toId : null;
      if (!otherId || seen.has(otherId)) continue;
      const otherNote = notes.find((n) => n.id === otherId);
      if (otherNote) {
        extras.push({
          noteId: otherNote.id,
          noteTitle: otherNote.title,
          noteType: otherNote.type,
          snippet: link.relation || 'Conexão intermodular',
          matchKind: 'crosslink',
        });
        seen.add(otherId);
      }
    }
    return [...base, ...extras];
  }, [active, notes, crossLinks]);

  const linkedAvatar = useMemo(() => {
    if (!active) return null;
    return (
      avatars.find((a) => active.avatarId && a.id === active.avatarId) ||
      avatars.find((a) => a.linkedNoteId === active.id) ||
      null
    );
  }, [active, avatars]);

  const topics = useMemo<CharacterTopic[]>(() => {
    if (!active) return [];
    if (Array.isArray(active.characterTopics) && active.characterTopics.length > 0) {
      return active.characterTopics;
    }
    return [];
  }, [active]);

  const updateTopics = (next: CharacterTopic[]) => {
    if (!active) return;
    patchActiveChar({ characterTopics: next });
  };

  const addTopic = () => {
    const color = TOPIC_COLORS[topics.length % TOPIC_COLORS.length];
    updateTopics([
      ...topics,
      {
        id: generateId('ctop'),
        title: 'Novo tópico',
        color,
        collapsed: false,
        content: '',
        fields: [],
      },
    ]);
  };

  const handleUploadAvatarPhoto = (file: File) => {
    if (!active) return;
    const targetId = active.id;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const dataUrl = reader.result;
        patchCharById(targetId, (cur) => ({
          ...cur,
          customAvatarUrl: dataUrl,
          coverImage: dataUrl,
          updatedAt: new Date().toISOString(),
        }));
        onNotify('Avatar atualizado.');
      }
    };
    reader.readAsDataURL(file);
  };

  // Abilities CRUD
  const addAbility = () => {
    const item: CharacterAbilityItem = {
      id: generateId('ab'),
      name: 'Nova Habilidade',
      category: 'Ativa',
      level: 'Nível 1',
      cost: '',
      description: '',
    };
    patchProfile({ abilities: [...(profile.abilities || []), item] });
  };

  const updateAbility = (id: string, patch: Partial<CharacterAbilityItem>) => {
    patchProfile({
      abilities: (profile.abilities || []).map((a) => (a.id === id ? { ...a, ...patch } : a)),
    });
  };

  const removeAbility = (id: string) => {
    patchProfile({
      abilities: (profile.abilities || []).filter((a) => a.id !== id),
    });
  };

  // Relations CRUD
  const addRelation = (): CharacterRelationItem | void => {
    const others = characters.filter((c) => c.id !== active?.id);
    const existingTargets = new Set((profile.relations || []).map((r) => r.targetNoteId));
    const candidate = others.find((c) => !existingTargets.has(c.id)) || others[0];
    const rel: CharacterRelationItem = {
      id: generateId('rel'),
      targetNoteId: candidate?.id || '',
      targetName: candidate?.title || 'Personagem',
      kind: 'Aliado',
      affinity: 50,
      notes: '',
    };
    patchProfile({ relations: [...(profile.relations || []), rel] });
    return rel;
  };

  const updateRelation = (id: string, patch: Partial<CharacterRelationItem>) => {
    patchProfile({
      relations: (profile.relations || []).map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  };

  const removeRelation = (id: string) => {
    patchProfile({
      relations: (profile.relations || []).filter((r) => r.id !== id),
    });
  };

  const syncReciprocalRelation = (rel: CharacterRelationItem) => {
    if (!active || !rel.targetNoteId) return;
    const target = characters.find((c) => c.id === rel.targetNoteId);
    if (!target) return;
    const targetProfile = target.characterProfile || {};
    const targetRels = targetProfile.relations || [];
    const existingIdx = targetRels.findIndex((r) => r.targetNoteId === active.id);
    const inverseKind =
      rel.kind === 'Mentor' ? 'Aprendiz' : rel.kind;
    const updatedTargetRels =
      existingIdx >= 0
        ? targetRels.map((r, i) =>
            i === existingIdx
              ? { ...r, kind: inverseKind, affinity: rel.affinity, targetName: active.title }
              : r
          )
        : [
            ...targetRels,
            {
              id: generateId('rel'),
              targetNoteId: active.id,
              targetName: active.title,
              kind: inverseKind,
              affinity: rel.affinity,
              notes: rel.notes,
            },
          ];
    onUpdateNote(target.id, {
      characterProfile: {
        ...targetProfile,
        relations: updatedTargetRels,
      },
    });
    onNotify(`Vínculo espelhado na ficha de ${target.title}.`);
  };

  // Visual Gallery CRUD
  const addVisualLink = (link: Omit<CharacterVisualLink, 'id'>) => {
    if (!active) return;
    const created: CharacterVisualLink = { ...link, id: generateId('vis') };
    const existing = profile.visualLinks || [];
    if (existing.some((v) => v.source === link.source && v.sourceId === link.sourceId)) {
      onNotify('Este recurso visual já está vinculado.');
      return;
    }
    patchProfile({ visualLinks: [...existing, created] });
    setVisualPickerOpen(false);
    onNotify('Referência visual adicionada.');
  };

  const setPrimaryVisual = (vis: CharacterVisualLink) => {
    if (!active) return;
    patchProfile({
      visualLinks: (profile.visualLinks || []).map((v) => ({
        ...v,
        isPrimary: v.id === vis.id,
      })),
    });
    if (vis.source === 'avatar') {
      onUpdateNote(active.id, {
        avatarId: vis.sourceId,
        customAvatarUrl: undefined,
        coverImage: vis.imageUrl || undefined,
      });
    } else if (vis.imageUrl) {
      onUpdateNote(active.id, {
        customAvatarUrl: vis.imageUrl,
        coverImage: vis.imageUrl,
      });
    }
    onNotify('Retrato principal atualizado.');
  };

  // Context menu for character cards
  const handleCharacterContextMenu = (e: React.MouseEvent, ch: VaultNote) => {
    openMenu(
      e,
      [
        {
          id: 'open-studio',
          label: 'Editar Avatar no Estúdio',
          icon: <Sparkles className="w-3.5 h-3.5" />,
          onSelect: () => {
            setSelectedId(ch.id);
            setStudioOpen(true);
          },
        },
        { type: 'divider', id: 'ch-div' },
        {
          id: 'del-char',
          label: 'Excluir ficha',
          icon: <Trash2 className="w-3.5 h-3.5" />,
          danger: true,
          onSelect: () => {
            const nextId =
              selectedId === ch.id ? resolveNextSelectionAfterDelete(filtered, ch.id) : selectedId;
            onDeleteNote(ch.id);
            if (selectedId === ch.id) setSelectedId(nextId);
          },
        },
      ],
      ch.title
    );
  };

  // Full inline Avatar Studio mode
  if (studioOpen && active) {
    return (
      <div className="h-full min-h-0 flex flex-col">
        <CharacterStudioView
          universeId={universeId}
          avatars={avatars}
          characterNotes={characters}
          initialLinkedNoteId={active.id}
          initialAvatarId={linkedAvatar?.id}
          initialCharacterName={active.title}
          onSaveAvatar={(av, isNew) => {
            const targetNoteId = av.linkedNoteId ?? active.id;
            onSaveAvatar({ ...av, linkedNoteId: targetNoteId || undefined }, isNew);
            if (targetNoteId && av.previewDataUrl) {
              onUpdateNote(targetNoteId, {
                avatarId: av.id,
                coverImage: av.previewDataUrl,
                customAvatarUrl: undefined,
              });
            }
          }}
          onDeleteAvatar={onDeleteAvatar}
          onApplyToCharacterNote={(noteId, previewDataUrl, avId) => {
            onApplyAvatarToNote(noteId, previewDataUrl, avId);
            if (avId) {
              onUpdateNote(noteId, { avatarId: avId, customAvatarUrl: undefined });
            }
          }}
          onCloseStudio={() => setStudioOpen(false)}
          onNotify={onNotify}
        />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 bg-transparent">
      <input
        ref={uploadRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleUploadAvatarPhoto(f);
          e.target.value = '';
        }}
      />

      {/* Left character roster */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/55 backdrop-blur-[2px] md:hidden"
          onClick={() => setMobileDrawerOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 md:static shrink-0 border-r border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] flex flex-col min-h-0 transition-all duration-200 ${
          mobileDrawerOpen ? 'translate-x-0 w-72 shadow-2xl' : '-translate-x-full md:translate-x-0'
        } ${sidebarCollapsed ? 'md:w-12' : 'md:w-64'}`}
      >
        {sidebarCollapsed && (
          <div className="hidden md:flex flex-col items-center py-2.5">
            <WbToolbarIconBtn
              label="Expandir barra de personagens"
              onClick={() => setSidebarCollapsed(false)}
            >
              <PanelLeftOpen className="w-4 h-4" />
            </WbToolbarIconBtn>
          </div>
        )}
        <div
          className={`p-3 border-b border-[var(--wb-border-hairline)] space-y-2.5 ${
            sidebarCollapsed ? 'md:hidden' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)] tabular-nums truncate">
              Elenco ({characters.length})
            </span>
            <div className="flex items-center gap-1 relative">
              <Button
                variant="primary"
                size="xs"
                onClick={() => {
                  const created = onCreateCharacter();
                  onUpdateNote(created.id, { characterTopics: createDefaultCharacterTopics() });
                  setSelectedId(created.id);
                  setMobileDrawerOpen(false);
                }}
                className="h-8 sm:h-7 px-2.5"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Nova ficha</span>
              </Button>
              <WbToolbarIconBtn
                label="Criar a partir de template"
                variant="secondary"
                active={templateMenuOpen}
                onClick={() => setTemplateMenuOpen((v) => !v)}
              >
                <Sparkles className="w-3.5 h-3.5" />
              </WbToolbarIconBtn>
              {templateMenuOpen && (
                <div className="absolute right-0 top-9 z-40 w-56 rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-surface-elevated)] shadow-[var(--shadow-elevated)] p-1.5 space-y-0.5">
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                    Arquétipos Rápidos
                  </div>
                  {CHARACTER_TEMPLATES.map((preset: CharacterTemplatePreset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        const created = onCreateCharacter();
                        onUpdateNote(created.id, {
                          title: preset.defaultName,
                          summary: preset.summary,
                          properties: {
                            ...created.properties,
                            papel: preset.papel,
                            importancia: preset.importancia,
                          },
                          characterProfile: {
                            ...(created.characterProfile || {}),
                            ...preset.profile,
                          },
                          characterTopics: createDefaultCharacterTopics(),
                        });
                        setSelectedId(created.id);
                        setTemplateMenuOpen(false);
                        setMobileDrawerOpen(false);
                        onNotify(`Template "${preset.label}" criado.`);
                      }}
                      className="w-full flex flex-col items-start px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--wb-accent-soft)] transition cursor-pointer"
                    >
                      <span className="text-xs font-medium text-[var(--text-primary)]">{preset.label}</span>
                      <span className="text-[10px] text-[var(--text-secondary)] truncate w-full">{preset.summary}</span>
                    </button>
                  ))}
                </div>
              )}
              <WbToolbarIconBtn
                label="Recolher barra de personagens"
                onClick={() => setSidebarCollapsed(true)}
                className="hidden md:inline-flex"
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </WbToolbarIconBtn>
              <WbToolbarIconBtn
                label="Fechar barra de personagens"
                onClick={() => setMobileDrawerOpen(false)}
                className="md:hidden"
              >
                <X className="w-4 h-4" />
              </WbToolbarIconBtn>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <SearchInput
              uiSize="sm"
              value={query}
              onValueChange={setQuery}
              placeholder="Buscar personagem..."
              containerClassName="flex-1 min-w-0"
              className="wb-input-tonal"
            />
            <WbToolbarIconBtn
              label="Pastas e filtros"
              active={filtersOpen || folderFilter !== 'all'}
              variant="secondary"
              onClick={() => setFiltersOpen((v) => !v)}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </WbToolbarIconBtn>
            <WbToolbarIconBtn
              label={viewMode === 'gallery' ? 'Voltar à ficha' : 'Modo Vitrine do Elenco'}
              active={viewMode === 'gallery'}
              variant="secondary"
              onClick={() => setViewMode((m) => (m === 'gallery' ? 'editor' : 'gallery'))}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </WbToolbarIconBtn>
            <WbToolbarIconBtn
              label={viewMode === 'matrix' ? 'Voltar à ficha' : 'Matriz Comparativa do Elenco'}
              active={viewMode === 'matrix'}
              variant="secondary"
              onClick={() => setViewMode((m) => (m === 'matrix' ? 'editor' : 'matrix'))}
            >
              <Table2 className="w-3.5 h-3.5" />
            </WbToolbarIconBtn>
          </div>
          {filtersOpen && (
            <div className="space-y-2 pt-1">
              <select
                aria-label="Filtrar por pasta"
                value={folderFilter}
                onChange={(e) => setFolderFilter(e.target.value)}
                className="wb-input-tonal w-full px-2.5 py-1.5 text-xs rounded-lg text-[var(--text-secondary)]"
              >
                <option value="all">Todas as pastas</option>
                <option value="none">Sem pasta</option>
                {folderNames.map((f) => (
                  <option key={f} value={f}>
                    Pasta: {f}
                  </option>
                ))}
              </select>
              {active && (
                <div className="flex items-center gap-1.5 pt-0.5">
                  <Folder className="w-3.5 h-3.5 shrink-0 text-[var(--text-secondary)]" />
                  <input
                    type="text"
                    list="char-folder-list"
                    value={active.folderId || ''}
                    onChange={(e) =>
                      patchActiveChar({ folderId: normalizeFolderOnChange(e.target.value) })
                    }
                    onBlur={(e) =>
                      commitActiveCharImmediate({
                        folderId: normalizeFolderOnBlur(e.target.value),
                      })
                    }
                    placeholder="Pasta da ficha..."
                    aria-label="Pasta da ficha selecionada"
                    className="wb-input-tonal w-full px-2.5 py-1.5 text-[11px] rounded-lg"
                  />
                  <datalist id="char-folder-list">
                    {folderNames.map((f) => (
                      <option key={f} value={f} />
                    ))}
                  </datalist>
                </div>
              )}
            </div>
          )}
        </div>

        <div
          className={`flex-1 overflow-y-auto odira-scroll p-2 space-y-1 ${
            sidebarCollapsed ? 'md:hidden' : ''
          }`}
        >
          {draggedCharId && folderNames.length > 0 && (
            <div className="p-2 mb-1.5 rounded-xl border border-dashed border-[var(--wb-accent-ring)] bg-[var(--wb-accent-soft)]/50 space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-primary)]">
                Soltar em pasta
              </div>
              <div className="flex flex-wrap gap-1">
                {['__none__', ...folderNames].map((f) => {
                  const isOver = dragOverFolder === f;
                  return (
                    <div
                      key={f}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverFolder(f);
                      }}
                      onDragLeave={() => setDragOverFolder(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        const nextFolder = f === '__none__' ? undefined : f;
                        onUpdateNote(draggedCharId, { folderId: nextFolder });
                        onNotify(nextFolder ? `Personagem movido para "${nextFolder}".` : 'Personagem removido da pasta.');
                        setDraggedCharId(null);
                        setDragOverFolder(null);
                      }}
                      className={`px-2 py-1 rounded-lg text-[10px] font-medium border transition ${
                        isOver
                          ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] border-transparent'
                          : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--wb-border-hairline)]'
                      }`}
                    >
                      {f === '__none__' ? 'Sem pasta' : f}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {filtered.map((ch) => {
            const sel = active?.id === ch.id;
            const av =
              avatars.find((a) => ch.avatarId && a.id === ch.avatarId) ||
              avatars.find((a) => a.linkedNoteId === ch.id);
            const thumb = ch.customAvatarUrl || ch.coverImage || av?.previewDataUrl;
            const initial = (ch.title || 'P').trim().charAt(0).toUpperCase();

            return (
              <button
                key={ch.id}
                type="button"
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', ch.id);
                  setDraggedCharId(ch.id);
                }}
                onDragEnd={() => {
                  setDraggedCharId(null);
                  setDragOverFolder(null);
                }}
                onClick={() => {
                  flushActiveChar();
                  setSelectedId(ch.id);
                  setViewMode('editor');
                  setMobileDrawerOpen(false);
                }}
                onContextMenu={(e) => handleCharacterContextMenu(e, ch)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 min-h-[44px] rounded-xl text-left transition-colors border cursor-pointer ${
                  sel
                    ? 'bg-[var(--wb-accent-soft)] border-[var(--wb-accent-ring)] text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--hover-tint)] hover:text-[var(--text-primary)]'
                }`}
              >
                <div className="w-9 h-9 rounded-xl overflow-hidden bg-[var(--wb-accent-soft)] border border-[var(--wb-accent-ring)] shrink-0 flex items-center justify-center">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={ch.title}
                      className="w-full h-full object-cover object-top"
                    />
                  ) : av ? (
                    <AvatarSvg config={av.config} name={ch.title} className="w-full h-full" />
                  ) : (
                    <span className="text-xs font-semibold text-[var(--accent-primary)]">
                      {initial}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium truncate text-[var(--text-primary)]">
                    {ch.title || 'Sem nome'}
                  </div>
                  <div className="text-[10px] text-[var(--text-secondary)] truncate">
                    {ch.properties.papel || ch.summary || 'Ficha'}
                  </div>
                </div>
              </button>
            );
          })}

          {characters.length === 0 && (
            <div className="px-3 py-6 text-center">
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  const created = onCreateCharacter();
                  onUpdateNote(created.id, { characterTopics: createDefaultCharacterTopics() });
                  setSelectedId(created.id);
                  setMobileDrawerOpen(false);
                }}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Criar ficha</span>
              </Button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area: Roleplay Chat OR 5-Tab Character Sheet */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <div className="md:hidden px-3 h-12 border-b border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-surface-elevated)] text-xs font-medium text-[var(--text-primary)] cursor-pointer"
          >
            <PanelLeftOpen className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            <span>Personagens</span>
          </button>
          <span className="text-xs font-medium text-[var(--text-secondary)] truncate">
            {active?.title || 'Sem personagem'}
          </span>
        </div>
        {!active ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <WbEmptyState
              icon={<User className="w-6 h-6" />}
              title="Nenhum personagem criado"
              action={
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => {
                    const created = onCreateCharacter();
                    onUpdateNote(created.id, { characterTopics: createDefaultCharacterTopics() });
                    setSelectedId(created.id);
                  }}
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Criar primeira ficha</span>
                </Button>
              }
            />
          </div>
        ) : viewMode === 'gallery' ? (
          <div className="flex-1 overflow-y-auto odira-scroll p-4 sm:p-6 pb-24">
            <div className="max-w-5xl mx-auto space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-editorial text-xl font-semibold text-[var(--text-primary)]">
                  Vitrine do Elenco ({filtered.length})
                </h2>
                <Button variant="secondary" size="xs" onClick={() => setViewMode('editor')}>
                  Voltar à ficha
                </Button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {filtered.map((ch) => {
                  const av =
                    avatars.find((a) => ch.avatarId && a.id === ch.avatarId) ||
                    avatars.find((a) => a.linkedNoteId === ch.id);
                  const thumb = ch.customAvatarUrl || ch.coverImage || av?.previewDataUrl;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(ch.id);
                        setViewMode('editor');
                      }}
                      className="wb-gallery-card rounded-2xl overflow-hidden text-left cursor-pointer group relative aspect-[3/4] flex flex-col justify-end"
                    >
                      <div className="absolute inset-0 bg-[var(--bg-app)] flex items-center justify-center">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={ch.title}
                            className="w-full h-full object-cover object-top group-hover:scale-[1.04] transition-transform duration-300"
                          />
                        ) : av ? (
                          <AvatarSvg config={av.config} name={ch.title} className="w-full h-full" />
                        ) : (
                          <span className="font-editorial text-4xl font-semibold text-[var(--accent-primary)] opacity-50">
                            {(ch.title || 'P').charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="absolute inset-0" style={{ background: 'var(--wb-scrim)' }} />
                      <div className="relative z-10 p-3 space-y-0.5">
                        {ch.properties.papel && (
                          <span className="inline-block px-2 py-0.5 rounded-full text-[9px] font-semibold uppercase tracking-[0.1em] bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] border border-[var(--wb-accent-ring)]">
                            {ch.properties.papel}
                          </span>
                        )}
                        <div className="font-editorial text-base font-semibold text-[var(--text-primary)] truncate">
                          {ch.title}
                        </div>
                        {ch.summary && (
                          <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">
                            {ch.summary}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : viewMode === 'matrix' ? (
          <div className="flex-1 overflow-y-auto odira-scroll p-4 sm:p-6 pb-24">
            <div className="max-w-5xl mx-auto space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h2 className="font-editorial text-xl font-semibold text-[var(--text-primary)]">
                    Matriz Comparativa ({filtered.length})
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Compare papéis, estado, origem, relações e relevância do elenco.
                  </p>
                </div>
                <Button variant="secondary" size="xs" onClick={() => setViewMode('editor')}>
                  Voltar à ficha
                </Button>
              </div>
              <div className="rounded-2xl border border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead className="bg-[var(--bg-surface-elevated)] border-b border-[var(--wb-border-hairline)] text-[11px] text-[var(--text-secondary)]">
                    <tr>
                      {(
                        [
                          ['name', 'Nome'],
                          ['role', 'Papel / Arquétipo'],
                          ['status', 'Estado'],
                          ['origin', 'Origem'],
                          ['relations', 'Relações'],
                          ['importance', 'Relevância'],
                        ] as Array<[CharacterMatrixSortField, string]>
                      ).map(([key, label]) => (
                        <th key={key} className="text-left px-3 py-2.5 font-semibold whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              if (matrixSortKey === key) setMatrixSortAsc((v) => !v);
                              else {
                                setMatrixSortKey(key);
                                setMatrixSortAsc(true);
                              }
                            }}
                            className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <span>{label}</span>
                            {matrixSortKey === key && (
                              <span className="text-[10px] text-[var(--accent-primary)]">
                                {matrixSortAsc ? '▲' : '▼'}
                              </span>
                            )}
                          </button>
                        </th>
                      ))}
                      <th className="w-16 px-3 py-2.5 text-right font-semibold">Ficha</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--wb-border-hairline)]">
                    {sortCharacterMatrixRows(
                      buildCharacterMatrixRows(filtered),
                      matrixSortKey,
                      matrixSortAsc ? 'asc' : 'desc'
                    ).map((row) => (
                      <tr key={row.id} className="hover:bg-[var(--hover-tint)] transition-colors">
                        <td className="px-3 py-2.5 font-medium text-[var(--text-primary)] whitespace-nowrap">
                          {row.name}
                        </td>
                        <td className="px-3 py-2.5 text-[var(--text-secondary)]">
                          {row.role || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-[var(--text-secondary)] whitespace-nowrap">
                          {row.status || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-[var(--text-secondary)]">
                          {row.origin || '—'}
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums text-[var(--text-secondary)]">
                          {row.relations}
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums text-[var(--accent-primary)]">
                          {row.importance}/5
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <AccessibleTooltip content={`Abrir dossiê de ${row.name}`}>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedId(row.id);
                                setViewMode('editor');
                              }}
                              aria-label={`Abrir dossiê de ${row.name}`}
                              className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-[var(--text-secondary)] hover:text-[var(--accent-primary)] hover:bg-[var(--wb-accent-soft)] cursor-pointer"
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          </AccessibleTooltip>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : dossierMode ? (
          <CharacterDossierView
            character={active}
            avatarUrl={active.customAvatarUrl || linkedAvatar?.previewDataUrl || active.coverImage}
            linkedAvatar={linkedAvatar}
            allCharacters={characters}
            avatars={avatars}
            bibleEntries={bibleEntries}
            events={events}
            maps={maps}
            backlinks={characterBacklinks}
            onSelectNote={onSelectNote}
            onNavigateTarget={onNavigateTarget}
            onExitDossier={() => setDossierMode(false)}
          />
        ) : (
          <div className="flex-1 overflow-y-auto odira-scroll p-4 sm:p-6 pb-24">
            <div className="max-w-4xl mx-auto space-y-5">
              {/* Always-visible Carteira de Identidade (ID Card) */}
              <div className="wb-surface-card rounded-2xl p-4 sm:p-5 border border-[var(--wb-accent-ring)]/60 space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--wb-border-hairline)]">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--accent-primary)]">
                    Carteira de Identidade · Registro de Elenco
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <WbToolbarIconBtn
                      label="Modo Dossiê — leitura estilo enciclopédia"
                      variant="secondary"
                      onClick={() => {
                        flushActiveChar();
                        setDossierMode(true);
                      }}
                    >
                      <BookOpen className="w-4 h-4 text-[var(--accent-primary)]" />
                    </WbToolbarIconBtn>
                    {confirmDeleteId === active.id ? (
                      <WbToolbarIconBtn
                        label="Confirmar exclusão da ficha"
                        variant="danger"
                        active
                        onClick={() => {
                          const deletingId = active.id;
                          const nextId = resolveNextSelectionAfterDelete(filtered, deletingId);
                          setConfirmDeleteId(null);
                          onDeleteNote(deletingId);
                          setSelectedId(nextId);
                        }}
                      >
                        <Check className="w-4 h-4 text-rose-400" />
                      </WbToolbarIconBtn>
                    ) : (
                      <WbToolbarIconBtn
                        label="Excluir ficha"
                        variant="danger"
                        onClick={() => setConfirmDeleteId(active.id)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </WbToolbarIconBtn>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-start">
                  <div className="flex flex-col items-center gap-2 shrink-0">
                    <div className="relative w-24 h-28 sm:w-28 sm:h-32 aspect-[3/4] rounded-2xl overflow-hidden bg-[var(--bg-app)] ring-1 ring-[var(--wb-accent-ring)] shadow-md flex items-center justify-center">
                      {active.customAvatarUrl ? (
                        <img
                          src={active.customAvatarUrl}
                          alt={active.title}
                          className="w-full h-full object-cover object-top"
                        />
                      ) : linkedAvatar ? (
                        <AvatarSvg
                          config={linkedAvatar.config}
                          name={active.title}
                          className="w-full h-full"
                        />
                      ) : active.coverImage ? (
                        <img
                          src={active.coverImage}
                          alt={active.title}
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <User className="w-8 h-8 text-[var(--text-secondary)] opacity-45" />
                      )}
                    </div>

                    <div className="flex items-center justify-center gap-1.5">
                      <WbToolbarIconBtn
                        label={linkedAvatar ? 'Abrir Estúdio de Avatar' : 'Criar Avatar no Estúdio'}
                        variant="secondary"
                        onClick={() => setStudioOpen(true)}
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                      </WbToolbarIconBtn>
                      <WbToolbarIconBtn
                        label="Enviar foto representativa"
                        variant="secondary"
                        onClick={() => uploadRef.current?.click()}
                      >
                        <Upload className="w-3.5 h-3.5" />
                      </WbToolbarIconBtn>
                    </div>
                  </div>

                  <div className="flex-1 w-full min-w-0 space-y-2.5">
                    <input
                      type="text"
                      value={active.title}
                      onChange={(e) => patchActiveChar({ title: e.target.value })}
                      onBlur={flushActiveChar}
                      placeholder="Nome do personagem..."
                      className="w-full bg-transparent font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/45 focus:outline-none"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={profile.species || ''}
                        onChange={(e) => patchProfile({ species: e.target.value })}
                        placeholder="Espécie (ex.: Humana, Elfo)"
                        aria-label="Espécie"
                        className="wb-input-tonal px-3 py-1.5 text-xs rounded-xl placeholder:text-[var(--text-secondary)]/60"
                      />
                      <input
                        type="text"
                        value={active.properties.papel || ''}
                        onChange={(e) =>
                          patchActiveChar({
                            properties: { ...active.properties, papel: e.target.value },
                          })
                        }
                        onBlur={flushActiveChar}
                        placeholder="Papel / Título"
                        aria-label="Papel ou Título"
                        className="wb-input-tonal px-3 py-1.5 text-xs rounded-xl placeholder:text-[var(--text-secondary)]/60"
                      />
                      <input
                        type="text"
                        value={active.properties.linhagem || ''}
                        onChange={(e) =>
                          patchActiveChar({
                            properties: { ...active.properties, linhagem: e.target.value },
                          })
                        }
                        onBlur={flushActiveChar}
                        placeholder="Origem / Linhagem"
                        aria-label="Origem ou Linhagem"
                        className="wb-input-tonal px-3 py-1.5 text-xs rounded-xl placeholder:text-[var(--text-secondary)]/60"
                      />
                    </div>

                    <textarea
                      rows={2}
                      value={active.summary}
                      onChange={(e) => patchActiveChar({ summary: e.target.value })}
                      onBlur={flushActiveChar}
                      placeholder="Resumo rápido ou frase marcante..."
                      className="wb-input-tonal w-full px-3 py-2 text-xs leading-relaxed rounded-xl placeholder:text-[var(--text-secondary)]/60 resize-none"
                    />
                  </div>
                </div>
              </div>

              {/* 5 Compact Sheet Tabs */}
              <div
                role="tablist"
                aria-label="Seções da ficha do personagem"
                className="flex items-center gap-1 overflow-x-auto odira-scroll border-b border-[var(--wb-border-hairline)] pb-1.5"
              >
                {SHEET_TABS.map(({ id, label, icon: Icon }) => {
                  const isAct = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={isAct}
                      onClick={() => setActiveTab(id)}
                      className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isAct
                          ? 'bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] border border-[var(--wb-accent-ring)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] border border-transparent'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              {/* TAB 1: IDENTIDADE & ANATOMIA CLICÁVEL */}
              {activeTab === 'identidade' && (
                <div className="space-y-4">
                  <div className="wb-surface-card rounded-2xl p-4 sm:p-5 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <label className="space-y-1">
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Nome Completo
                        </span>
                        <input
                          type="text"
                          value={profile.fullName || ''}
                          onChange={(e) => patchProfile({ fullName: e.target.value })}
                          placeholder="Nome civil / completo"
                          className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Apelidos / Epítetos
                        </span>
                        <input
                          type="text"
                          value={profile.aliases || ''}
                          onChange={(e) => patchProfile({ aliases: e.target.value })}
                          placeholder="Ex.: A Sombra do Norte"
                          className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Idade
                        </span>
                        <input
                          type="text"
                          value={profile.age || ''}
                          onChange={(e) => patchProfile({ age: e.target.value })}
                          placeholder="Ex.: 26 anos"
                          className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Origem / Lar
                        </span>
                        <input
                          type="text"
                          value={profile.origin || ''}
                          onChange={(e) => patchProfile({ origin: e.target.value })}
                          placeholder="Cidade, reino ou planeta"
                          className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                        />
                      </label>
                      <label className="space-y-1 sm:col-span-2">
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Ocupação
                        </span>
                        <input
                          type="text"
                          value={profile.occupation || ''}
                          onChange={(e) => patchProfile({ occupation: e.target.value })}
                          placeholder="Ex.: Cartógrafa, Capitã..."
                          className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                        />
                      </label>
                    </div>

                    <StatusImportanceVisualControls
                      status={profile.status}
                      importance={active.properties.importancia ?? 3}
                      onChangeStatus={(val) => patchProfile({ status: val })}
                      onChangeImportance={(val) =>
                        onUpdateNote(active.id, {
                          properties: { ...active.properties, importancia: val },
                        })
                      }
                    />
                  </div>

                  {/* Interactive Linked / Blank Mannequin + Region Details */}
                  <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,300px)_1fr] gap-4 items-start">
                    <CharacterBodyMap
                      linkedAvatar={linkedAvatar}
                      characterName={active.title}
                      bodyDetails={profile.bodyDetails}
                      selectedRegion={selectedBodyRegion}
                      onSelectRegion={setSelectedBodyRegion}
                    />

                    <div className="wb-surface-card rounded-2xl p-4 sm:p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--wb-border-hairline)]">
                        <div>
                          <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                            Detalhes da Região:{' '}
                            {BODY_REGIONS.find((r) => r.id === selectedBodyRegion)?.label}
                          </h3>
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            {BODY_REGIONS.find((r) => r.id === selectedBodyRegion)?.description}
                          </p>
                        </div>
                      </div>

                      {selectedBodyRegion === 'general' && (() => {
                        const gen = profile.bodyDetails?.general || {};
                        const syncSkin = gen.syncSkinWithStudio !== false;
                        const effectiveSkin =
                          syncSkin && linkedAvatar
                            ? linkedAvatar.config.skinColor
                            : gen.skinColor || linkedAvatar?.config.skinColor || '#F3D2C1';
                        return (
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-3 p-2.5 rounded-xl bg-[var(--bg-app)]/60 border border-[var(--wb-border-hairline)]">
                              <div className="flex items-center gap-2.5">
                                <input
                                  type="color"
                                  aria-label="Cor de pele"
                                  value={effectiveSkin}
                                  disabled={syncSkin && Boolean(linkedAvatar)}
                                  onChange={(e) =>
                                    patchBodyRegion('general', { skinColor: e.target.value })
                                  }
                                  className="w-7 h-7 rounded-lg border border-[var(--wb-border-hairline)] bg-transparent cursor-pointer disabled:opacity-60"
                                />
                                <div>
                                  <div className="text-[11px] font-medium text-[var(--text-primary)]">
                                    Cor de Pele ({effectiveSkin})
                                  </div>
                                  <div className="text-[10px] text-[var(--text-secondary)]">
                                    {syncSkin && linkedAvatar
                                      ? 'Sincronizado com o Estúdio'
                                      : 'Cor manual independente'}
                                  </div>
                                </div>
                              </div>
                              <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={syncSkin}
                                  onChange={(e) =>
                                    patchBodyRegion('general', {
                                      syncSkinWithStudio: e.target.checked,
                                    })
                                  }
                                  className="accent-[var(--accent-primary)]"
                                />
                                <span>Sincronizar com Estúdio</span>
                              </label>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--bg-app)]/60 border border-[var(--wb-border-hairline)] text-xs text-[var(--text-primary)] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={gen.hasLimbs !== false}
                                  onChange={(e) =>
                                    patchBodyRegion('general', { hasLimbs: e.target.checked })
                                  }
                                  className="accent-[var(--accent-primary)]"
                                />
                                <span>Possui todos os membros</span>
                              </label>
                              <input
                                type="text"
                                value={gen.limbHealth || ''}
                                onChange={(e) =>
                                  patchBodyRegion('general', { limbHealth: e.target.value })
                                }
                                placeholder="Saúde dos membros / corpo..."
                                aria-label="Saúde dos membros"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={gen.scars || ''}
                                onChange={(e) =>
                                  patchBodyRegion('general', { scars: e.target.value })
                                }
                                placeholder="Cicatrizes / marcas..."
                                aria-label="Cicatrizes"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={gen.bodyHair || ''}
                                onChange={(e) =>
                                  patchBodyRegion('general', { bodyHair: e.target.value })
                                }
                                placeholder="Pelos corporais..."
                                aria-label="Pelos"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={gen.accessories || ''}
                                onChange={(e) =>
                                  patchBodyRegion('general', { accessories: e.target.value })
                                }
                                placeholder="Acessórios gerais..."
                                aria-label="Acessórios gerais"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl sm:col-span-2"
                              />
                            </div>
                            <textarea
                              rows={2}
                              value={gen.extraContext || ''}
                              onChange={(e) =>
                                patchBodyRegion('general', { extraContext: e.target.value })
                              }
                              placeholder="Contexto extra sobre o corpo..."
                              className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl resize-y"
                            />
                          </div>
                        );
                      })()}

                      {selectedBodyRegion === 'head' && (() => {
                        const head = profile.bodyDetails?.head || {};
                        return (
                          <div className="space-y-2.5">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <input
                                type="text"
                                value={head.hair || ''}
                                onChange={(e) => patchBodyRegion('head', { hair: e.target.value })}
                                placeholder="Cabelo (cor, corte, textura)"
                                aria-label="Cabelo"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={head.eyes || ''}
                                onChange={(e) => patchBodyRegion('head', { eyes: e.target.value })}
                                placeholder="Olhos (cor, formato, expressão)"
                                aria-label="Olhos"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={head.mouth || ''}
                                onChange={(e) => patchBodyRegion('head', { mouth: e.target.value })}
                                placeholder="Boca / dentes / cicatrizes"
                                aria-label="Boca"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={head.nose || ''}
                                onChange={(e) => patchBodyRegion('head', { nose: e.target.value })}
                                placeholder="Nariz"
                                aria-label="Nariz"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={head.ears || ''}
                                onChange={(e) => patchBodyRegion('head', { ears: e.target.value })}
                                placeholder="Orelhas (formato, tamanho)"
                                aria-label="Orelhas"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={head.piercings || ''}
                                onChange={(e) =>
                                  patchBodyRegion('head', { piercings: e.target.value })
                                }
                                placeholder="Piercings"
                                aria-label="Piercings"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={head.piercingImplications || ''}
                                onChange={(e) =>
                                  patchBodyRegion('head', {
                                    piercingImplications: e.target.value,
                                  })
                                }
                                placeholder="O que os piercings implicam (cultura, posto...)"
                                aria-label="Implicações dos piercings"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl sm:col-span-2"
                              />
                              <input
                                type="text"
                                value={head.scars || ''}
                                onChange={(e) => patchBodyRegion('head', { scars: e.target.value })}
                                placeholder="Cicatrizes no rosto/cabeça"
                                aria-label="Cicatrizes na cabeça"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={head.bodyHair || ''}
                                onChange={(e) =>
                                  patchBodyRegion('head', { bodyHair: e.target.value })
                                }
                                placeholder="Barba / pelos faciais / sobrancelhas"
                                aria-label="Pelos faciais"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={head.accessories || ''}
                                onChange={(e) =>
                                  patchBodyRegion('head', { accessories: e.target.value })
                                }
                                placeholder="Óculos, brincos, coroas, chapéus..."
                                aria-label="Acessórios na cabeça"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                            </div>
                            <textarea
                              rows={2}
                              value={head.extraContext || ''}
                              onChange={(e) =>
                                patchBodyRegion('head', { extraContext: e.target.value })
                              }
                              placeholder="Contexto extra da cabeça..."
                              className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl resize-y"
                            />
                          </div>
                        );
                      })()}

                      {selectedBodyRegion === 'torso' && (() => {
                        const torso = profile.bodyDetails?.torso || {};
                        return (
                          <div className="space-y-2.5">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <input
                                type="text"
                                value={torso.clothing || ''}
                                onChange={(e) =>
                                  patchBodyRegion('torso', { clothing: e.target.value })
                                }
                                placeholder="Roupas principais / armadura"
                                aria-label="Roupas do torso"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={torso.physique || ''}
                                onChange={(e) =>
                                  patchBodyRegion('torso', { physique: e.target.value })
                                }
                                placeholder="Tipo de fisionomia (atlética, esguia...)"
                                aria-label="Fisionomia"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={torso.height || ''}
                                onChange={(e) =>
                                  patchBodyRegion('torso', { height: e.target.value })
                                }
                                placeholder="Altura (ex.: 1,74m)"
                                aria-label="Altura"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={torso.weight || ''}
                                onChange={(e) =>
                                  patchBodyRegion('torso', { weight: e.target.value })
                                }
                                placeholder="Peso (ex.: 68kg)"
                                aria-label="Peso"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={torso.breasts || ''}
                                onChange={(e) =>
                                  patchBodyRegion('torso', { breasts: e.target.value })
                                }
                                placeholder="Seios / tórax"
                                aria-label="Seios ou tórax"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={torso.scars || ''}
                                onChange={(e) =>
                                  patchBodyRegion('torso', { scars: e.target.value })
                                }
                                placeholder="Cicatrizes no torso"
                                aria-label="Cicatrizes no torso"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={torso.bodyHair || ''}
                                onChange={(e) =>
                                  patchBodyRegion('torso', { bodyHair: e.target.value })
                                }
                                placeholder="Pelos no torso"
                                aria-label="Pelos no torso"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={torso.accessories || ''}
                                onChange={(e) =>
                                  patchBodyRegion('torso', { accessories: e.target.value })
                                }
                                placeholder="Colares, cintos, capas..."
                                aria-label="Acessórios no torso"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                            </div>
                            <textarea
                              rows={2}
                              value={torso.extraContext || ''}
                              onChange={(e) =>
                                patchBodyRegion('torso', { extraContext: e.target.value })
                              }
                              placeholder="Contexto extra do torso..."
                              className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl resize-y"
                            />
                          </div>
                        );
                      })()}

                      {selectedBodyRegion === 'arm' && (() => {
                        const arm = profile.bodyDetails?.arm || {};
                        return (
                          <div className="space-y-2.5">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <input
                                type="text"
                                value={arm.dominantHand || ''}
                                onChange={(e) =>
                                  patchBodyRegion('arm', { dominantHand: e.target.value })
                                }
                                placeholder="Mão dominante (Destra, Canhota, Ambidestra)"
                                aria-label="Mão dominante"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={arm.fingerCount || ''}
                                onChange={(e) =>
                                  patchBodyRegion('arm', { fingerCount: e.target.value })
                                }
                                placeholder="Quantidade de dedos (ex.: 5 por mão)"
                                aria-label="Quantidade de dedos"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={arm.nailColor || ''}
                                onChange={(e) =>
                                  patchBodyRegion('arm', { nailColor: e.target.value })
                                }
                                placeholder="Cor das unhas / esmalte"
                                aria-label="Cor das unhas"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={arm.limbHealth || ''}
                                onChange={(e) =>
                                  patchBodyRegion('arm', { limbHealth: e.target.value })
                                }
                                placeholder="Saúde dos braços / próteses"
                                aria-label="Saúde dos braços"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--bg-app)]/60 border border-[var(--wb-border-hairline)] text-xs text-[var(--text-primary)] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={arm.hasLimb !== false}
                                  onChange={(e) =>
                                    patchBodyRegion('arm', { hasLimb: e.target.checked })
                                  }
                                  className="accent-[var(--accent-primary)]"
                                />
                                <span>Possui ambos os braços</span>
                              </label>
                              <input
                                type="text"
                                value={arm.scars || ''}
                                onChange={(e) =>
                                  patchBodyRegion('arm', { scars: e.target.value })
                                }
                                placeholder="Cicatrizes / tatuagens nos braços"
                                aria-label="Cicatrizes nos braços"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={arm.bodyHair || ''}
                                onChange={(e) =>
                                  patchBodyRegion('arm', { bodyHair: e.target.value })
                                }
                                placeholder="Pelos nos braços / mãos"
                                aria-label="Pelos nos braços"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={arm.accessories || ''}
                                onChange={(e) =>
                                  patchBodyRegion('arm', { accessories: e.target.value })
                                }
                                placeholder="Pulseiras, anéis, luvas, braçadeiras..."
                                aria-label="Acessórios nos braços"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                            </div>
                            <textarea
                              rows={2}
                              value={arm.extraContext || ''}
                              onChange={(e) =>
                                patchBodyRegion('arm', { extraContext: e.target.value })
                              }
                              placeholder="Contexto extra de braços e mãos..."
                              className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl resize-y"
                            />
                          </div>
                        );
                      })()}

                      {selectedBodyRegion === 'legs' && (() => {
                        const legs = profile.bodyDetails?.legs || {};
                        return (
                          <div className="space-y-2.5">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <input
                                type="text"
                                value={legs.shoes || ''}
                                onChange={(e) =>
                                  patchBodyRegion('legs', { shoes: e.target.value })
                                }
                                placeholder="Sapatos / calçados"
                                aria-label="Sapatos"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={legs.pants || ''}
                                onChange={(e) =>
                                  patchBodyRegion('legs', { pants: e.target.value })
                                }
                                placeholder="Calças / saia / vestimenta inferior"
                                aria-label="Calças"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={legs.underwearPreference || ''}
                                onChange={(e) =>
                                  patchBodyRegion('legs', {
                                    underwearPreference: e.target.value,
                                  })
                                }
                                placeholder="Preferência de roupa íntima"
                                aria-label="Preferência de roupa íntima"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={legs.genitalia || ''}
                                onChange={(e) =>
                                  patchBodyRegion('legs', { genitalia: e.target.value })
                                }
                                placeholder="Órgão genital / anatomia íntima"
                                aria-label="Órgão genital"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--bg-app)]/60 border border-[var(--wb-border-hairline)] text-xs text-[var(--text-primary)] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={legs.hasLimb !== false}
                                  onChange={(e) =>
                                    patchBodyRegion('legs', { hasLimb: e.target.checked })
                                  }
                                  className="accent-[var(--accent-primary)]"
                                />
                                <span>Possui ambas as pernas</span>
                              </label>
                              <input
                                type="text"
                                value={legs.limbHealth || ''}
                                onChange={(e) =>
                                  patchBodyRegion('legs', { limbHealth: e.target.value })
                                }
                                placeholder="Saúde das pernas / mobilidade"
                                aria-label="Saúde das pernas"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={legs.scars || ''}
                                onChange={(e) =>
                                  patchBodyRegion('legs', { scars: e.target.value })
                                }
                                placeholder="Cicatrizes nas pernas"
                                aria-label="Cicatrizes nas pernas"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={legs.bodyHair || ''}
                                onChange={(e) =>
                                  patchBodyRegion('legs', { bodyHair: e.target.value })
                                }
                                placeholder="Pelos nas pernas"
                                aria-label="Pelos nas pernas"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                              <input
                                type="text"
                                value={legs.accessories || ''}
                                onChange={(e) =>
                                  patchBodyRegion('legs', { accessories: e.target.value })
                                }
                                placeholder="Tornozeleiras, coldres de coxa..."
                                aria-label="Acessórios nas pernas"
                                className="wb-input-tonal px-3 py-2 text-xs rounded-xl"
                              />
                            </div>
                            <textarea
                              rows={2}
                              value={legs.extraContext || ''}
                              onChange={(e) =>
                                patchBodyRegion('legs', { extraContext: e.target.value })
                              }
                              placeholder="Contexto extra das pernas..."
                              className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl resize-y"
                            />
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  <div className="wb-surface-card rounded-2xl p-4 sm:p-5">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                        Resumo Geral da Aparência & Vestimenta
                      </span>
                      <textarea
                        rows={3}
                        value={profile.appearance || ''}
                        onChange={(e) => patchProfile({ appearance: e.target.value })}
                        placeholder="Visão geral da aparência, postura e presença..."
                        className="wb-input-tonal w-full px-3 py-2.5 text-xs leading-relaxed rounded-xl resize-y"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* TAB 2: PSICOLOGIA (CÉREBRO SVG + TRAÇOS + RELAÇÕES) */}
              {activeTab === 'psicologia' && (
                <div className="space-y-4">
                  <CharacterBrainSvg
                    selectedRegion={selectedBrainRegion}
                    onSelectRegion={setSelectedBrainRegion}
                    brainData={profile.brainRegions}
                  />

                  {(() => {
                    const regionMeta =
                      BRAIN_REGIONS.find((r) => r.id === selectedBrainRegion) || BRAIN_REGIONS[0];
                    const regionData = profile.brainRegions?.[regionMeta.id] || {};
                    return (
                      <div className="wb-surface-card rounded-2xl p-4 sm:p-5 space-y-3 border border-[var(--wb-accent-ring)]/50">
                        <div className="flex items-center gap-2 pb-2 border-b border-[var(--wb-border-hairline)]">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: regionMeta.color }}
                          />
                          <div>
                            <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                              {regionMeta.label}
                            </h3>
                            <p className="text-[11px] text-[var(--text-secondary)]">
                              {regionMeta.role}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <label className="space-y-1 sm:col-span-2">
                            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                              Funcionamento / Síntese
                            </span>
                            <textarea
                              rows={2}
                              value={regionData.summary || ''}
                              onChange={(e) =>
                                patchBrainRegion(regionMeta.id, { summary: e.target.value })
                              }
                              placeholder={regionMeta.placeholders.summary}
                              className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl resize-y"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                              Traços Dominantes
                            </span>
                            <input
                              type="text"
                              value={regionData.traits || ''}
                              onChange={(e) =>
                                patchBrainRegion(regionMeta.id, { traits: e.target.value })
                              }
                              placeholder={regionMeta.placeholders.traits}
                              className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                              Gatilhos / Estímulos
                            </span>
                            <input
                              type="text"
                              value={regionData.triggers || ''}
                              onChange={(e) =>
                                patchBrainRegion(regionMeta.id, { triggers: e.target.value })
                              }
                              placeholder={regionMeta.placeholders.triggers}
                              className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                            />
                          </label>
                          <label className="space-y-1 sm:col-span-2">
                            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                              Notas Profundas
                            </span>
                            <textarea
                              rows={2}
                              value={regionData.notes || ''}
                              onChange={(e) =>
                                patchBrainRegion(regionMeta.id, { notes: e.target.value })
                              }
                              placeholder={regionMeta.placeholders.notes}
                              className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl resize-y"
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="wb-surface-card rounded-2xl p-4 sm:p-5 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Arquétipo
                        </span>
                        <input
                          type="text"
                          value={profile.archetype || ''}
                          onChange={(e) => patchProfile({ archetype: e.target.value })}
                          placeholder="Ex.: Exploradora Cética"
                          className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Falha Trágica
                        </span>
                        <input
                          type="text"
                          value={profile.flaw || ''}
                          onChange={(e) => patchProfile({ flaw: e.target.value })}
                          placeholder="Ex.: Incapaz de confiar em aliados"
                          className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Desejo Central
                        </span>
                        <input
                          type="text"
                          value={profile.desire || ''}
                          onChange={(e) => patchProfile({ desire: e.target.value })}
                          placeholder="O que busca acima de tudo?"
                          className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Medo Profundo
                        </span>
                        <input
                          type="text"
                          value={profile.fear || ''}
                          onChange={(e) => patchProfile({ fear: e.target.value })}
                          placeholder="O que mais teme perder ou enfrentar?"
                          className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <MbtiVisualSelector
                        value={profile.mbti}
                        onChange={(nextMbti) => patchProfile({ mbti: nextMbti })}
                      />
                      <ZodiacVisualSelector
                        universeId={universeId}
                        value={profile.zodiac}
                        bibleEntryId={profile.zodiacBibleEntryId}
                        bibleEntries={bibleEntries}
                        onChange={(zodiacName, linkedBibleId) =>
                          patchProfile({
                            zodiac: zodiacName,
                            zodiacBibleEntryId: linkedBibleId,
                          })
                        }
                        onSaveBibleEntry={onSaveBibleEntry}
                        onNotify={onNotify}
                      />
                    </div>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                        Personalidade
                      </span>
                      <textarea
                        rows={2}
                        value={profile.personality || ''}
                        onChange={(e) => patchProfile({ personality: e.target.value })}
                        placeholder="Traços psicológicos, valores, contradições..."
                        className="wb-input-tonal w-full px-3 py-2 text-xs leading-relaxed rounded-xl resize-y"
                      />
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Arco Interno
                        </span>
                        <textarea
                          rows={3}
                          value={profile.internalArc || ''}
                          onChange={(e) => patchProfile({ internalArc: e.target.value })}
                          placeholder="Transformação emocional e moral..."
                          className="wb-input-tonal w-full px-3 py-2 text-xs leading-relaxed rounded-xl resize-y"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Arco Externo
                        </span>
                        <textarea
                          rows={3}
                          value={profile.externalArc || ''}
                          onChange={(e) => patchProfile({ externalArc: e.target.value })}
                          placeholder="Jornada visível na trama..."
                          className="wb-input-tonal w-full px-3 py-2 text-xs leading-relaxed rounded-xl resize-y"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Roleplay Interpretation Subsection */}
                  <WbSectionCard
                    title="Perfil de Interpretação"
                    icon={<Sparkles className="w-3.5 h-3.5" />}
                    collapsible
                    open={roleplayExpanded}
                    onOpenChange={setRoleplayExpanded}
                    trailing={
                      <span className="text-[11px] text-[var(--accent-primary)] hidden sm:inline">
                        Calibra o chat da personagem
                      </span>
                    }
                    className="border-[var(--wb-accent-ring)]"
                    bodyClassName="space-y-3"
                  >
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                        Saudação Inicial (Greeting)
                      </span>
                      <textarea
                        rows={2}
                        value={profile.roleplayGreeting || ''}
                        onChange={(e) => patchProfile({ roleplayGreeting: e.target.value })}
                        placeholder='Ex.: *ajeita o casaco sob a chuva* "Você chegou atrasado. Trouxe o mapa?"'
                        className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl resize-y"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                        Tom de Voz & Maneirismos
                      </span>
                      <input
                        type="text"
                        value={profile.roleplayTone || profile.voiceTone || ''}
                        onChange={(e) => patchProfile({ roleplayTone: e.target.value })}
                        placeholder="Ex.: Sarcástica, frases curtas, gírias portuárias, evita olhar nos olhos"
                        className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                        Exemplos de Diálogo (Few-shot)
                      </span>
                      <textarea
                        rows={4}
                        value={profile.roleplayExamples || ''}
                        onChange={(e) => patchProfile({ roleplayExamples: e.target.value })}
                        placeholder={
                          'Usuário: Posso confiar em você?\nPersonagem: *sorri de canto* "Confie no pagamento, não em promessas."'
                        }
                        className="wb-input-tonal w-full px-3 py-2 text-xs font-mono rounded-xl resize-y"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                        Diretrizes, Limites & Segredos
                      </span>
                      <textarea
                        rows={2}
                        value={profile.roleplayGuidelines || ''}
                        onChange={(e) => patchProfile({ roleplayGuidelines: e.target.value })}
                        placeholder="O que ela sabe, segredos que esconde e postura diante do interlocutor..."
                        className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl resize-y"
                      />
                    </label>
                  </WbSectionCard>

                  {/* Relações (moved inside Psicologia) */}
                  <div className="pt-2 space-y-2.5">
                    <WbSectionHeader
                      icon={<Link2 className="w-3.5 h-3.5" />}
                      title="Relações & Vínculos Psicológicos"
                      count={(profile.relations || []).length}
                    />
                    <CharacterRelationsBoard
                      active={active}
                      characters={characters}
                      avatars={avatars}
                      onAddRelation={addRelation}
                      onUpdateRelation={updateRelation}
                      onRemoveRelation={removeRelation}
                      onSyncReciprocal={syncReciprocalRelation}
                      onSelectCharacter={(charId) => setSelectedId(charId)}
                    />
                  </div>
                </div>
              )}

              {/* TAB 3: FORÇA (PODERES, ATRIBUTOS & MOCHILA/INVENTÁRIO) */}
              {activeTab === 'habilidades' && (
                <div className="space-y-4">
                  <div className="wb-surface-card rounded-2xl p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-2 border-b border-[var(--wb-border-hairline)]">
                      <div>
                        <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--accent-primary)]">
                          Definição da Força da Personagem
                        </h3>
                        <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                          Descreva de onde vem a força, se é mágica ou mundana, por quê, suas fraquezas gerais e custos gerais.
                        </p>
                      </div>
                      <BackpackSvgButton
                        itemCount={(profile.inventory || []).length}
                        onClick={() => setBackpackOpen(true)}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Fonte de Força / Poder
                        </span>
                        <input
                          type="text"
                          value={profile.powerSource || ''}
                          onChange={(e) => patchProfile({ powerSource: e.target.value })}
                          placeholder="Ex.: Éter astral, engenharia, treino..."
                          className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          É Mágica? Por quê?
                        </span>
                        <input
                          type="text"
                          value={profile.powerMagicOrigin || ''}
                          onChange={(e) => patchProfile({ powerMagicOrigin: e.target.value })}
                          placeholder="Ex.: Sim, pacto ancestral / Não, biomecânica..."
                          className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Fraquezas Gerais
                        </span>
                        <input
                          type="text"
                          value={profile.weaknesses || ''}
                          onChange={(e) => patchProfile({ weaknesses: e.target.value })}
                          placeholder="Limitações físicas, elementais ou psicológicas..."
                          className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Custos Gerais
                        </span>
                        <input
                          type="text"
                          value={profile.powerGeneralCosts || ''}
                          onChange={(e) => patchProfile({ powerGeneralCosts: e.target.value })}
                          placeholder="Ex.: Exaustão vital, perda de memória, desgaste..."
                          className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Estilo de Combate / Tática
                        </span>
                        <input
                          type="text"
                          value={profile.combatStyle || ''}
                          onChange={(e) => patchProfile({ combatStyle: e.target.value })}
                          placeholder="Ex.: Furtividade e lâminas curtas"
                          className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Equipamento Principal
                        </span>
                        <input
                          type="text"
                          value={profile.equipment || ''}
                          onChange={(e) => patchProfile({ equipment: e.target.value })}
                          placeholder="Armas, relíquias, ferramentas..."
                          className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                        />
                      </label>
                    </div>

                    {/* Custom Strength Attributes */}
                    <div className="pt-2 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                          Outros Campos de Força / Atributos
                        </span>
                        <Button variant="secondary" size="xs" onClick={addStrengthAttribute}>
                          <Plus className="w-3 h-3" />
                          <span>Campo de Força</span>
                        </Button>
                      </div>
                      {(profile.strengthAttributes || []).map((attr) => (
                        <div key={attr.id} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={attr.label}
                            onChange={(e) =>
                              updateStrengthAttribute(attr.id, { label: e.target.value })
                            }
                            placeholder="Atributo (ex.: Vigor, Mana, Reflexo)"
                            className="wb-input-tonal w-44 px-2.5 py-1.5 text-xs rounded-lg"
                          />
                          <input
                            type="text"
                            value={attr.value}
                            onChange={(e) =>
                              updateStrengthAttribute(attr.id, { value: e.target.value })
                            }
                            placeholder="Valor / descrição"
                            className="wb-input-tonal flex-1 px-2.5 py-1.5 text-xs rounded-lg"
                          />
                          <WbToolbarIconBtn
                            label="Remover campo de força"
                            variant="danger"
                            onClick={() => removeStrengthAttribute(attr.id)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </WbToolbarIconBtn>
                        </div>
                      ))}
                    </div>
                  </div>

                  <WbSectionHeader
                    icon={<Swords className="w-3.5 h-3.5" />}
                    title="Lista de Habilidades"
                    count={(profile.abilities || []).length}
                    trailing={
                      <Button variant="primary" size="sm" onClick={addAbility} className="h-9 sm:h-8">
                        <Plus className="w-3.5 h-3.5" />
                        <span>Habilidade</span>
                      </Button>
                    }
                  />

                  <div className="space-y-2.5">
                    {(profile.abilities || []).map((ab) => (
                      <div
                        key={ab.id}
                        className="wb-surface-card rounded-2xl p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start gap-2.5">
                          <AccessibleTooltip content="Enviar imagem representativa da habilidade" side="top">
                            <label
                              className="w-10 h-10 rounded-xl bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] flex items-center justify-center shrink-0 mt-0.5 overflow-hidden border border-[var(--wb-border-hairline)] cursor-pointer hover:border-[var(--wb-accent-ring)]"
                              aria-label={`Enviar imagem para ${ab.name || 'habilidade'}`}
                            >
                              {ab.imageUrl ? (
                                <img
                                  src={ab.imageUrl}
                                  alt={ab.name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Shield className="w-4 h-4" />
                              )}
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) handleUploadAbilityImage(ab.id, file);
                                }}
                              />
                            </label>
                          </AccessibleTooltip>
                          <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                            <input
                              type="text"
                              value={ab.name}
                              onChange={(e) => updateAbility(ab.id, { name: e.target.value })}
                              placeholder="Nome da habilidade"
                              className="wb-input-tonal w-full px-2.5 py-1.5 text-xs font-semibold rounded-lg"
                            />
                            <input
                              type="text"
                              value={ab.category}
                              onChange={(e) => updateAbility(ab.id, { category: e.target.value })}
                              placeholder="Tipo (Ativa/Passiva)"
                              className="wb-input-tonal w-full px-2.5 py-1.5 text-[11px] rounded-lg"
                            />
                            <input
                              type="text"
                              value={ab.level}
                              onChange={(e) => updateAbility(ab.id, { level: e.target.value })}
                              placeholder="Nível / Grau"
                              className="wb-input-tonal w-full px-2.5 py-1.5 text-[11px] rounded-lg"
                            />
                            <input
                              type="text"
                              value={ab.cost || ''}
                              onChange={(e) => updateAbility(ab.id, { cost: e.target.value })}
                              placeholder="Custo"
                              className="wb-input-tonal w-full px-2.5 py-1.5 text-[11px] rounded-lg"
                            />
                          </div>
                          <WbToolbarIconBtn
                            label={`Remover ${ab.name || 'habilidade'}`}
                            variant="danger"
                            onClick={() => removeAbility(ab.id)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </WbToolbarIconBtn>
                        </div>
                        <textarea
                          rows={2}
                          value={ab.description}
                          onChange={(e) => updateAbility(ab.id, { description: e.target.value })}
                          placeholder="Efeito, alcance e condições..."
                          className="wb-input-tonal w-full px-3 py-2 text-xs leading-relaxed rounded-xl resize-y"
                        />
                      </div>
                    ))}
                  </div>

                  <CharacterBackpackModal
                    open={backpackOpen}
                    characterName={active.title}
                    items={profile.inventory || []}
                    bibleEntries={bibleEntries}
                    onChangeItems={(nextItems: CharacterInventoryItem[]) =>
                      patchProfile({ inventory: nextItems })
                    }
                    onOpenBibleEntry={(entryId) => onNavigateTarget?.('bible', entryId)}
                    onClose={() => setBackpackOpen(false)}
                  />
                </div>
              )}

              {/* TAB 5: GALERIA VISUAL */}
              {activeTab === 'galeria' && (
                <div className="space-y-4">
                  <WbSectionHeader
                    icon={<ImageIcon className="w-3.5 h-3.5" />}
                    title="Referências Visuais"
                    count={(profile.visualLinks || []).length}
                    trailing={
                      <div className="flex items-center gap-1.5">
                        <WbToolbarIconBtn
                          label="Abrir Estúdio de Avatar"
                          variant="secondary"
                          onClick={() => setStudioOpen(true)}
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                        </WbToolbarIconBtn>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => setVisualPickerOpen((v) => !v)}
                          className="h-9 sm:h-8"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Vincular Visual</span>
                        </Button>
                      </div>
                    }
                  />

                  {visualPickerOpen && (
                    <div className="wb-surface-card rounded-2xl border-[var(--wb-accent-ring)] p-3.5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text-primary)]">
                          Escolher do Cofre (Avatar SVG · Estúdio 3D · Galeria · MoodBoard)
                        </span>
                        <WbToolbarIconBtn
                          label="Fechar seletor visual"
                          onClick={() => setVisualPickerOpen(false)}
                        >
                          <X className="w-3.5 h-3.5" />
                        </WbToolbarIconBtn>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 max-h-64 overflow-y-auto odira-scroll pr-1">
                        {avatars.map((av) => (
                          <button
                            key={`av_${av.id}`}
                            type="button"
                            onClick={() =>
                              addVisualLink({
                                source: 'avatar',
                                sourceId: av.id,
                                label: av.name || 'Avatar SVG',
                                imageUrl: av.previewDataUrl || '',
                              })
                            }
                            className="wb-gallery-card p-2 rounded-xl text-left space-y-1.5 cursor-pointer"
                          >
                            <div className="aspect-square rounded-lg overflow-hidden bg-[var(--bg-app)] flex items-center justify-center">
                              {av.previewDataUrl ? (
                                <img
                                  src={av.previewDataUrl}
                                  alt={av.name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <AvatarSvg
                                  config={av.config}
                                  name={av.name}
                                  className="w-full h-full"
                                />
                              )}
                            </div>
                            <div className="text-[11px] font-medium text-[var(--text-primary)] truncate">
                              {av.name}
                            </div>
                            <div className="text-[9px] uppercase tracking-wider text-[var(--text-secondary)]">
                              Avatar SVG
                            </div>
                          </button>
                        ))}

                        {scenes3d.map((sc) => (
                          <button
                            key={`3d_${sc.id}`}
                            type="button"
                            onClick={() =>
                              addVisualLink({
                                source: '3d',
                                sourceId: sc.id,
                                label: sc.name,
                                imageUrl: sc.previewDataUrl || '',
                              })
                            }
                            className="wb-gallery-card p-2 rounded-xl text-left space-y-1.5 cursor-pointer"
                          >
                            <div className="aspect-square rounded-lg overflow-hidden bg-[var(--bg-app)] flex items-center justify-center">
                              {sc.previewDataUrl ? (
                                <img
                                  src={sc.previewDataUrl}
                                  alt={sc.name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Box className="w-6 h-6 text-[var(--text-secondary)]" />
                              )}
                            </div>
                            <div className="text-[11px] font-medium text-[var(--text-primary)] truncate">
                              {sc.name}
                            </div>
                            <div className="text-[9px] uppercase tracking-wider text-[var(--text-secondary)]">
                              Estúdio 3D
                            </div>
                          </button>
                        ))}

                        {galleryItems
                          .filter((g) => g.kind === 'image')
                          .map((g) => (
                            <button
                              key={`gal_${g.id}`}
                              type="button"
                              onClick={() =>
                                addVisualLink({
                                  source: 'galeria',
                                  sourceId: g.id,
                                  label: g.name,
                                  imageUrl: g.thumbDataUrl || '',
                                })
                              }
                              className="wb-gallery-card p-2 rounded-xl text-left space-y-1.5 cursor-pointer"
                            >
                              <div className="aspect-square rounded-lg overflow-hidden bg-[var(--bg-app)] flex items-center justify-center">
                                {g.thumbDataUrl ? (
                                  <img
                                    src={g.thumbDataUrl}
                                    alt={g.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <ImageIcon className="w-6 h-6 text-[var(--text-secondary)]" />
                                )}
                              </div>
                              <div className="text-[11px] font-medium text-[var(--text-primary)] truncate">
                                {g.name}
                              </div>
                              <div className="text-[9px] uppercase tracking-wider text-[var(--text-secondary)]">
                                Galeria
                              </div>
                            </button>
                          ))}

                        {moodboards.map((mb) => {
                          const firstImg = mb.cards.find((c) => c.imageUrl)?.imageUrl || '';
                          return (
                            <button
                              key={`mb_${mb.id}`}
                              type="button"
                              onClick={() =>
                                addVisualLink({
                                  source: 'moodboard',
                                  sourceId: mb.id,
                                  label: mb.name,
                                  imageUrl: firstImg,
                                })
                              }
                              className="wb-gallery-card p-2 rounded-xl text-left space-y-1.5 cursor-pointer"
                            >
                              <div className="aspect-square rounded-lg overflow-hidden bg-[var(--bg-app)] flex items-center justify-center">
                                {firstImg ? (
                                  <img
                                    src={firstImg}
                                    alt={mb.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <LayoutGrid className="w-6 h-6 text-[var(--text-secondary)]" />
                                )}
                              </div>
                              <div className="text-[11px] font-medium text-[var(--text-primary)] truncate">
                                {mb.name}
                              </div>
                              <div className="text-[9px] uppercase tracking-wider text-[var(--text-secondary)]">
                                MoodBoard
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {(profile.visualLinks || []).length === 0 ? (
                    <WbEmptyState
                      icon={<ImageIcon className="w-6 h-6" />}
                      title="Nenhuma referência visual vinculada"
                      action={
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => setVisualPickerOpen(true)}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Vincular do Cofre</span>
                        </Button>
                      }
                    />
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                      {(profile.visualLinks || []).map((vis) => {
                        const avObj =
                          vis.source === 'avatar'
                            ? avatars.find((a) => a.id === vis.sourceId)
                            : undefined;
                        return (
                          <div
                            key={vis.id}
                            className={`wb-gallery-card group relative aspect-[4/5] rounded-2xl overflow-hidden bg-[var(--bg-app)] ${
                              vis.isPrimary
                                ? 'ring-2 ring-[var(--accent-primary)] border-[var(--accent-primary)]'
                                : ''
                            }`}
                          >
                            {vis.imageUrl ? (
                              <img
                                src={vis.imageUrl}
                                alt={vis.label}
                                className="w-full h-full object-cover"
                              />
                            ) : avObj ? (
                              <AvatarSvg
                                config={avObj.config}
                                name={vis.label}
                                className="w-full h-full"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center">
                                <ImageIcon className="w-8 h-8 text-[var(--text-secondary)] opacity-45" />
                              </div>
                            )}

                            {/* Subtle bottom gradient caption */}
                            <div
                              className="absolute inset-x-0 bottom-0 pt-10 pb-2.5 px-3 pointer-events-none"
                              style={{ background: 'var(--wb-scrim)' }}
                            >
                              <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                                {vis.label}
                              </div>
                              <div className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                                {vis.source}
                              </div>
                            </div>

                            {/* Primary indicator pill */}
                            {vis.isPrimary && (
                              <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-sm">
                                <Star className="w-2.5 h-2.5 fill-current" />
                                <span>Principal</span>
                              </span>
                            )}

                            {/* Floating top-right actions (visible on touch, smooth reveal on hover/focus) */}
                            <div className="absolute top-2 right-2 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity duration-150">
                              <AccessibleTooltip content="Definir como retrato principal" side="top">
                                <button
                                  type="button"
                                  onClick={() => setPrimaryVisual(vis)}
                                  aria-label="Definir como retrato principal"
                                  className={`w-8 h-8 rounded-xl backdrop-blur-md border border-[var(--wb-border-hairline)] bg-[var(--bg-surface)]/85 flex items-center justify-center transition-colors cursor-pointer ${
                                    vis.isPrimary
                                      ? 'text-[var(--accent-primary)]'
                                      : 'text-[var(--text-secondary)] hover:text-[var(--accent-primary)]'
                                  }`}
                                >
                                  <Star
                                    className={`w-3.5 h-3.5 ${vis.isPrimary ? 'fill-current' : ''}`}
                                  />
                                </button>
                              </AccessibleTooltip>
                              <AccessibleTooltip content={`Desvincular ${vis.label}`} side="top">
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchProfile({
                                      visualLinks: (profile.visualLinks || []).filter(
                                        (x) => x.id !== vis.id
                                      ),
                                    })
                                  }
                                  aria-label={`Desvincular ${vis.label}`}
                                  className="w-8 h-8 rounded-xl backdrop-blur-md border border-[var(--wb-border-hairline)] bg-[var(--bg-surface)]/85 text-[var(--text-secondary)] hover:text-rose-400 flex items-center justify-center transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </AccessibleTooltip>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'blocos' && active && (() => {
                const activeCharEntity =
                  entities.find((e) => e.id === active.id) || convertCharacterNoteToEntity(active);
                const unifiedLinks = collectUnifiedBacklinks(activeCharEntity, {
                  notes,
                  events,
                  maps,
                  entities,
                  visualBoard,
                });
                const manuscriptChapters = notes.filter(
                  (n) => n.type !== 'personagem' && n.noteStyle !== 'livre'
                );
                const defaultOrder = DEFAULT_DOSSIER_SECTIONS.map((s) => s.id);
                const currentOrder =
                  profile.dossierConfig?.sectionOrder &&
                  profile.dossierConfig.sectionOrder.length > 0
                    ? profile.dossierConfig.sectionOrder
                    : defaultOrder;
                const hiddenSet = new Set(profile.dossierConfig?.hiddenSections || []);

                const moveSection = (idx: number, dir: -1 | 1) => {
                  const target = idx + dir;
                  if (target < 0 || target >= currentOrder.length) return;
                  const next = [...currentOrder];
                  const [moved] = next.splice(idx, 1);
                  next.splice(target, 0, moved);
                  patchProfile({
                    dossierConfig: {
                      ...(profile.dossierConfig || {}),
                      sectionOrder: next,
                    },
                  });
                };

                const toggleSectionVisibility = (secId: string) => {
                  const nextHidden = new Set(hiddenSet);
                  if (nextHidden.has(secId)) nextHidden.delete(secId);
                  else nextHidden.add(secId);
                  patchProfile({
                    dossierConfig: {
                      ...(profile.dossierConfig || {}),
                      sectionOrder: currentOrder,
                      hiddenSections: Array.from(nextHidden),
                    },
                  });
                };

                return (
                  <div className="space-y-4">
                    <div className="wb-surface-card rounded-2xl p-4 sm:p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--wb-border-hairline)]">
                        <div>
                          <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--accent-primary)]">
                            Debug · Ordem & Exibição do Dossiê
                          </h3>
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            Reordene e controle quais seções aparecem no Modo Dossiê desta personagem.
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        {currentOrder.map((secId, idx) => {
                          const meta = DEFAULT_DOSSIER_SECTIONS.find((s) => s.id === secId);
                          if (!meta) return null;
                          const isHidden = hiddenSet.has(secId);
                          return (
                            <div
                              key={secId}
                              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-app)]/60"
                            >
                              <span
                                className={`text-xs font-medium ${
                                  isHidden
                                    ? 'line-through text-[var(--text-secondary)]'
                                    : 'text-[var(--text-primary)]'
                                }`}
                              >
                                {idx + 1}. {meta.label}
                              </span>
                              <div className="flex items-center gap-1">
                                <WbToolbarIconBtn
                                  label={`Mover ${meta.label} para cima`}
                                  onClick={() => moveSection(idx, -1)}
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </WbToolbarIconBtn>
                                <WbToolbarIconBtn
                                  label={`Mover ${meta.label} para baixo`}
                                  onClick={() => moveSection(idx, 1)}
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </WbToolbarIconBtn>
                                <WbToolbarIconBtn
                                  label={
                                    isHidden
                                      ? `Mostrar ${meta.label} no dossiê`
                                      : `Ocultar ${meta.label} no dossiê`
                                  }
                                  active={!isHidden}
                                  onClick={() => toggleSectionVisibility(secId)}
                                >
                                  {isHidden ? (
                                    <EyeOff className="w-3.5 h-3.5" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                                  )}
                                </WbToolbarIconBtn>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <EntityForm
                      entity={activeCharEntity}
                      allEntities={entities}
                      customCategories={customCategories}
                      hideHeader
                      eras={eras}
                      events={events}
                      chapters={manuscriptChapters}
                      backlinks={unifiedLinks}
                      onChange={(nextEnt) => {
                        onSaveEntity?.(nextEnt);
                      }}
                      onNavigateBacklink={onNavigateBacklink}
                      onSelectEntity={(targetId) => {
                        const targetEnt = entities.find((e) => e.id === targetId);
                        if (targetEnt?.type === 'personagem') {
                          setSelectedId(targetId);
                        } else {
                          onNavigateTarget?.('bible', targetId);
                        }
                      }}
                      onNotify={onNotify}
                    />
                  </div>
                );
              })()}

              <WbEditorialRule />

              {/* Collapsible Tópicos Extras */}
              <WbSectionCard
                title="Tópicos Extras"
                icon={<Palette className="w-3.5 h-3.5" />}
                count={topics.length}
                collapsible
                open={!topicsCollapsed}
                onOpenChange={(isOpen) => setTopicsCollapsed(!isOpen)}
                bodyClassName="space-y-2.5"
              >
                {topics.map((topic) => (
                  <div
                    key={topic.id}
                    className="p-3 rounded-xl bg-[var(--bg-app)]/60 border border-[var(--wb-border-hairline)] space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={topic.title}
                        onChange={(e) =>
                          updateTopics(
                            topics.map((t) =>
                              t.id === topic.id ? { ...t, title: e.target.value } : t
                            )
                          )
                        }
                        className="flex-1 bg-transparent text-xs font-semibold text-[var(--text-primary)] focus:outline-none"
                      />
                      <WbToolbarIconBtn
                        label="Remover tópico"
                        variant="danger"
                        onClick={() => updateTopics(topics.filter((t) => t.id !== topic.id))}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </WbToolbarIconBtn>
                    </div>
                    <textarea
                      rows={2}
                      value={topic.content}
                      onChange={(e) =>
                        updateTopics(
                          topics.map((t) =>
                            t.id === topic.id ? { ...t, content: e.target.value } : t
                          )
                        )
                      }
                      placeholder="Notas livres..."
                      className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={addTopic}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl border border-dashed border-[var(--wb-border-hairline)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--wb-accent-ring)] transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Novo tópico</span>
                </button>
              </WbSectionCard>

              {/* Aparições na Escrita */}
              {writingMentions.length > 0 && (
                <WbSectionCard
                  title="Aparições na Escrita"
                  icon={<BookOpen className="w-3.5 h-3.5" />}
                  count={writingMentions.length}
                  collapsible
                  defaultOpen={false}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {writingMentions.map((m) => (
                      <button
                        key={m.noteId}
                        type="button"
                        onClick={() => onSelectNote?.(m.noteId)}
                        className="wb-surface-card wb-surface-card-interactive group text-left p-3 rounded-xl space-y-1 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] truncate">
                            {m.title}
                          </span>
                          <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded-full bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] shrink-0">
                            {m.count}×
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">
                          {m.snippet}
                        </p>
                      </button>
                    ))}
                  </div>
                </WbSectionCard>
              )}

              {/* Collapsible Backlinks */}
              <WbSectionCard
                title="Backlinks"
                icon={<Link2 className="w-3.5 h-3.5" />}
                count={characterBacklinks.length}
                collapsible
                open={!backlinksCollapsed}
                onOpenChange={(isOpen) => setBacklinksCollapsed(!isOpen)}
              >
                {characterBacklinks.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">
                    Nenhuma menção com [[{active.title || 'Personagem'}]].
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {characterBacklinks.map((match) => (
                      <button
                        key={`${match.noteId}_${match.matchKind}`}
                        type="button"
                        onClick={() => onSelectNote?.(match.noteId)}
                        className="wb-surface-card wb-surface-card-interactive group text-left p-3 rounded-xl space-y-1 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] truncate">
                            {match.noteTitle || 'Sem título'}
                          </span>
                          <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-secondary)] group-hover:text-[var(--accent-primary)] shrink-0" />
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">
                          {match.snippet}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </WbSectionCard>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
