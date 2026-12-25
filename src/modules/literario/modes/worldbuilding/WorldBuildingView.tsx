import { useEffect, useState, type CSSProperties } from 'react';
import { Activity, Network } from 'lucide-react';
import type {
  AppSettings,
  CharacterAvatar,
  ConlangDictionary,
  CrossModuleLink,
  GalleryMediaItem,
  MoodBoard,
  Scene3DData,
  TimelineEra,
  TimelineEvent,
  Universe,
  UniverseWorldIdentity,
  VaultNote,
  WorldBibleEntry,
  WorldBuildingSubTab,
  WorldLocation,
  WorldMap,
} from '../../../../core/types/vault';
import { WORLD_SUBTABS_REGISTRY } from '../../../../core/registry/moduleModesRegistry';
import { generateId } from '../../../../shared/utils/vaultLogic';
import { AccessibleTooltip } from '../../../../shared/ui';
import { TimelineView } from './tabs/TimelineView';
import { MapView } from './tabs/MapView';
import { WorldBibleView } from './tabs/WorldBibleView';
import { ConlangDictionaryView } from './tabs/ConlangDictionaryView';
import { CharactersView } from './tabs/CharactersView';
import { DEFAULT_SETTINGS } from '../../../../core/data/settingsDefaults';
import { WbToolbarIconBtn } from './WorldBuildingPrimitives';
import { UniverseHealthDrawer } from './UniverseHealthDrawer';
import { UniverseGraphModal } from './UniverseGraphModal';
import {
  loadUniverseIdentity,
  saveUniverseIdentity,
  UniverseCrestSvg,
  UniverseIdentityModal,
  type UniverseIdentityConfig,
} from './UniverseIdentityModal';
import type { WorldBuildingTargetKind } from './worldBuildingWave1Utils';

interface WorldBuildingViewProps {
  activeSubTab: WorldBuildingSubTab;
  onChangeSubTab: (tab: WorldBuildingSubTab) => void;
  universe: Universe;
  notes: VaultNote[];
  avatars: CharacterAvatar[];
  events: TimelineEvent[];
  maps: WorldMap[];
  locations?: WorldLocation[];
  bibleEntries: WorldBibleEntry[];
  focusedBibleId?: string | null;
  onClearFocusedBibleId?: () => void;
  conlangDictionaries: ConlangDictionary[];
  galleryItems: GalleryMediaItem[];
  moodboards: MoodBoard[];
  scenes3d: Scene3DData[];
  crossLinks: CrossModuleLink[];
  darkMode: boolean;
  settings?: AppSettings;
  onSaveEvent: (ev: TimelineEvent) => void;
  onDeleteEvent: (id: string) => void;
  onUpdateEras: (eras: TimelineEra[]) => void;
  onSelectNote: (noteId: string) => void;
  onCreateCharacterNote: (created: VaultNote) => void;
  onUpdateNote: (id: string, patch: Partial<VaultNote>) => void;
  onPatchNote?: (id: string, updater: (current: VaultNote) => VaultNote) => void;
  onDeleteNote: (id: string) => void;
  onSaveAvatar: (avatar: CharacterAvatar, isNew: boolean) => void;
  onDeleteAvatar: (id: string) => void;
  onApplyAvatarToNote: (noteId: string, previewDataUrl: string, avatarId?: string) => void;
  onCreateLinkedNote: (title: string, initialBody?: string) => string;
  onCreateMap: (map: WorldMap) => void;
  onUpdateMap: (mapId: string, updater: (map: WorldMap) => WorldMap) => void;
  onDeleteMap: (mapId: string) => void;
  onCreateLocation?: (loc: WorldLocation) => void;
  onUpdateLocation?: (id: string, patch: Partial<WorldLocation>) => void;
  onDeleteLocation?: (id: string) => void;
  onSaveBibleEntry: (entry: WorldBibleEntry) => void;
  onPatchBibleEntry?: (id: string, updater: (current: WorldBibleEntry) => WorldBibleEntry) => void;
  onDeleteBibleEntry: (id: string) => void;
  onSaveConlangDict: (dict: ConlangDictionary) => void;
  onPatchConlangDict?: (id: string, updater: (current: ConlangDictionary) => ConlangDictionary) => void;
  onDeleteConlangDict: (id: string) => void;
  onUpdateUniverseIdentity?: (universeId: string, identity: UniverseWorldIdentity) => void;
  onNotify?: (msg: string) => void;
}

const SUBTABS = WORLD_SUBTABS_REGISTRY;

export function WorldBuildingView({
  activeSubTab,
  onChangeSubTab,
  universe,
  notes,
  avatars,
  events,
  maps,
  locations = [],
  bibleEntries,
  focusedBibleId: externalFocusedBibleId,
  onClearFocusedBibleId,
  conlangDictionaries,
  galleryItems,
  moodboards,
  scenes3d,
  crossLinks,
  darkMode,
  settings,
  onSaveEvent,
  onDeleteEvent,
  onUpdateEras,
  onSelectNote,
  onCreateCharacterNote,
  onUpdateNote,
  onPatchNote,
  onDeleteNote,
  onSaveAvatar,
  onDeleteAvatar,
  onApplyAvatarToNote,
  onCreateLinkedNote,
  onCreateMap,
  onUpdateMap,
  onDeleteMap,
  onSaveBibleEntry,
  onPatchBibleEntry,
  onDeleteBibleEntry,
  onSaveConlangDict,
  onPatchConlangDict,
  onDeleteConlangDict,
  onUpdateUniverseIdentity,
  onNotify,
}: WorldBuildingViewProps) {
  const [internalFocusedBibleId, setInternalFocusedBibleId] = useState<string | null>(null);
  const [internalFocusedCharacterId, setInternalFocusedCharacterId] = useState<string | null>(null);
  const [internalFocusedEventId, setInternalFocusedEventId] = useState<string | null>(null);
  const [healthOpen, setHealthOpen] = useState(false);
  const [graphOpen, setGraphOpen] = useState(false);
  const [identityOpen, setIdentityOpen] = useState(false);
  const [universeIdentity, setUniverseIdentity] = useState<UniverseIdentityConfig>(() => ({
    ...loadUniverseIdentity(universe.id),
    ...(universe.worldIdentity || {}),
  }));
  useEffect(() => {
    setUniverseIdentity({
      ...loadUniverseIdentity(universe.id),
      ...(universe.worldIdentity || {}),
    });
  }, [universe.id, universe.worldIdentity]);
  const handleUpdateIdentity = (next: UniverseIdentityConfig) => {
    setUniverseIdentity(next);
    saveUniverseIdentity(universe.id, next);
    onUpdateUniverseIdentity?.(universe.id, next);
  };
  const studioAccentStyle: CSSProperties | undefined = universeIdentity.accentHex
    ? ({
        '--accent-primary': universeIdentity.accentHex,
        '--wb-accent-soft': `color-mix(in srgb, ${universeIdentity.accentHex} 14%, transparent)`,
        '--wb-accent-ring': `color-mix(in srgb, ${universeIdentity.accentHex} 38%, transparent)`,
        '--wb-accent-glow': `color-mix(in srgb, ${universeIdentity.accentHex} 18%, transparent)`,
      } as CSSProperties)
    : undefined;
  const characterCount = notes.filter((n) => n.type === 'personagem').length;

  useEffect(() => {
    if (externalFocusedBibleId) {
      setInternalFocusedBibleId(externalFocusedBibleId);
    }
  }, [externalFocusedBibleId]);

  const focusedBibleId = externalFocusedBibleId || internalFocusedBibleId;

  const handleOpenLocationOrBible = (_kind: 'location' | 'bible', id: string) => {
    setInternalFocusedBibleId(id);
    onChangeSubTab('biblia');
  };

  const handleNavigateTarget = (kind: WorldBuildingTargetKind, id: string) => {
    if (kind === 'bible') {
      setInternalFocusedBibleId(id);
      onChangeSubTab('biblia');
    } else if (kind === 'character') {
      setInternalFocusedCharacterId(id);
      onChangeSubTab('personagens');
    } else if (kind === 'event') {
      setInternalFocusedEventId(id);
      onChangeSubTab('cronologia');
    } else if (kind === 'map') {
      onChangeSubTab('mapas');
    } else {
      onSelectNote(id);
    }
  };

  return (
    <div style={studioAccentStyle} className="wb-studio flex flex-col h-full min-h-0 bg-transparent">
      <nav
        aria-label="Seções do WorldBuilding"
        className="h-11 sm:h-12 px-2 sm:px-4 border-b border-[var(--wb-border-hairline)] bg-[var(--bg-surface)]/85 backdrop-blur-md flex items-center justify-between gap-1.5 sm:gap-3 shrink-0"
      >
        <div
          role="tablist"
          aria-label="Abas do WorldBuilding"
          className="flex-1 min-w-0 flex items-center gap-0.5 sm:gap-1 overflow-x-auto no-scrollbar py-1 -mx-0.5 px-0.5"
        >
          {SUBTABS.map(({ id, label, icon: Icon }) => {
            const active = activeSubTab === id;
            const count =
              id === 'biblia'
                ? bibleEntries.length
                : id === 'personagens'
                ? characterCount
                : id === 'dicionario'
                ? conlangDictionaries.reduce((acc, d) => acc + d.entries.length, 0)
                : id === 'cronologia'
                ? events.length
                : maps.length;
            return (
              <AccessibleTooltip key={id} content={count > 0 ? `${label} (${count})` : label} side="bottom">
                <button
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onChangeSubTab(id)}
                  className={`relative inline-flex items-center gap-1 sm:gap-1.5 h-8 px-2 sm:px-3 rounded-xl text-[11px] sm:text-xs font-medium transition-[background-color,color,border-color,transform] duration-150 whitespace-nowrap shrink-0 cursor-pointer border active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/60 ${
                    active
                      ? 'bg-[var(--wb-accent-soft)] border-[var(--wb-accent-ring)] text-[var(--accent-primary)] shadow-[var(--surface-top-highlight)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] border-transparent'
                  }`}
                >
                  <Icon
                    className="w-[14px] h-[14px] sm:w-[15px] sm:h-[15px] shrink-0"
                    strokeWidth={active ? 2 : 1.75}
                  />
                  <span>{label}</span>
                  {count > 0 && (
                    <span
                      className={`hidden sm:inline-block font-mono text-[10px] tabular-nums px-1.5 py-0.5 rounded-full leading-none ${
                        active
                          ? 'bg-[var(--accent-primary)]/18 text-[var(--accent-primary)]'
                          : 'bg-[var(--hover-tint)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              </AccessibleTooltip>
            );
          })}
        </div>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <WbToolbarIconBtn
            label="Teia Geral do Universo (Grafo)"
            variant="secondary"
            active={graphOpen}
            onClick={() => setGraphOpen(true)}
            className="w-8 h-8"
          >
            <Network className="w-3.5 h-3.5" />
          </WbToolbarIconBtn>
          <WbToolbarIconBtn
            label="Saúde do Universo"
            variant="secondary"
            active={healthOpen}
            onClick={() => setHealthOpen(true)}
            className="w-8 h-8"
          >
            <Activity className="w-3.5 h-3.5" />
          </WbToolbarIconBtn>
          <AccessibleTooltip content="Personalizar identidade do universo (brasão, capa e acento)" side="bottom">
            <button
              type="button"
              onClick={() => setIdentityOpen(true)}
              aria-label="Personalizar identidade do universo"
              className="inline-flex items-center justify-center gap-2 w-8 lg:w-auto h-8 lg:px-2.5 rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-app)]/55 hover:border-[var(--wb-accent-ring)] transition cursor-pointer shrink-0"
            >
              <UniverseCrestSvg
                crest={universeIdentity.crest}
                className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0"
              />
              <span className="hidden lg:inline font-editorial text-xs font-medium text-[var(--text-primary)] max-w-[160px] truncate">
                {universe.name}
              </span>
            </button>
          </AccessibleTooltip>
        </div>
      </nav>

      <div key={activeSubTab} className="flex-1 min-h-0 overflow-hidden odira-tab-enter">
        {activeSubTab === 'biblia' && (
          <WorldBibleView
            universeId={universe.id}
            entries={bibleEntries}
            notes={notes}
            events={events}
            maps={maps}
            locations={locations}
            selectedEntryId={focusedBibleId}
            onSelectEntryId={(id) => {
              setInternalFocusedBibleId(id);
              if (externalFocusedBibleId && id !== externalFocusedBibleId) {
                onClearFocusedBibleId?.();
              }
            }}
            onNavigateTarget={handleNavigateTarget}
            onSaveEntry={onSaveBibleEntry}
            onPatchEntry={onPatchBibleEntry}
            onDeleteEntry={onDeleteBibleEntry}
            onNotify={onNotify}
          />
        )}

        {activeSubTab === 'personagens' && (
          <CharactersView
            universeId={universe.id}
            notes={notes}
            avatars={avatars}
            locations={locations}
            bibleEntries={bibleEntries}
            events={events}
            maps={maps}
            focusedCharacterId={internalFocusedCharacterId}
            galleryItems={galleryItems}
            moodboards={moodboards}
            scenes3d={scenes3d}
            crossLinks={crossLinks}
            onSelectNote={onSelectNote}
            onNavigateTarget={handleNavigateTarget}
            onCreateCharacter={() => {
              const now = new Date().toISOString();
              const created: VaultNote = {
                id: generateId('note'),
                universeId: universe.id,
                title: `Personagem ${characterCount + 1}`,
                aliases: [],
                type: 'personagem',
                supertags: [],
                summary: '',
                editorMode: 'documento',
                blocks: [{ id: generateId('b'), type: 'paragraph', content: '', indent: 0 }],
                properties: {
                  status: 'rascunho',
                  mundoNome: universe.name,
                  importancia: 3,
                  custom: {},
                },
                snapshots: [],
                createdAt: now,
                updatedAt: now,
              };
              onCreateCharacterNote(created);
              return created;
            }}
            onUpdateNote={onUpdateNote}
            onPatchNote={onPatchNote}
            onDeleteNote={onDeleteNote}
            onSaveAvatar={onSaveAvatar}
            onDeleteAvatar={onDeleteAvatar}
            onApplyAvatarToNote={onApplyAvatarToNote}
            onSaveBibleEntry={onSaveBibleEntry}
            onNotify={(msg) => onNotify?.(msg)}
          />
        )}

        {activeSubTab === 'dicionario' && (
          <ConlangDictionaryView
            universeId={universe.id}
            dictionaries={conlangDictionaries}
            onSaveDictionary={onSaveConlangDict}
            onPatchDictionary={onPatchConlangDict}
            onDeleteDictionary={onDeleteConlangDict}
            onNotify={onNotify}
          />
        )}

        {activeSubTab === 'cronologia' && (
          <TimelineView
            universeId={universe.id}
            eras={universe.eras}
            events={events}
            notes={notes}
            bibleEntries={bibleEntries}
            maps={maps}
            focusedEventId={internalFocusedEventId}
            settings={settings}
            onSaveEvent={onSaveEvent}
            onDeleteEvent={onDeleteEvent}
            onUpdateEras={onUpdateEras}
            onSelectNote={onSelectNote}
            onNavigateTarget={handleNavigateTarget}
          />
        )}

        {activeSubTab === 'mapas' && (
          <MapView
            universeId={universe.id}
            maps={maps}
            notes={notes}
            locations={locations}
            bibleEntries={bibleEntries}
            galleryItems={galleryItems}
            darkMode={darkMode}
            settings={settings ?? DEFAULT_SETTINGS}
            onCreateMap={onCreateMap}
            onUpdateMap={onUpdateMap}
            onDeleteMap={onDeleteMap}
            onSelectNote={onSelectNote}
            onCreateLinkedNote={onCreateLinkedNote}
            onOpenLocationOrBible={handleOpenLocationOrBible}
          />
        )}
      </div>
      <UniverseGraphModal
        open={graphOpen}
        onClose={() => setGraphOpen(false)}
        universeName={universe.name}
        bibleEntries={bibleEntries}
        notes={notes}
        events={events}
        maps={maps}
        onNavigateTarget={handleNavigateTarget}
      />
      <UniverseHealthDrawer
        open={healthOpen}
        onClose={() => setHealthOpen(false)}
        universeName={universe.name}
        bibleEntries={bibleEntries}
        notes={notes}
        events={events}
        maps={maps}
        onNavigateTarget={handleNavigateTarget}
      />
      <UniverseIdentityModal
        open={identityOpen}
        onClose={() => setIdentityOpen(false)}
        universeName={universe.name}
        identity={universeIdentity}
        onChange={handleUpdateIdentity}
      />
    </div>
  );
}
