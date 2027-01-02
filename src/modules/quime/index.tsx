import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BookUser,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudUpload,
  Crosshair,
  Eye,
  EyeOff,
  Flower2,
  Home,
  MessageCircle,
  MessageSquare,
  Moon,
  Music,
  PencilRuler,
  Play,
  Shirt,
  Sparkles,
  Sun,
  Sunset,
  Trash2,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useAiConfig } from '../../core/hooks/useAiConfig';
import type { VaultNote } from '../../core/types/vault';
import { auth } from '../../services/firebaseClient';
import { AiOptionalBanner } from '../../shared/components/AiOptionalBanner';
import { DialogueBox, type DialogueBoxHandle } from './components/DialogueBox';
import { MapEditorPanel } from './components/MapEditorPanel';
import { CharacterAppearanceStudio } from './components/MzPickers';
import { PixelIconButton } from './components/PixelUi';
import { ProximityChatBar } from './components/ProximityChatBar';
import {
  buildDefaultResidentAppearance,
  ResidentsModal,
} from './components/ResidentsModal';
import {
  extractLiteraryCharacterSummary,
  generateNpcDialogueWithAi,
} from './gemmaDialogue';
import { AREA_RESIDENCIAL_MAP } from './data/areaResidencialMap';
import { FNAF_PIZZERIA_MAP } from './data/fnafPizzeriaMap';
import { PIZZERIA_FOREST_MAP } from './data/pizzeriaForestMap';
import { ensureVilaWestPizzeriaPortal, VILA_QUIME_MAP } from './data/vilaQuimeMap';
import type { EditorDragUpdate } from './engine';
import { FnafShiftHud } from './fnaf/FnafShiftHud';
import { useFnafShiftController } from './fnaf/useFnafShiftController';
import {
  ACTION_DEFAULT_LABELS,
  inferDefaultPropCollision,
  normalizeMapLights,
  removeInteractablesInTileRect,
  removeOrphanedPortals,
  sanitizeMapInteractables,
} from './mapIntegrity';
import { MINIGAME_REGISTRY, MinigameHostModal } from './minigames/MinigameHostModal';
import {
  buildMultiplayerResidentialMap,
  canUserEditQuimeMap,
  claimOrMoveUserHouseToLot,
  createInitialUserHouseMap,
  getHouseOwnerUidFromMap,
  HOUSE_MAP_PREFIX,
  isQuimeAdminUser,
  makeHouseMapId,
  publishGlobalMapAsAdmin,
  publishGlobalWeatherAsAdmin,
  QuimePresencePublisher,
  resolveDisplayName,
  saveOwnHouseToCloud,
  subscribeMapPresence,
  subscribeQuimeGlobalWorld,
  subscribeResidentialHouses,
  updateHouseOwnerDisplayName,
} from './multiplayerHub';
import {
  isQuimeJukeboxPlaying,
  playPixelSfx,
  toggleQuimeJukebox,
} from './pixelAudio';
import { QuimeCanvas } from './QuimeCanvas';
import {
  cloneData,
  createBlankMap,
  createDefaultSave,
  downloadJsonFile,
  ensureMapHasTileset,
  loadQuimeSave,
  readJsonFile,
  resizeMapGrid,
  saveQuimeProject,
} from './storage';
import type {
  ActiveDialogueState,
  Direction,
  LiteraryCharacterSummary,
  LiteraryResidentRecord,
  LocalPlayerPose,
  MapInteractable,
  MapLightObject,
  MapNpcSpawn,
  MapPortal,
  MapPropInstance,
  MinigameId,
  MzCharacterRef,
  MzFacesetRef,
  NpcEmoteKind,
  ObjectActionKind,
  PlayerAppearance,
  QuimeEditorState,
  QuimeHudState,
  QuimeHouseRecord,
  QuimeMapData,
  QuimeProjectSave,
  RemotePlayerSnapshot,
  SavedWardrobeLook,
  TimeOfDay,
  WeatherKind,
  ZoomLevel,
} from './types';
import { rollNextWeather, WEATHER_META, WEATHER_ORDER } from './weatherSystem';
import './quime.css';

const TIME_ORDER: ReadonlyArray<TimeOfDay> = ['manha', 'tarde', 'noite'];

const TIME_META: Record<TimeOfDay, { label: string }> = {
  manha: { label: 'Manhã' },
  tarde: { label: 'Fim de tarde' },
  noite: { label: 'Noite' },
};

function TimeIcon({ timeOfDay }: { timeOfDay: TimeOfDay }) {
  if (timeOfDay === 'tarde') {
    return <Sunset className="w-[15px] h-[15px]" strokeWidth={2} />;
  }
  if (timeOfDay === 'noite') {
    return <Moon className="w-[15px] h-[15px]" strokeWidth={2} />;
  }
  return <Sun className="w-[15px] h-[15px]" strokeWidth={2} />;
}

function WeatherIcon({ weather }: { weather: WeatherKind }) {
  switch (weather) {
    case 'cloudy':
      return <Cloud className="w-[15px] h-[15px]" strokeWidth={2} />;
    case 'rain':
      return <CloudRain className="w-[15px] h-[15px]" strokeWidth={2} />;
    case 'storm':
      return <CloudLightning className="w-[15px] h-[15px]" strokeWidth={2} />;
    case 'petals':
      return <Flower2 className="w-[15px] h-[15px]" strokeWidth={2} />;
    case 'fog':
      return <CloudFog className="w-[15px] h-[15px]" strokeWidth={2} />;
    case 'snow':
      return <CloudSnow className="w-[15px] h-[15px]" strokeWidth={2} />;
    default:
      return <Sun className="w-[15px] h-[15px]" strokeWidth={2} />;
  }
}

export interface QuimeModuleViewProps {
  workspaceName?: string;
  /** Somente leitura: fichas de personagem já salvas no módulo Literário. */
  characterNotes?: VaultNote[];
}

export function QuimeModuleView({
  workspaceName = 'default',
  characterNotes = [],
}: QuimeModuleViewProps) {
  const storageKey = workspaceName.trim().toLowerCase() || 'default';
  const [save, setSave] = useState<QuimeProjectSave>(() => loadQuimeSave(storageKey));
  const [activeMapId, setActiveMapId] = useState<string>(() => {
    const initial = loadQuimeSave(storageKey);
    return initial.maps[VILA_QUIME_MAP.id]
      ? VILA_QUIME_MAP.id
      : Object.keys(initial.maps)[0] || VILA_QUIME_MAP.id;
  });

  const [undoStack, setUndoStack] = useState<QuimeMapData[]>([]);
  const [zoom, setZoom] = useState<ZoomLevel>(1);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>(() => loadQuimeSave(storageKey).timeOfDay ?? 'manha');
  const [weather, setWeather] = useState<WeatherKind>(() => loadQuimeSave(storageKey).weather ?? 'clear');
  const [wardrobeOpen, setWardrobeOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [lotPickerOpen, setLotPickerOpen] = useState(false);
  const [lotPickerPromptedUid, setLotPickerPromptedUid] = useState<string | null>(null);
  const [displayNameDraft, setDisplayNameDraft] = useState(() => loadQuimeSave(storageKey).player.name);
  const [lookNameInput, setLookNameInput] = useState('');
  const [jukeboxPlaying, setJukeboxPlaying] = useState(() => isQuimeJukeboxPlaying());
  const [authUser, setAuthUser] = useState<User | null>(() => auth.currentUser);
  const [remotePlayers, setRemotePlayers] = useState<RemotePlayerSnapshot[]>([]);
  const [cloudHouses, setCloudHouses] = useState<Record<string, QuimeHouseRecord>>({});
  const [cloudPublicMaps, setCloudPublicMaps] = useState<Record<string, QuimeMapData>>({});
  const [dirtyMapIds, setDirtyMapIds] = useState<Record<string, true>>({});
  const [localSpeechTrigger, setLocalSpeechTrigger] = useState<{ text: string; seq: number } | null>(null);
  const [localEmoteTrigger, setLocalEmoteTrigger] = useState<{ kind: NpcEmoteKind; seq: number } | null>(null);
  const [adminPublishToast, setAdminPublishToast] = useState<string | null>(null);
  const [showDebugHitboxes, setShowDebugHitboxes] = useState(false);
  const aiConfig = useAiConfig();
  const [gemmaEnabled, setGemmaEnabled] = useState<boolean>(() => aiConfig.ready);
  const [aiNoticeOpen, setAiNoticeOpen] = useState(false);
  const [residentsOpen, setResidentsOpen] = useState(false);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [interactSignal, setInteractSignal] = useState(0);
  const [fading, setFading] = useState(false);
  const [dialogue, setDialogue] = useState<ActiveDialogueState | null>(null);
  const [activeMinigame, setActiveMinigame] = useState<{
    gameId: MinigameId;
    stationId: string;
    label: string;
  } | null>(null);
  const [emoteTrigger, setEmoteTrigger] = useState<{
    npcId: string;
    kind: NpcEmoteKind;
    seq: number;
  } | null>(null);
  const [virtualDir, setVirtualDir] = useState<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const [editor, setEditor] = useState<QuimeEditorState>({
    active: false,
    layer: 'propsYSort',
    tool: 'select',
    selection: { sheet: 'Outside_B', tx: 8, ty: 6, tw: 2, th: 2 },
    placingNpcId: null,
    selectedPropId: null,
    selectedLightId: null,
  });

  const dialogueBoxRef = useRef<DialogueBoxHandle | null>(null);
  const emoteSeqRef = useRef(0);
  const speechSeqRef = useRef(0);
  const lastStrokeCellRef = useRef<string>('');
  const presencePublisherRef = useRef<QuimePresencePublisher | null>(null);
  const lastLocalPoseRef = useRef<LocalPlayerPose | null>(null);
  const presenceChannelRef = useRef<string>(activeMapId);
  const houseSaveTimerRef = useRef<number | null>(null);

  const isAdmin = isQuimeAdminUser(authUser?.email);
  const isOnlineHubActive = Boolean(authUser && authUser.emailVerified);
  const effectiveAiEnabled = aiConfig.ready && gemmaEnabled;
  const prevAiReadyRef = useRef<boolean>(aiConfig.ready);

  useEffect(() => {
    if (aiConfig.ready) {
      setAiNoticeOpen(false);
      if (!prevAiReadyRef.current) {
        setGemmaEnabled(true);
      }
    }
    prevAiReadyRef.current = aiConfig.ready;
  }, [aiConfig.ready]);

  const literaryCharacters = useMemo<LiteraryCharacterSummary[]>(
    () => characterNotes.map(extractLiteraryCharacterSummary),
    [characterNotes]
  );

  const literaryCharactersById = useMemo(
    () => new Map(literaryCharacters.map((c) => [c.id, c])),
    [literaryCharacters]
  );

  const literaryResidents = save.literaryResidents ?? [];

  const activeLiteraryResidentsInCurrentMap = useMemo(
    () => literaryResidents.filter((r) => r.mapId === activeMapId).length,
    [literaryResidents, activeMapId]
  );

  const broadcastSpeechBubble = useCallback((text: string) => {
    const clean = text.trim().slice(0, 120);
    if (!clean) return;
    speechSeqRef.current += 1;
    setLocalSpeechTrigger({ text: clean, seq: speechSeqRef.current });
    playPixelSfx('click');
    const publisher = presencePublisherRef.current;
    if (publisher) {
      const bid = publisher.sendSpeechBubble(clean);
      window.setTimeout(() => publisher.clearExpiredVisuals(bid), 5300);
    }
  }, []);

  const fnaf = useFnafShiftController({
    storageKey,
    activeMapId,
    authUser,
    playerDisplayName: resolveDisplayName(
      save.player.name,
      authUser?.displayName,
      authUser?.email
    ),
    onOpenDialogue: setDialogue,
    onBroadcastSpeechBubble: broadcastSpeechBubble,
  });

  presenceChannelRef.current = fnaf.presenceChannelMapId;

  // Merge local official maps + Admin-published cloud maps + dynamic Residential Neighborhood + per-user Houses
  // IMPORTANT: Local edits marked dirty (e.g. while Admin edits before clicking CloudUpload) take precedence over cloud snapshots!
  const allRuntimeMaps = useMemo<Record<string, QuimeMapData>>(() => {
    const merged: Record<string, QuimeMapData> = {
      [PIZZERIA_FOREST_MAP.id]: PIZZERIA_FOREST_MAP,
      [FNAF_PIZZERIA_MAP.id]: FNAF_PIZZERIA_MAP,
      ...save.maps,
    };
    for (const [id, pubMap] of Object.entries(cloudPublicMaps)) {
      if (
        id === FNAF_PIZZERIA_MAP.id &&
        !(pubMap.tilesets ?? []).some((ts) => ts.id === 'Fazbear_B')
      ) {
        continue;
      }
      if (!dirtyMapIds[id]) {
        merged[id] = pubMap;
      }
    }
    if (merged[VILA_QUIME_MAP.id]) {
      merged[VILA_QUIME_MAP.id] = ensureVilaWestPizzeriaPortal(merged[VILA_QUIME_MAP.id]);
    }
    const baseResidential =
      dirtyMapIds[AREA_RESIDENCIAL_MAP.id]
        ? save.maps[AREA_RESIDENCIAL_MAP.id] ?? AREA_RESIDENCIAL_MAP
        : cloudPublicMaps[AREA_RESIDENCIAL_MAP.id] ?? save.maps[AREA_RESIDENCIAL_MAP.id] ?? AREA_RESIDENCIAL_MAP;
    merged[AREA_RESIDENCIAL_MAP.id] = buildMultiplayerResidentialMap(
      baseResidential,
      cloudHouses,
      authUser?.uid
    );
    for (const house of Object.values(cloudHouses)) {
      const hMapId = makeHouseMapId(house.ownerUid);
      const localHouse = house.ownerUid === authUser?.uid ? save.maps[hMapId] : undefined;
      merged[hMapId] = dirtyMapIds[hMapId] && localHouse ? localHouse : localHouse ?? house.map;
    }

    // Injeta moradores das fichas do Literário em seus respectivos mapas (caminhando com Y-sorting e colisão)
    if (literaryResidents.length > 0) {
      const byMap = new Map<string, LiteraryResidentRecord[]>();
      for (const rec of literaryResidents) {
        if (!literaryCharactersById.has(rec.characterId)) continue;
        const list = byMap.get(rec.mapId) ?? [];
        list.push(rec);
        byMap.set(rec.mapId, list);
      }

      for (const [mapId, recs] of byMap.entries()) {
        const baseMap = merged[mapId];
        if (!baseMap) continue;
        const existingIds = new Set(baseMap.npcs.map((n) => n.id));
        const extraNpcs: MapNpcSpawn[] = [];
        const t = baseMap.tileSize;

        recs.forEach((rec, idx) => {
          if (existingIds.has(rec.id)) return;
          const char = literaryCharactersById.get(rec.characterId);
          if (!char) return;

          const offsetX = ((idx % 3) - 1) * 2;
          const offsetY = Math.floor(idx / 3) * 2 + 1;
          const rawTx = rec.spawnTx ?? baseMap.playerSpawn.tx + offsetX;
          const rawTy = rec.spawnTy ?? baseMap.playerSpawn.ty + offsetY;
          const clampedTx = Math.max(2, Math.min(baseMap.width - 3, Math.round(rawTx)));
          const clampedTy = Math.max(2, Math.min(baseMap.height - 3, Math.round(rawTy)));

          const minX = Math.max(2, clampedTx - 5);
          const maxX = Math.min(baseMap.width - 3, clampedTx + 5);
          const minY = Math.max(2, clampedTy - 4);
          const maxY = Math.min(baseMap.height - 3, clampedTy + 4);

          const greeting = char.roleplayGreeting?.trim();
          const summaryFallback = char.summary?.trim();

          extraNpcs.push({
            id: rec.id,
            name: char.name,
            character: rec.character,
            face: rec.face,
            x: (clampedTx + 0.5) * t,
            y: (clampedTy + 0.85) * t,
            direction: 'down',
            defaultEmote: 'dots',
            personality: char.personality || char.summary || 'morador da vila',
            wanderBounds: {
              minX,
              maxX: Math.max(minX + 1, maxX),
              minY,
              maxY: Math.max(minY + 1, maxY),
            },
            dialogueByTime: {
              manha: [
                {
                  text:
                    greeting ||
                    summaryFallback ||
                    `Bom dia! Eu sou ${char.name}. Que manhã tranquila por aqui.`,
                  emote: 'music',
                  mood: 'happy',
                },
              ],
              tarde: [
                {
                  text:
                    greeting ||
                    summaryFallback ||
                    `Boa tarde! Caminhar por ${baseMap.name} a esta hora faz bem.`,
                },
              ],
              noite: [
                {
                  text:
                    greeting ||
                    summaryFallback ||
                    `Boa noite! A vila fica tão serena sob as estrelas.`,
                },
              ],
            },
          });
        });

        if (extraNpcs.length > 0) {
          merged[mapId] = {
            ...baseMap,
            npcs: [...baseMap.npcs, ...extraNpcs],
          };
        }
      }
    }

    return merged;
  }, [
    save.maps,
    cloudPublicMaps,
    cloudHouses,
    dirtyMapIds,
    authUser?.uid,
    literaryResidents,
    literaryCharactersById,
  ]);

  const currentMap = allRuntimeMaps[activeMapId] ?? allRuntimeMaps[VILA_QUIME_MAP.id] ?? VILA_QUIME_MAP;
  const canEditCurrentMap = canUserEditQuimeMap(currentMap, authUser);

  // Hard lock: force-exit Edit Mode immediately whenever currentMap is not editable by current user
  useEffect(() => {
    if (editor.active && !canEditCurrentMap) {
      setEditor((prev) => ({
        ...prev,
        active: false,
        placingNpcId: null,
        selectedPropId: null,
        selectedLightId: null,
      }));
    }
  }, [editor.active, canEditCurrentMap]);

  // Auth listener + Presence Publisher lifecycle
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (u) => {
      setAuthUser(u);
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    const publisher = new QuimePresencePublisher();
    publisher.startHeartbeat();
    presencePublisherRef.current = publisher;

    const onUnload = () => {
      void publisher.removePresence();
    };
    window.addEventListener('pagehide', onUnload);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('pagehide', onUnload);
      window.removeEventListener('beforeunload', onUnload);
      publisher.dispose();
      presencePublisherRef.current = null;
    };
  }, []);

  useEffect(() => {
    presencePublisherRef.current?.setContext(authUser, save.player);
  }, [authUser, save.player]);

  // Global world weather & Admin public map listener
  useEffect(() => {
    if (!isOnlineHubActive) return;
    return subscribeQuimeGlobalWorld({
      onWeatherState: (globalWeather) => {
        setWeather(globalWeather);
      },
      onPublicMap: (pubMap) => {
        setCloudPublicMaps((prev) => ({ ...prev, [pubMap.id]: pubMap }));
      },
    });
  }, [isOnlineHubActive]);

  // Residential houses listener
  useEffect(() => {
    if (!isOnlineHubActive) return;
    return subscribeResidentialHouses((houses) => {
      setCloudHouses(houses);
    });
  }, [isOnlineHubActive]);

  // Prompt user to choose a "VENDE-SE" lot every time they enter the module authenticated
  useEffect(() => {
    if (!isOnlineHubActive || !authUser) {
      setLotPickerPromptedUid(null);
      setLotPickerOpen(false);
      return;
    }
    if (lotPickerPromptedUid !== authUser.uid) {
      setLotPickerPromptedUid(authUser.uid);
      setLotPickerOpen(true);
    }
  }, [isOnlineHubActive, authUser, lotPickerPromptedUid]);

  // Map-scoped multiplayer presence listener (supports isolated `fnaf_shift:<shiftId>` Co-op rooms & Solo shift isolation!)
  useEffect(() => {
    if (!isOnlineHubActive || !authUser || fnaf.isSoloIsolated) {
      setRemotePlayers([]);
      return;
    }
    return subscribeMapPresence(fnaf.presenceChannelMapId, authUser.uid, (players) => {
      setRemotePlayers(players.map((p) => ({ ...p, mapId: currentMap.id })));
    });
  }, [isOnlineHubActive, authUser, currentMap.id, fnaf.isSoloIsolated, fnaf.presenceChannelMapId]);

  useEffect(() => {
    const pose = lastLocalPoseRef.current;
    if (pose && pose.mapId === currentMap.id) {
      presencePublisherRef.current?.updatePose({
        ...pose,
        mapId: fnaf.presenceChannelMapId,
      });
    }
  }, [currentMap.id, fnaf.presenceChannelMapId]);

  const [hud, setHud] = useState<QuimeHudState>({
    mapId: currentMap.id,
    mapName: currentMap.name,
    isIndoor: Boolean(currentMap.isIndoor),
    zoom: 1,
    timeOfDay,
    weather,
    jukeboxPlaying: false,
    isSeated: false,
    playerTileX: Math.floor(currentMap.playerSpawn.tx),
    playerTileY: Math.floor(currentMap.playerSpawn.ty),
    fps: 60,
    showDebugHitboxes: false,
    prompt: null,
  });

  useEffect(() => {
    // Persist only non-foreign maps locally so localStorage stays lean
    const ownHouseId = authUser?.uid ? makeHouseMapId(authUser.uid) : null;
    const filteredMaps: Record<string, QuimeMapData> = {};
    for (const [id, m] of Object.entries(save.maps)) {
      if (!id.startsWith(HOUSE_MAP_PREFIX) || id === ownHouseId) {
        filteredMaps[id] = m;
      }
    }
    saveQuimeProject(storageKey, { ...save, maps: filteredMaps });
  }, [storageKey, save, authUser?.uid]);

  const characterLinks = useMemo<Record<string, LiteraryCharacterSummary | undefined>>(() => {
    const mapped: Record<string, LiteraryCharacterSummary | undefined> = {};
    for (const [npcId, charId] of Object.entries(save.npcAssignments)) {
      if (charId) mapped[npcId] = literaryCharactersById.get(charId);
    }
    for (const rec of literaryResidents) {
      const char = literaryCharactersById.get(rec.characterId);
      if (char) mapped[rec.id] = char;
    }
    return mapped;
  }, [literaryCharactersById, literaryResidents, save.npcAssignments]);

  const mapNamesById = useMemo<Record<string, string>>(() => {
    const names: Record<string, string> = {};
    for (const [id, m] of Object.entries(allRuntimeMaps)) {
      names[id] = m.name;
    }
    return names;
  }, [allRuntimeMaps]);

  const handleToggleResidentInCurrentMap = useCallback(
    (character: LiteraryCharacterSummary) => {
      const spawnTx = Math.max(
        2,
        Math.min(currentMap.width - 3, hud.playerTileX + 1)
      );
      const spawnTy = Math.max(
        2,
        Math.min(currentMap.height - 3, hud.playerTileY)
      );

      setSave((prev) => {
        const currentList = prev.literaryResidents ?? [];
        const existing = currentList.find((r) => r.characterId === character.id);
        if (existing && existing.mapId === currentMap.id) {
          playPixelSfx('click');
          return {
            ...prev,
            literaryResidents: currentList.filter((r) => r.characterId !== character.id),
          };
        }
        playPixelSfx('pickup');
        if (existing) {
          return {
            ...prev,
            literaryResidents: currentList.map((r) =>
              r.characterId === character.id
                ? { ...r, mapId: currentMap.id, spawnTx, spawnTy }
                : r
            ),
          };
        }
        const defaults = buildDefaultResidentAppearance(character.id);
        const nextRecord: LiteraryResidentRecord = {
          id: `lit-${character.id}`,
          characterId: character.id,
          mapId: currentMap.id,
          character: defaults.character,
          face: defaults.face,
          spawnTx,
          spawnTy,
        };
        return {
          ...prev,
          literaryResidents: [...currentList, nextRecord],
        };
      });
    },
    [currentMap.height, currentMap.id, currentMap.width, hud.playerTileX, hud.playerTileY]
  );

  const handleUpdateResidentAppearance = useCallback(
    (
      characterId: string,
      appearance: { character: MzCharacterRef; face?: MzFacesetRef }
    ) => {
      setSave((prev) => {
        const currentList = prev.literaryResidents ?? [];
        const exists = currentList.some((r) => r.characterId === characterId);
        if (exists) {
          return {
            ...prev,
            literaryResidents: currentList.map((r) =>
              r.characterId === characterId
                ? { ...r, character: appearance.character, face: appearance.face }
                : r
            ),
          };
        }
        const spawnTx = Math.max(
          2,
          Math.min(currentMap.width - 3, hud.playerTileX + 1)
        );
        const spawnTy = Math.max(
          2,
          Math.min(currentMap.height - 3, hud.playerTileY)
        );
        const created: LiteraryResidentRecord = {
          id: `lit-${characterId}`,
          characterId,
          mapId: currentMap.id,
          character: appearance.character,
          face: appearance.face,
          spawnTx,
          spawnTy,
        };
        return {
          ...prev,
          literaryResidents: [...currentList, created],
        };
      });
    },
    [currentMap.height, currentMap.id, currentMap.width, hud.playerTileX, hud.playerTileY]
  );

  const handleReplyDialogue = useCallback(
    async (userMessage: string) => {
      if (!dialogue || !effectiveAiEnabled) return;
      const targetNpcId = dialogue.npcId;
      const prevHistory = dialogue.history ?? [];
      const linked = targetNpcId ? characterLinks[targetNpcId] : undefined;
      const npcSpawn = targetNpcId
        ? currentMap.npcs.find((n) => n.id === targetNpcId)
        : undefined;

      setDialogue((prev) => {
        if (!prev || prev.npcId !== targetNpcId) return prev;
        return { ...prev, isLoadingAi: true };
      });

      const reply = await generateNpcDialogueWithAi({
        name: linked?.name || dialogue.speaker,
        personality: linked?.personality || npcSpawn?.personality || 'calmo e acolhedor',
        appearance: linked?.appearance,
        voiceTone: linked?.voiceTone,
        archetype: linked?.archetype,
        occupation: linked?.occupation,
        origin: linked?.origin,
        summary: linked?.summary,
        loreExcerpt: linked?.loreExcerpt,
        roleplayTone: linked?.roleplayTone,
        relations: linked?.relations,
        timeOfDay,
        weather,
        mapName: currentMap.name,
        playerName: save.player.name,
        history: prevHistory,
        playerMessage: userMessage,
      });

      setDialogue((prev) => {
        if (!prev || prev.npcId !== targetNpcId) return prev;
        if (!reply) {
          return { ...prev, isLoadingAi: false };
        }
        const nextHistory = [
          ...prevHistory,
          { role: 'user' as const, content: userMessage },
          { role: 'assistant' as const, content: reply },
        ].slice(-8);
        return {
          ...prev,
          lines: [{ text: reply, emote: npcSpawn?.defaultEmote }],
          index: 0,
          sourceBadge: 'ia',
          isLoadingAi: false,
          canReply: true,
          history: nextHistory,
        };
      });
    },
    [
      characterLinks,
      currentMap.name,
      currentMap.npcs,
      dialogue,
      effectiveAiEnabled,
      save.player.name,
      timeOfDay,
      weather,
    ]
  );

  const handleToggleAiDialogue = useCallback(() => {
    if (!aiConfig.ready) {
      setAiNoticeOpen((v) => !v);
      playPixelSfx('click');
      return;
    }
    setAiNoticeOpen(false);
    setGemmaEnabled((v) => !v);
    playPixelSfx('click');
  }, [aiConfig.ready]);

  const mutateCurrentMap = useCallback(
    (updater: (prev: QuimeMapData) => QuimeMapData, pushUndo = true) => {
      if (!canUserEditQuimeMap(currentMap, authUser)) return;
      setDirtyMapIds((prev) => (prev[activeMapId] ? prev : { ...prev, [activeMapId]: true }));
      setSave((prev) => {
        const baseSource =
          dirtyMapIds[activeMapId]
            ? prev.maps[activeMapId] ?? allRuntimeMaps[activeMapId]
            : allRuntimeMaps[activeMapId] ?? prev.maps[activeMapId];
        if (!baseSource) return prev;
        if (pushUndo) {
          setUndoStack((stack) => [...stack.slice(-24), cloneData(baseSource)]);
        }
        const nextMap = updater(cloneData(baseSource));

        // Auto-sync user's own house interior edits to Firestore (debounced 700ms)
        const ownerUid = getHouseOwnerUidFromMap(nextMap);
        if (authUser && ownerUid && ownerUid === authUser.uid && cloudHouses[authUser.uid]) {
          const houseRecord = cloudHouses[authUser.uid];
          if (houseSaveTimerRef.current !== null) {
            window.clearTimeout(houseSaveTimerRef.current);
          }
          houseSaveTimerRef.current = window.setTimeout(() => {
            void saveOwnHouseToCloud(authUser, houseRecord, nextMap);
          }, 700);
        }

        return {
          ...prev,
          maps: {
            ...prev.maps,
            [activeMapId]: nextMap,
          },
        };
      });
    },
    [activeMapId, allRuntimeMaps, authUser, cloudHouses, currentMap, dirtyMapIds]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setSave((prev) => ({
        ...prev,
        maps: {
          ...prev.maps,
          [previous.id]: previous,
        },
      }));
      return stack.slice(0, -1);
    });
  }, []);

  /**
   * Drag-and-drop direto no Canvas:
   * - Padrão: snap-to-grid (48x48px)
   * - Segurando Shift: posicionamento livre em pixels (coordenadas exatas salvas no JSON)
   * Move automaticamente o vínculo de minigame/descrição junto ao prop sem deixar fantasmas.
   */
  const handleEditorDrag = useCallback(
    (drag: EditorDragUpdate) => {
      const pushUndo = drag.phase === 'start';
      mutateCurrentMap((map) => {
        if (drag.kind === 'prop') {
          const targetProp = map.propsYSort.find((p) => p.id === drag.id);
          if (!targetProp) return map;
          const oldCenterX = targetProp.x + targetProp.tw * 0.5;
          const oldCenterY = targetProp.y + targetProp.th * 0.5;
          const newCenterX = drag.x + targetProp.tw * 0.5;
          const newCenterY = drag.y + targetProp.th * 0.5;

          map.propsYSort = map.propsYSort.map((p) =>
            p.id === drag.id ? { ...p, x: drag.x, y: drag.y } : p
          );
          if (map.interactables) {
            map.interactables = map.interactables.map((i) => {
              const isLinked =
                i.linkedPropId === drag.id ||
                (Math.abs(i.tx - oldCenterX) < 0.75 && Math.abs(i.ty - oldCenterY) < 0.75);
              if (!isLinked) return i;
              return { ...i, linkedPropId: drag.id, tx: newCenterX, ty: newCenterY };
            });
          }
          return map;
        }

        if (drag.kind === 'light') {
          map.lights = (map.lights ?? []).map((l) =>
            l.id === drag.id ? { ...l, x: drag.x + 0.5, y: drag.y + 0.5 } : l
          );
          return map;
        }

        if (drag.kind === 'portal') {
          map.portals = (map.portals ?? []).map((p) =>
            p.id === drag.id ? { ...p, tx: drag.x, ty: drag.y } : p
          );
          return map;
        }

        if (drag.kind === 'npc') {
          map.npcs = map.npcs.map((n) =>
            n.id === drag.id ? { ...n, x: drag.x, y: drag.y } : n
          );
        }
        return map;
      }, pushUndo);
    },
    [mutateCurrentMap]
  );

  const handleEditorCellAction = useCallback(
    (tx: number, ty: number, phase: 'down' | 'move', exactX: number, exactY: number) => {
      const cellKey = `${tx}:${ty}`;
      if (phase === 'move' && lastStrokeCellRef.current === cellKey) return;
      lastStrokeCellRef.current = cellKey;

      if (editor.placingNpcId && phase === 'down') {
        const npcId = editor.placingNpcId;
        mutateCurrentMap((map) => ({
          ...map,
          npcs: map.npcs.map((n) =>
            n.id === npcId
              ? { ...n, x: (exactX + 0.5) * map.tileSize, y: (exactY + 0.85) * map.tileSize }
              : n
          ),
        }));
        setEditor((prev) => ({ ...prev, placingNpcId: null }));
        return;
      }

      if (editor.tool === 'eyedropper') {
        if (editor.layer === 'ground' || editor.layer === 'groundDetails') {
          const ref = currentMap[editor.layer][ty]?.[tx];
          if (ref) {
            setEditor((prev) => ({
              ...prev,
              tool: 'brush',
              selection: { sheet: ref.sheet, tx: ref.tx, ty: ref.ty, tw: 1, th: 1, hue: ref.hue },
            }));
          }
        } else if (editor.layer === 'propsYSort') {
          const prop = currentMap.propsYSort.find(
            (p) =>
              tx >= Math.floor(p.x) &&
              tx < Math.ceil(p.x + p.tw) &&
              ty >= Math.floor(p.y) &&
              ty < Math.ceil(p.y + p.th)
          );
          if (prop) {
            setEditor((prev) => ({
              ...prev,
              tool: 'brush',
              selectedPropId: prop.id,
              selection: {
                sheet: prop.sheet,
                tx: prop.tx,
                ty: prop.ty,
                tw: prop.tw,
                th: prop.th,
                hue: prop.hue,
              },
            }));
          }
        }
        return;
      }

      const sel = editor.selection;
      const shouldPushUndo = phase === 'down';

      mutateCurrentMap((map) => {
        const withTs = ensureMapHasTileset(map, sel.sheet);

        if (editor.layer === 'lights' && phase === 'down') {
          const lights = withTs.lights ?? [];
          if (editor.tool === 'eraser') {
            withTs.lights = lights.filter(
              (l) => Math.hypot(l.x - (tx + 0.5), l.y - (ty + 0.5)) > 1.0
            );
          } else {
            const newLight: MapLightObject = {
              id: `light-${Date.now().toString(36)}`,
              x: exactX + 0.5,
              y: exactY + 0.5,
              radius: withTs.isIndoor ? 104 : 96,
              hue: sel.hue || 0,
              intensity: 0.44,
            };
            withTs.lights = [...lights, newLight];
            setEditor((prev) => ({ ...prev, selectedLightId: newLight.id }));
          }
          return withTs;
        }

        if (editor.layer === 'ground' || editor.layer === 'groundDetails') {
          const grid = withTs[editor.layer];
          if (editor.tool === 'eraser') {
            if (grid[ty]) grid[ty][tx] = null;
            if (editor.layer === 'groundDetails') {
              return removeInteractablesInTileRect(withTs, tx, ty, 1, 1);
            }
          } else {
            for (let dy = 0; dy < sel.th; dy++) {
              for (let dx = 0; dx < sel.tw; dx++) {
                const gy = ty + dy;
                const gx = tx + dx;
                if (gy >= 0 && gy < withTs.height && gx >= 0 && gx < withTs.width) {
                  grid[gy][gx] = {
                    sheet: sel.sheet,
                    tx: sel.tx + dx,
                    ty: sel.ty + dy,
                    hue: sel.hue || undefined,
                  };
                }
              }
            }
            if (editor.layer === 'groundDetails') {
              return removeInteractablesInTileRect(withTs, tx, ty, sel.tw, sel.th);
            }
          }
          return withTs;
        }

        if (editor.layer === 'propsYSort') {
          if (editor.tool === 'eraser') {
            const removedIds = new Set<string>();
            withTs.propsYSort = withTs.propsYSort.filter((p) => {
              const hit =
                tx >= Math.floor(p.x) &&
                tx < Math.ceil(p.x + p.tw) &&
                ty >= Math.floor(p.y) &&
                ty < Math.ceil(p.y + p.th);
              if (hit) removedIds.add(p.id);
              return !hit;
            });
            if (withTs.interactables && removedIds.size > 0) {
              withTs.interactables = withTs.interactables.filter(
                (i) => !i.linkedPropId || !removedIds.has(i.linkedPropId)
              );
            }
            return removeInteractablesInTileRect(withTs, tx, ty, 1, 1);
          }
          if (phase === 'down') {
            const newId = `prop-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
            withTs.propsYSort.push({
              id: newId,
              sheet: sel.sheet,
              tx: sel.tx,
              ty: sel.ty,
              tw: sel.tw,
              th: sel.th,
              x: exactX,
              y: exactY,
              hue: sel.hue || undefined,
              shadow: true,
              collision: inferDefaultPropCollision(sel.sheet, sel.tx, sel.ty, sel.tw, sel.th),
            });
            setEditor((prev) => ({ ...prev, selectedPropId: newId }));
            return removeInteractablesInTileRect(withTs, tx, ty, sel.tw, sel.th);
          }
          return withTs;
        }

        if (editor.layer === 'overhead') {
          if (editor.tool === 'eraser') {
            withTs.overhead = withTs.overhead.filter(
              (o) => !(tx >= o.x && tx < o.x + o.tw && ty >= o.y && ty < o.y + o.th)
            );
          } else if (phase === 'down') {
            withTs.overhead.push({
              sheet: sel.sheet,
              tx: sel.tx,
              ty: sel.ty,
              tw: sel.tw,
              th: sel.th,
              x: exactX,
              y: exactY,
              hue: sel.hue || undefined,
            });
          }
          return withTs;
        }

        if (editor.layer === 'collisions') {
          if (editor.tool === 'eraser') {
            withTs.collisions = withTs.collisions.filter(
              (c) => !(tx >= c.tx && tx < c.tx + c.tw && ty >= c.ty && ty < c.ty + c.th)
            );
          } else {
            const exists = withTs.collisions.some(
              (c) => tx >= c.tx && tx < c.tx + c.tw && ty >= c.ty && ty < c.ty + c.th
            );
            if (!exists) {
              withTs.collisions.push({ tx, ty, tw: 1, th: 1 });
            }
          }
          return withTs;
        }

        if (editor.layer === 'portals' && phase === 'down') {
          const portals = withTs.portals ?? [];
          if (editor.tool === 'eraser') {
            withTs.portals = portals.filter(
              (p) => !(tx >= p.tx && tx < p.tx + p.tw && ty >= p.ty && ty < p.ty + p.th)
            );
          } else {
            const otherMap = Object.values(save.maps).find((m) => m.id !== withTs.id);
            if (otherMap) {
              portals.push({
                id: `portal-${Date.now().toString(36)}`,
                tx: exactX,
                ty: exactY,
                tw: 1,
                th: 1,
                targetMapId: otherMap.id,
                targetTx: otherMap.playerSpawn.tx,
                targetTy: otherMap.playerSpawn.ty,
                targetDirection: 'down',
                label: `Ir para ${otherMap.name}`,
              });
              withTs.portals = portals;
            }
          }
        }
        return withTs;
      }, shouldPushUndo);
    },
    [editor, currentMap, mutateCurrentMap, save.maps]
  );

  const handleSolidifyAllProps = useCallback(() => {
    mutateCurrentMap((map) => ({
      ...map,
      propsYSort: map.propsYSort.map((p) => ({
        ...p,
        collision:
          p.collision ?? inferDefaultPropCollision(p.sheet, p.tx, p.ty, p.tw, p.th),
      })),
    }));
  }, [mutateCurrentMap]);

  const handleUpdateProp = useCallback(
    (propId: string, patch: Partial<MapPropInstance>) => {
      mutateCurrentMap(
        (map) => ({
          ...map,
          propsYSort: map.propsYSort.map((p) => (p.id === propId ? { ...p, ...patch } : p)),
        }),
        false
      );
    },
    [mutateCurrentMap]
  );

  const handleDeleteProp = useCallback(
    (propId: string) => {
      mutateCurrentMap((map) => ({
        ...map,
        propsYSort: map.propsYSort.filter((p) => p.id !== propId),
        interactables: (map.interactables ?? []).filter((i) => i.linkedPropId !== propId),
      }));
      setEditor((prev) => ({
        ...prev,
        selectedPropId: prev.selectedPropId === propId ? null : prev.selectedPropId,
      }));
    },
    [mutateCurrentMap]
  );

  const handleBindPropMinigame = useCallback(
    (prop: MapPropInstance, gameId: MinigameId | null) => {
      const cx = prop.x + prop.tw * 0.5;
      const cy = prop.y + prop.th * 0.5;
      const meta = gameId ? MINIGAME_REGISTRY.find((m) => m.id === gameId) : undefined;
      mutateCurrentMap((map) => {
        map.propsYSort = map.propsYSort.map((p) =>
          p.id === prop.id
            ? {
                ...p,
                objectAction: gameId ? 'minigame' : p.objectAction === 'minigame' ? undefined : p.objectAction,
                minigameId: gameId ?? undefined,
              }
            : p
        );
        const rest = (map.interactables ?? []).filter(
          (i) =>
            i.linkedPropId !== prop.id &&
            !(Math.abs(i.tx - cx) < 0.75 && Math.abs(i.ty - cy) < 0.75)
        );
        if (!gameId) {
          return { ...map, interactables: rest };
        }
        return {
          ...map,
          interactables: [
            ...rest,
            {
              id: `mg-${prop.id}`,
              label: meta?.title ?? gameId,
              tx: cx,
              ty: cy,
              radiusPx: Math.max(68, Math.max(prop.tw, prop.th) * 35),
              objectAction: 'minigame',
              minigameId: gameId,
              linkedPropId: prop.id,
              lines: [],
            },
          ],
        };
      });
    },
    [mutateCurrentMap]
  );

  const handleBindPropAction = useCallback(
    (prop: MapPropInstance, action: ObjectActionKind) => {
      const cx = prop.x + prop.tw * 0.5;
      const cy = prop.y + prop.th * 0.5;
      mutateCurrentMap((map) => {
        map.propsYSort = map.propsYSort.map((p) =>
          p.id === prop.id
            ? {
                ...p,
                objectAction: action === 'none' ? undefined : action,
                minigameId: action === 'minigame' ? p.minigameId : undefined,
              }
            : p
        );
        const rest = (map.interactables ?? []).filter(
          (i) =>
            i.linkedPropId !== prop.id &&
            !(Math.abs(i.tx - cx) < 0.75 && Math.abs(i.ty - cy) < 0.75)
        );
        if (action === 'none') {
          return { ...map, interactables: rest };
        }
        return {
          ...map,
          interactables: [
            ...rest,
            {
              id: `act-${prop.id}`,
              label: ACTION_DEFAULT_LABELS[action],
              tx: cx,
              ty: cy,
              radiusPx: Math.max(72, Math.max(prop.tw, prop.th) * 38),
              objectAction: action,
              minigameId: action === 'minigame' ? prop.minigameId : undefined,
              linkedPropId: prop.id,
              lines: action === 'sign' && prop.description?.trim() ? [prop.description.trim()] : [],
            },
          ],
        };
      });
    },
    [mutateCurrentMap]
  );

  const handleBindPropDescription = useCallback(
    (prop: MapPropInstance, text: string) => {
      const cx = prop.x + prop.tw * 0.5;
      const cy = prop.y + prop.th * 0.5;
      mutateCurrentMap(
        (map) => {
          map.propsYSort = map.propsYSort.map((p) =>
            p.id === prop.id
              ? { ...p, description: text.trim() ? text : undefined }
              : p
          );
          const rest = (map.interactables ?? []).filter(
            (i) =>
              i.linkedPropId !== prop.id &&
              !(Math.abs(i.tx - cx) < 0.75 && Math.abs(i.ty - cy) < 0.75)
          );
          if (!text.trim()) {
            return { ...map, interactables: rest };
          }
          return {
            ...map,
            interactables: [
              ...rest,
              {
                id: `desc-${prop.id}`,
                label: 'Placa',
                tx: cx,
                ty: cy,
                radiusPx: 66,
                objectAction: 'sign',
                linkedPropId: prop.id,
                lines: [text],
              },
            ],
          };
        },
        false
      );
    },
    [mutateCurrentMap]
  );

  const handleUpdateLight = useCallback(
    (lightId: string, patch: Partial<MapLightObject>) => {
      mutateCurrentMap(
        (map) => ({
          ...map,
          lights: (map.lights ?? []).map((l) => (l.id === lightId ? { ...l, ...patch } : l)),
        }),
        false
      );
    },
    [mutateCurrentMap]
  );

  const handleDeleteLight = useCallback(
    (lightId: string) => {
      mutateCurrentMap((map) => ({
        ...map,
        lights: (map.lights ?? []).filter((l) => l.id !== lightId),
      }));
      setEditor((prev) => ({
        ...prev,
        selectedLightId: prev.selectedLightId === lightId ? null : prev.selectedLightId,
      }));
    },
    [mutateCurrentMap]
  );

  const handleCycleTime = useCallback(() => {
    setTimeOfDay((prev) => {
      const next = TIME_ORDER[(TIME_ORDER.indexOf(prev) + 1) % TIME_ORDER.length];
      setSave((s) => ({ ...s, timeOfDay: next }));
      return next;
    });
  }, []);

  const handleCycleWeather = useCallback(() => {
    // Online non-admin players follow the synchronized global weather
    if (isOnlineHubActive && !isAdmin) return;
    setWeather((prev) => {
      const next = WEATHER_ORDER[(WEATHER_ORDER.indexOf(prev) + 1) % WEATHER_ORDER.length];
      setSave((s) => ({ ...s, weather: next }));
      if (isAdmin && authUser) {
        void publishGlobalWeatherAsAdmin(authUser, next, timeOfDay);
      }
      return next;
    });
  }, [authUser, isAdmin, isOnlineHubActive, timeOfDay]);

  const handleUpdateDisplayName = useCallback(
    (rawName: string) => {
      const clean = rawName.trim().slice(0, 40) || 'Viajante';
      setDisplayNameDraft(clean);
      setSave((prev) => ({
        ...prev,
        player: { ...prev.player, name: clean },
      }));
      if (authUser && cloudHouses[authUser.uid]) {
        void updateHouseOwnerDisplayName(authUser, cloudHouses[authUser.uid], clean);
      }
      playPixelSfx('click');
    },
    [authUser, cloudHouses]
  );

  const handleSelectHouseLot = useCallback(
    async (lotIndex: number) => {
      if (!authUser || !isOnlineHubActive) return;
      const chosenName = resolveDisplayName(displayNameDraft || save.player.name, authUser.displayName, authUser.email);
      if (chosenName !== save.player.name) {
        setSave((prev) => ({ ...prev, player: { ...prev.player, name: chosenName } }));
      }
      const claimed = await claimOrMoveUserHouseToLot(authUser, cloudHouses, lotIndex, chosenName);
      if (claimed) {
        setCloudHouses((prev) => ({ ...prev, [claimed.ownerUid]: claimed }));
        setLotPickerOpen(false);
        setAdminPublishToast(`CASA NO LOTE ${String(lotIndex + 1).padStart(2, '0')}!`);
        playPixelSfx('win');
        window.setTimeout(() => setAdminPublishToast(null), 2400);
      } else {
        setAdminPublishToast('LOTE OCUPADO');
        playPixelSfx('hit');
        window.setTimeout(() => setAdminPublishToast(null), 2000);
      }
    },
    [authUser, cloudHouses, displayNameDraft, isOnlineHubActive, save.player.name]
  );

  const handlePublishPublicMapAsAdmin = useCallback(async () => {
    if (!isAdmin || !authUser || currentMap.id.startsWith(HOUSE_MAP_PREFIX)) return;
    const ok = await publishGlobalMapAsAdmin(authUser, currentMap, weather, timeOfDay);
    void publishGlobalWeatherAsAdmin(authUser, weather, timeOfDay);
    if (ok) {
      setCloudPublicMaps((prev) => ({ ...prev, [currentMap.id]: currentMap }));
      setDirtyMapIds((prev) => {
        if (!prev[currentMap.id]) return prev;
        const next = { ...prev };
        delete next[currentMap.id];
        return next;
      });
    }
    setAdminPublishToast(ok ? 'MAPA GLOBAL PUBLICADO!' : 'FALHA AO PUBLICAR');
    playPixelSfx(ok ? 'win' : 'hit');
    window.setTimeout(() => setAdminPublishToast(null), 2600);
  }, [authUser, currentMap, isAdmin, timeOfDay, weather]);

  const handleLocalPoseChange = useCallback((pose: LocalPlayerPose) => {
    lastLocalPoseRef.current = pose;
    presencePublisherRef.current?.updatePose({
      ...pose,
      mapId: presenceChannelRef.current || pose.mapId,
    });
  }, []);

  const handleSendProximityChat = broadcastSpeechBubble;

  const handleSendQuickEmote = useCallback((kind: NpcEmoteKind) => {
    speechSeqRef.current += 1;
    setLocalEmoteTrigger({ kind, seq: speechSeqRef.current });
    playPixelSfx('pickup');
    const publisher = presencePublisherRef.current;
    if (publisher) {
      const bid = publisher.sendQuickEmote(kind);
      window.setTimeout(() => publisher.clearExpiredVisuals(bid), 3200);
    }
  }, []);

  const handleRestBed = useCallback(() => {
    playPixelSfx('sleep');
    setDialogue(null);
    setFading(true);
    window.setTimeout(() => {
      let nextTime: TimeOfDay = 'manha';
      setTimeOfDay((prev) => {
        nextTime = TIME_ORDER[(TIME_ORDER.indexOf(prev) + 1) % TIME_ORDER.length];
        setSave((s) => ({ ...s, timeOfDay: nextTime }));
        return nextTime;
      });
      if (!isOnlineHubActive || isAdmin) {
        setWeather((prev) => {
          const next = rollNextWeather(prev);
          setSave((s) => ({ ...s, weather: next }));
          if (isAdmin && authUser) {
            void publishGlobalWeatherAsAdmin(authUser, next, nextTime);
          }
          return next;
        });
      }
      window.setTimeout(() => setFading(false), 260);
    }, 260);
  }, [authUser, isAdmin, isOnlineHubActive]);

  const handleToggleJukebox = useCallback(() => {
    const playing = toggleQuimeJukebox();
    setJukeboxPlaying(playing);
  }, []);

  const handleSaveWardrobeLook = useCallback(() => {
    const label = lookNameInput.trim() || `Look ${(save.savedLooks?.length ?? 0) + 1}`;
    const newLook: SavedWardrobeLook = {
      id: `look-${Date.now().toString(36)}`,
      name: label,
      character: cloneData(save.player.character),
      face: save.player.face ? cloneData(save.player.face) : undefined,
      avatarRecipe: save.player.character.recipe ? cloneData(save.player.character.recipe) : undefined,
    };
    setSave((prev) => ({
      ...prev,
      savedLooks: [...(prev.savedLooks ?? []), newLook],
    }));
    setLookNameInput('');
    playPixelSfx('pickup');
  }, [lookNameInput, save.player, save.savedLooks]);

  const handleApplyWardrobeLook = useCallback((look: SavedWardrobeLook) => {
    setSave((prev) => ({
      ...prev,
      avatarRecipe: look.avatarRecipe ? cloneData(look.avatarRecipe) : undefined,
      player: {
        ...prev.player,
        character: cloneData(look.character),
        face: look.face ? cloneData(look.face) : prev.player.face,
        avatarRecipe: look.avatarRecipe ? cloneData(look.avatarRecipe) : undefined,
      },
    }));
    playPixelSfx('click');
  }, []);

  const handleDeleteWardrobeLook = useCallback((id: string) => {
    setSave((prev) => ({
      ...prev,
      savedLooks: (prev.savedLooks ?? []).filter((l) => l.id !== id),
    }));
  }, []);

  const handleToggleZoom = useCallback(() => {
    setZoom((prev) => (prev === 1 ? 2 : 1));
  }, []);

  const handleAdvanceDialogue = useCallback(() => {
    setDialogue((prev) => {
      if (!prev) return null;
      const nextIndex = prev.index + 1;
      if (nextIndex >= prev.lines.length) return null;
      const nextEmote = prev.lines[nextIndex]?.emote;
      if (nextEmote && prev.npcId) {
        emoteSeqRef.current += 1;
        setEmoteTrigger({ npcId: prev.npcId, kind: nextEmote, seq: emoteSeqRef.current });
      }
      return { ...prev, index: nextIndex };
    });
  }, []);

  const handlePortalTransition = useCallback(
    (portal: MapPortal, applySwap: () => Promise<void>) => {
      setDialogue(null);
      setActiveMinigame(null);
      setFading(true);
      window.setTimeout(() => {
        void applySwap().finally(() => {
          setActiveMapId(portal.targetMapId);
          window.setTimeout(() => setFading(false), 120);
        });
      }, 180);
    },
    []
  );

  const handleUpdatePlayer = useCallback((next: PlayerAppearance) => {
    setSave((prev) => ({ ...prev, player: next }));
  }, []);

  const handleAddNpc = useCallback(() => {
    const newNpc: MapNpcSpawn = {
      id: `npc-${Date.now().toString(36)}`,
      name: 'Morador',
      character: { path: '/assets/quime/characters/People1.png', index: 0 },
      face: { path: '/assets/quime/faces/People1.png', index: 0, isExpressionSheet: false },
      x: (currentMap.playerSpawn.tx + 1) * currentMap.tileSize,
      y: currentMap.playerSpawn.ty * currentMap.tileSize,
      direction: 'down',
      defaultEmote: 'dots',
      dialogueByTime: {
        manha: [{ text: 'Bom dia! Que manhã tranquila.', emote: 'music', mood: 'happy' }],
        tarde: [{ text: 'Boa tarde! O sol está bem gostoso hoje.' }],
        noite: [{ text: 'Boa noite! Que céu bonito.' }],
      },
    };
    mutateCurrentMap((map) => ({ ...map, npcs: [...map.npcs, newNpc] }));
  }, [currentMap.playerSpawn.tx, currentMap.playerSpawn.ty, currentMap.tileSize, mutateCurrentMap]);

  const handleUpdateNpc = useCallback(
    (npcId: string, patch: Partial<MapNpcSpawn>) => {
      mutateCurrentMap(
        (map) => ({
          ...map,
          npcs: map.npcs.map((n) => (n.id === npcId ? { ...n, ...patch } : n)),
        }),
        false
      );
    },
    [mutateCurrentMap]
  );

  const handleDeleteNpc = useCallback(
    (npcId: string) => {
      mutateCurrentMap((map) => ({
        ...map,
        npcs: map.npcs.filter((n) => n.id !== npcId),
      }));
    },
    [mutateCurrentMap]
  );

  const handleAssignLiterary = useCallback((npcId: string, charId: string) => {
    setSave((prev) => ({
      ...prev,
      npcAssignments: {
        ...prev.npcAssignments,
        [npcId]: charId,
      },
    }));
  }, []);

  const handleCreateMap = useCallback(
    (name: string, w: number, h: number, isIndoor: boolean) => {
      if (!isAdmin) return;
      const blank = createBlankMap(name, w, h, isIndoor);
      setSave((prev) => ({
        ...prev,
        maps: { ...prev.maps, [blank.id]: blank },
      }));
      setActiveMapId(blank.id);
      setUndoStack([]);
    },
    [isAdmin]
  );

  const handleDeleteMap = useCallback(
    (mapId: string) => {
      if (!isAdmin) return;
      setSave((prev) => {
        const keys = Object.keys(prev.maps);
        if (keys.length <= 1) return prev;
        const nextMaps = { ...prev.maps };
        delete nextMaps[mapId];
        const cleaned = removeOrphanedPortals(nextMaps);
        if (activeMapId === mapId) {
          const fallback = Object.keys(cleaned)[0];
          if (fallback) setActiveMapId(fallback);
        }
        return { ...prev, maps: cleaned };
      });
      setUndoStack([]);
    },
    [activeMapId, isAdmin]
  );

  const handleUpdatePortal = useCallback(
    (portalId: string, patch: Partial<MapPortal>) => {
      mutateCurrentMap(
        (map) => ({
          ...map,
          portals: (map.portals ?? []).map((p) => (p.id === portalId ? { ...p, ...patch } : p)),
        }),
        false
      );
    },
    [mutateCurrentMap]
  );

  const handleDeletePortal = useCallback(
    (portalId: string) => {
      mutateCurrentMap((map) => ({
        ...map,
        portals: (map.portals ?? []).filter((p) => p.id !== portalId),
      }));
    },
    [mutateCurrentMap]
  );

  const handleCreateReturnPortal = useCallback(
    (portal: MapPortal) => {
      const reverseDir: Record<Direction, Direction> = {
        up: 'down',
        down: 'up',
        left: 'right',
        right: 'left',
      };
      setSave((prev) => {
        const target = prev.maps[portal.targetMapId];
        if (!target) return prev;
        const returnId = `ret-${portal.id}`;
        const existingPortals = target.portals ?? [];
        const returnPortal: MapPortal = {
          id: returnId,
          tx: Math.max(0, Math.min(target.width - 1, Math.floor(portal.targetTx))),
          ty: Math.max(0, Math.min(target.height - 1, Math.floor(portal.targetTy))),
          tw: 1,
          th: 1,
          targetMapId: currentMap.id,
          targetTx: Math.floor(portal.tx),
          targetTy: Math.floor(portal.ty),
          targetDirection: reverseDir[portal.targetDirection],
          label: `Voltar para ${currentMap.name}`,
        };
        const hasExisting = existingPortals.some((p) => p.id === returnId);
        const nextPortals = hasExisting
          ? existingPortals.map((p) => (p.id === returnId ? returnPortal : p))
          : [...existingPortals, returnPortal];
        return {
          ...prev,
          maps: {
            ...prev.maps,
            [target.id]: { ...target, portals: nextPortals },
          },
        };
      });
    },
    [currentMap.id, currentMap.name]
  );

  const handleUpdateInteractable = useCallback(
    (id: string, patch: Partial<MapInteractable>) => {
      mutateCurrentMap(
        (map) => ({
          ...map,
          interactables: (map.interactables ?? []).map((o) =>
            o.id === id ? { ...o, ...patch } : o
          ),
        }),
        false
      );
    },
    [mutateCurrentMap]
  );

  const handleDeleteInteractable = useCallback(
    (id: string) => {
      mutateCurrentMap((map) => ({
        ...map,
        interactables: (map.interactables ?? []).filter((o) => o.id !== id),
      }));
    },
    [mutateCurrentMap]
  );

  const handleResizeMap = useCallback(
    (w: number, h: number) => {
      mutateCurrentMap((map) => sanitizeMapInteractables(resizeMapGrid(map, w, h)));
    },
    [mutateCurrentMap]
  );

  const handleImportMap = useCallback(
    async (file: File) => {
      const imported = await readJsonFile<QuimeMapData | QuimeProjectSave>(file);
      if (!imported || typeof imported !== 'object') return;
      if ('maps' in imported && imported.maps) {
        const cleanedMaps: Record<string, QuimeMapData> = {};
        for (const [id, m] of Object.entries(imported.maps)) {
          cleanedMaps[id] = normalizeMapLights(sanitizeMapInteractables(m));
        }
        setSave({
          version: 3,
          player: imported.player ?? save.player,
          maps: removeOrphanedPortals(cleanedMaps),
          npcAssignments: imported.npcAssignments ?? {},
        });
        const firstId = Object.keys(cleanedMaps)[0];
        if (firstId) setActiveMapId(firstId);
        setUndoStack([]);
        return;
      }
      if ('ground' in imported && 'id' in imported) {
        const cleaned = normalizeMapLights(sanitizeMapInteractables(imported));
        setSave((prev) => ({
          ...prev,
          maps: removeOrphanedPortals({ ...prev.maps, [cleaned.id]: cleaned }),
        }));
        setActiveMapId(cleaned.id);
        setUndoStack([]);
      }
    },
    [save.player]
  );

  const handleResetDefaults = useCallback(() => {
    if (currentMap.id === FNAF_PIZZERIA_MAP.id || currentMap.id === PIZZERIA_FOREST_MAP.id) {
      const freshOfficial = createDefaultSave().maps[currentMap.id];
      if (freshOfficial) {
        setSave((prev) => ({
          ...prev,
          maps: { ...prev.maps, [currentMap.id]: freshOfficial },
        }));
        setUndoStack([]);
      }
      return;
    }
    const houseOwner = getHouseOwnerUidFromMap(currentMap);
    if (!isAdmin) {
      if (!authUser || !houseOwner || houseOwner !== authUser.uid) return;
      const houseRec = cloudHouses[authUser.uid];
      const freshHouse = createInitialUserHouseMap(
        authUser.uid,
        houseRec?.ownerName || authUser.displayName || 'Morador',
        houseRec?.lotIndex ?? 0
      );
      setSave((prev) => ({
        ...prev,
        maps: { ...prev.maps, [freshHouse.id]: freshHouse },
      }));
      if (houseRec) {
        void saveOwnHouseToCloud(authUser, houseRec, freshHouse);
      }
      setUndoStack([]);
      return;
    }
    const fresh = createDefaultSave();
    setSave(fresh);
    setActiveMapId(VILA_QUIME_MAP.id);
    setUndoStack([]);
  }, [authUser, cloudHouses, currentMap, isAdmin]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (editor.active && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }

      if (!dialogue) {
        if (e.code === 'Escape' && (residentsOpen || aiNoticeOpen)) {
          e.preventDefault();
          setResidentsOpen(false);
          setAiNoticeOpen(false);
          return;
        }
        if (
          !editor.active &&
          !activeMinigame &&
          !wardrobeOpen &&
          !residentsOpen &&
          !chatOpen &&
          e.code === 'Enter'
        ) {
          e.preventDefault();
          setChatOpen(true);
        }
        return;
      }
      if (e.code === 'Escape') {
        e.preventDefault();
        setDialogue(null);
      } else if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') {
        e.preventDefault();
        const shouldAdvance = dialogueBoxRef.current?.completeOrShouldAdvance() ?? true;
        if (shouldAdvance) handleAdvanceDialogue();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    activeMinigame,
    aiNoticeOpen,
    chatOpen,
    dialogue,
    editor.active,
    handleAdvanceDialogue,
    handleUndo,
    residentsOpen,
    wardrobeOpen,
  ]);

  const padBtnCls =
    'w-9 h-9 inline-flex items-center justify-center quime-pixel-btn text-amber-50 touch-none';

  return (
    <section
      onContextMenu={(e) => e.preventDefault()}
      className="quime-pixel-root relative w-full h-full overflow-hidden flex bg-[#182419]"
      aria-label="Módulo Quimê"
      data-testid="quime-module"
    >
      <div className="relative flex-1 min-w-0 h-full overflow-hidden">
        <QuimeCanvas
          currentMap={currentMap}
          allMaps={allRuntimeMaps}
          player={save.player}
          remotePlayers={remotePlayers}
          zoom={zoom}
          timeOfDay={timeOfDay}
          weather={weather}
          showDebugHitboxes={showDebugHitboxes}
          dialogueOpen={Boolean(
            dialogue ||
              activeMinigame ||
              wardrobeOpen ||
              residentsOpen ||
              chatOpen ||
              lotPickerOpen ||
              fnaf.punchClockOpen ||
              fnaf.upgradesModalOpen ||
              fnaf.gear.terminalOpen
          )}
          gemmaEnabled={effectiveAiEnabled}
          characterLinks={characterLinks}
          editor={editor}
          emoteTrigger={emoteTrigger}
          localSpeechTrigger={localSpeechTrigger}
          localEmoteTrigger={localEmoteTrigger}
          recenterSignal={recenterSignal}
          interactSignal={interactSignal}
          virtualDir={virtualDir}
          fnafBridge={fnaf.engineBridge}
          onHudUpdate={setHud}
          onLocalPoseChange={handleLocalPoseChange}
          onOpenDialogue={setDialogue}
          onOpenMinigame={(id, label, stationId) => {
            setDialogue(null);
            setWardrobeOpen(false);
            setChatOpen(false);
            setActiveMinigame({
              gameId: id,
              stationId: stationId || id,
              label,
            });
          }}
          onOpenWardrobe={() => {
            setDialogue(null);
            setActiveMinigame(null);
            setChatOpen(false);
            setWardrobeOpen(true);
            playPixelSfx('click');
          }}
          onRestBed={handleRestBed}
          onToggleJukebox={handleToggleJukebox}
          onClaimLot={(lotIdx) => void handleSelectHouseLot(lotIdx)}
          onFnafInteract={fnaf.handleFnafMapInteract}
          onPortalTransition={handlePortalTransition}
          onEditorCellAction={handleEditorCellAction}
          onEditorSelect={({ propId, lightId }) =>
            setEditor((prev) => ({
              ...prev,
              selectedPropId: propId,
              selectedLightId: lightId,
            }))
          }
          onEditorDrag={handleEditorDrag}
          onEditorRotateProp={(propId, rotation) =>
            handleUpdateProp(propId, { rotation: rotation || undefined })
          }
        />

        {/* Smooth fade overlay for Exterior <-> Interior transitions */}
        <div
          className={`pointer-events-none absolute inset-0 z-40 bg-black transition-opacity duration-200 ${
            fading ? 'opacity-100' : 'opacity-0'
          }`}
          aria-hidden="true"
        />

        {/* Pixel/Arcade top-left map tag + online status + coords */}
        <div className="pointer-events-none absolute top-3 left-3 z-20 flex items-center gap-2 px-2.5 h-8 quime-pixel-panel text-[10px] text-amber-100">
          <span className="font-bold uppercase tracking-wider">{hud.mapName}</span>
          <span
            className={`px-1.5 py-px text-[8px] font-bold uppercase inline-flex items-center gap-1 ${
              isOnlineHubActive
                ? 'quime-pixel-slot-active text-emerald-300'
                : 'quime-pixel-slot text-amber-200/70'
            }`}
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            <Users className="w-2.5 h-2.5" strokeWidth={2.2} />
            {isOnlineHubActive ? `${remotePlayers.length + 1}` : 'SOLO'}
          </span>
          {isAdmin && (
            <span className="px-1 py-px bg-amber-400 text-[#090705] text-[8px] font-bold">
              ADM
            </span>
          )}
          {editor.active && (
            <span className="px-1.5 py-px quime-pixel-slot-active text-[9px] font-bold text-emerald-300">
              EDIT
            </span>
          )}
          <span
            className="text-[10px] text-amber-200/75"
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {hud.playerTileX},{hud.playerTileY}
          </span>
        </div>

        {adminPublishToast && (
          <div className="pointer-events-none absolute top-13 left-3 z-30 px-2.5 py-1 quime-pixel-panel text-[9px] font-bold text-emerald-300 uppercase">
            {adminPublishToast}
          </div>
        )}

        {/* Pure Pixel/Arcade Icon-Only HUD Toolbar (strict edit permission lock!) */}
        <div
          className="absolute top-3 right-3 z-20 flex items-center gap-1 p-1 quime-pixel-panel"
          role="toolbar"
          aria-label="Controles de Quimê"
        >
          {canEditCurrentMap && (
            <PixelIconButton
              label={
                editor.active
                  ? 'Modo Jogar'
                  : currentMap.id.startsWith(HOUSE_MAP_PREFIX)
                    ? 'Decorar Sua Casa'
                    : currentMap.id === FNAF_PIZZERIA_MAP.id
                      ? 'Editar Pizzaria (Tileset Fazbear)'
                      : 'Modo Editar'
              }
              active={editor.active}
              onClick={() => {
                if (!canEditCurrentMap) return;
                if (fnaf.activeShift) {
                  fnaf.abortOrFinishShift();
                }
                setDialogue(null);
                setActiveMinigame(null);
                setChatOpen(false);
                setEditor((prev) => ({
                  ...prev,
                  active: !prev.active,
                  selection:
                    !prev.active && currentMap.id === FNAF_PIZZERIA_MAP.id
                      ? { sheet: 'Fazbear_B', tx: 6, ty: 2, tw: 2, th: 2 }
                      : prev.selection,
                  placingNpcId: null,
                  selectedPropId: null,
                  selectedLightId: null,
                }));
              }}
              data-testid="quime-editor-toggle"
            >
              {editor.active ? (
                <Play className="w-[14px] h-[14px]" strokeWidth={2} />
              ) : (
                <PencilRuler className="w-[14px] h-[14px]" strokeWidth={2} />
              )}
            </PixelIconButton>
          )}

          {isAdmin && editor.active && !currentMap.id.startsWith(HOUSE_MAP_PREFIX) && (
            <PixelIconButton
              label="Publicar mapa e clima global no Firebase"
              active
              onClick={() => void handlePublishPublicMapAsAdmin()}
              data-testid="quime-admin-publish-btn"
            >
              <CloudUpload className="w-[14px] h-[14px]" strokeWidth={2} />
            </PixelIconButton>
          )}

          {isOnlineHubActive && authUser && cloudHouses[authUser.uid] && activeMapId === AREA_RESIDENCIAL_MAP.id && (
            <PixelIconButton
              label={`Entrar na sua casa (Lote ${String(cloudHouses[authUser.uid].lotIndex + 1).padStart(2, '0')})`}
              onClick={() => setActiveMapId(makeHouseMapId(authUser.uid))}
              data-testid="quime-enter-own-house-btn"
            >
              <Home className="w-[14px] h-[14px]" strokeWidth={2} />
            </PixelIconButton>
          )}

          <PixelIconButton
            label={`Horário: ${TIME_META[timeOfDay].label}`}
            onClick={handleCycleTime}
            data-testid="quime-time-toggle"
          >
            <TimeIcon timeOfDay={timeOfDay} />
          </PixelIconButton>

          <PixelIconButton
            label={
              currentMap.isIndoor
                ? `Clima externo: ${WEATHER_META[weather].label} (interno)`
                : isOnlineHubActive && !isAdmin
                  ? `Clima global: ${WEATHER_META[weather].label}`
                  : `Clima: ${WEATHER_META[weather].label}`
            }
            active={!currentMap.isIndoor && weather !== 'clear'}
            disabled={isOnlineHubActive && !isAdmin}
            onClick={handleCycleWeather}
            data-testid="quime-weather-toggle"
          >
            <WeatherIcon weather={weather} />
          </PixelIconButton>

          {jukeboxPlaying && (
            <PixelIconButton
              label="Pausar música da Jukebox"
              active
              onClick={handleToggleJukebox}
              data-testid="quime-jukebox-toggle"
            >
              <Music className="w-[14px] h-[14px]" strokeWidth={2} />
            </PixelIconButton>
          )}

          <PixelIconButton
            label={zoom === 1 ? 'Zoom 2x' : 'Zoom 1x'}
            onClick={handleToggleZoom}
            data-testid="quime-zoom-toggle"
          >
            {zoom === 1 ? (
              <ZoomIn className="w-[15px] h-[15px]" strokeWidth={2} />
            ) : (
              <ZoomOut className="w-[15px] h-[15px]" strokeWidth={2} />
            )}
          </PixelIconButton>

          <PixelIconButton
            label={
              activeLiteraryResidentsInCurrentMap > 0
                ? `Moradores das Fichas Literárias (${activeLiteraryResidentsInCurrentMap} nesta vila)`
                : 'Moradores das Fichas Literárias'
            }
            active={residentsOpen || activeLiteraryResidentsInCurrentMap > 0}
            onClick={() => {
              setDialogue(null);
              setActiveMinigame(null);
              setWardrobeOpen(false);
              setChatOpen(false);
              setResidentsOpen((v) => !v);
              playPixelSfx('click');
            }}
            data-testid="quime-residents-toggle"
          >
            <BookUser className="w-[14px] h-[14px]" strokeWidth={2} />
          </PixelIconButton>

          <PixelIconButton
            label={
              effectiveAiEnabled
                ? 'Diálogos com IA ativos'
                : aiConfig.ready
                  ? 'Ativar diálogos com IA'
                  : 'Diálogos com IA (configurar em Configurações → IA)'
            }
            active={effectiveAiEnabled}
            amber={!aiConfig.ready && aiNoticeOpen}
            onClick={handleToggleAiDialogue}
            data-testid="quime-gemma-toggle"
          >
            <Sparkles className="w-[14px] h-[14px]" strokeWidth={2} />
          </PixelIconButton>

          <PixelIconButton
            label="Centralizar câmera"
            onClick={() => setRecenterSignal((n) => n + 1)}
          >
            <Crosshair className="w-[14px] h-[14px]" strokeWidth={2} />
          </PixelIconButton>

          <PixelIconButton
            label={showDebugHitboxes ? 'Ocultar colisões' : 'Ver colisões'}
            active={showDebugHitboxes}
            onClick={() => setShowDebugHitboxes((v) => !v)}
          >
            {showDebugHitboxes ? (
              <EyeOff className="w-[14px] h-[14px]" strokeWidth={2} />
            ) : (
              <Eye className="w-[14px] h-[14px]" strokeWidth={2} />
            )}
          </PixelIconButton>
        </div>

        {/* Pixel/Arcade Context Interaction Prompt */}
        {!editor.active &&
          !dialogue &&
          !activeMinigame &&
          !chatOpen &&
          !fnaf.gear.cctvOpen &&
          !fnaf.gear.terminalOpen &&
          !fnaf.punchClockOpen &&
          !fnaf.upgradesModalOpen &&
          hud.prompt && (
            <button
              type="button"
              onClick={() => setInteractSignal((n) => n + 1)}
              aria-label={hud.prompt.label}
              data-testid="quime-interact-btn"
              className={`absolute ${
                fnaf.activeShift && fnaf.activeShift.status === 'running'
                  ? 'bottom-16'
                  : 'bottom-14 md:bottom-4'
              } left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-2 px-3 h-8 quime-pixel-btn quime-pixel-btn-active text-[11px] font-bold uppercase cursor-pointer`}
            >
              <span className="px-1.5 py-0.5 bg-emerald-400 text-[#090705] text-[9px] font-bold">
                E
              </span>
              <span>{hud.prompt.label}</span>
            </button>
          )}

        {/* Proximity Speech-Bubble Chat Prompt (Enter / Esc + Quick Emotes) */}
        {!editor.active && !dialogue && !activeMinigame && !wardrobeOpen && (
          <ProximityChatBar
            open={chatOpen}
            onOpen={() => setChatOpen(true)}
            onClose={() => setChatOpen(false)}
            onSendMessage={handleSendProximityChat}
            onSendEmote={handleSendQuickEmote}
          />
        )}

        {/* FNaF Night Shift Simulator HUD, Live CCTV Controls, Upgrades & Co-op Lobby */}
        {!editor.active && (
          <FnafShiftHud
            isOnForestMap={fnaf.isOnForestMap}
            isOnPizzeriaMap={fnaf.isOnPizzeriaMap}
            isOnlineReady={isOnlineHubActive}
            currentUid={authUser?.uid ?? null}
            progress={fnaf.progress}
            shift={fnaf.activeShift}
            gear={fnaf.gear}
            punchClockOpen={fnaf.punchClockOpen}
            upgradesModalOpen={fnaf.upgradesModalOpen}
            punchTab={fnaf.punchTab}
            selectedNight={fnaf.selectedNight}
            customAiLevels={fnaf.customAiLevels}
            openLobbies={fnaf.openLobbies}
            activeLobby={fnaf.activeLobby}
            lastVictoryTokens={fnaf.lastVictoryTokens}
            onChangePunchTab={fnaf.setPunchTab}
            onSelectNight={fnaf.setSelectedNight}
            onChangeCustomAi={fnaf.setCustomAiLevel}
            onApplyPreset={fnaf.applyPreset}
            onClosePunchClock={fnaf.closePunchClock}
            onCloseUpgradesModal={fnaf.closeUpgradesModal}
            onBuyUpgrade={fnaf.buyUpgrade}
            onToggleMute={fnaf.toggleMute}
            onToggleGentleMode={fnaf.toggleGentleMode}
            onStartSoloShift={fnaf.startSoloShift}
            onCreateCoopLobby={fnaf.createCoopLobby}
            onJoinCoopLobby={fnaf.joinCoopLobby}
            onLeaveCoopLobby={fnaf.leaveCoopLobby}
            onHostLaunchCoopShift={fnaf.hostLaunchCoopShift}
            onAbortOrFinishShift={fnaf.abortOrFinishShift}
            onReplayShift={fnaf.replayShift}
            onShiftAction={fnaf.shiftAction}
            onToggleLocalCctv={fnaf.toggleLocalCctv}
            onToggleLocalTerminal={fnaf.toggleLocalTerminal}
            onToggleLocalMask={fnaf.toggleLocalMask}
            onSelectLocalCamera={fnaf.selectLocalCamera}
          />
        )}

        {aiNoticeOpen && !aiConfig.ready && (
          <div
            className="absolute top-14 right-3 z-30 w-[min(360px,calc(100%-24px))] quime-pixel-panel p-1.5 flex items-center gap-1.5"
            role="status"
            data-testid="quime-ai-notice"
          >
            <div className="flex-1 min-w-0">
              <AiOptionalBanner
                compact
                message="IA desligada ou sem provedor. Ative para diálogos vivos:"
              />
            </div>
            <PixelIconButton
              label="Fechar aviso de IA"
              size="sm"
              tooltipSide="left"
              onClick={() => setAiNoticeOpen(false)}
            >
              <X className="w-[13px] h-[13px]" strokeWidth={2} />
            </PixelIconButton>
          </div>
        )}

        {/* Active Pixel/Arcade Dialogue Box */}
        {!editor.active && !activeMinigame && dialogue && (
          <DialogueBox
            ref={dialogueBoxRef}
            dialogue={dialogue}
            onAdvance={handleAdvanceDialogue}
            onReply={effectiveAiEnabled ? (msg) => void handleReplyDialogue(msg) : undefined}
          />
        )}

        {/* Literary Character Sheets Residents Modal */}
        {!editor.active && residentsOpen && (
          <ResidentsModal
            currentMapId={currentMap.id}
            currentMapName={currentMap.name}
            mapNamesById={mapNamesById}
            literaryCharacters={literaryCharacters}
            residents={literaryResidents}
            aiReady={aiConfig.ready}
            aiDialogueEnabled={effectiveAiEnabled}
            onToggleResidentInCurrentMap={handleToggleResidentInCurrentMap}
            onUpdateResidentAppearance={handleUpdateResidentAppearance}
            onClose={() => setResidentsOpen(false)}
          />
        )}

        {/* Exclusive Lot Picker Modal ("VENDE-SE") shown on every authenticated entry */}
        {!editor.active && lotPickerOpen && isOnlineHubActive && authUser && (
          <div
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 p-3"
            role="dialog"
            aria-modal="true"
            aria-label="Escolher lote residencial"
            data-testid="quime-lot-picker-modal"
          >
            <div className="w-full max-w-[390px] quime-pixel-panel flex flex-col overflow-hidden text-amber-50">
              <div className="h-10 px-3 border-b-2 border-[#090705] bg-[#120d0a] flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase flex items-center gap-1.5 text-emerald-300">
                  <Home className="w-4 h-4" strokeWidth={2} />
                  Lotes Disponíveis (VENDE-SE)
                </span>
                <PixelIconButton
                  label="Fechar escolha de lote"
                  size="sm"
                  tooltipSide="left"
                  onClick={() => setLotPickerOpen(false)}
                >
                  <X className="w-[14px] h-[14px]" strokeWidth={2} />
                </PixelIconButton>
              </div>
              <div className="p-3 flex flex-col gap-2.5 text-[10px]">
                <label className="flex flex-col gap-1">
                  <span className="font-bold uppercase text-amber-200/80">
                    Seu nome de exibição
                  </span>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      maxLength={40}
                      value={displayNameDraft}
                      onChange={(e) => setDisplayNameDraft(e.target.value)}
                      placeholder="DIGITE SEU APELIDO..."
                      className="flex-1 min-w-0 h-7 px-2 quime-pixel-input"
                    />
                    <button
                      type="button"
                      onClick={() => handleUpdateDisplayName(displayNameDraft)}
                      className="px-2.5 h-7 quime-pixel-btn font-bold uppercase cursor-pointer"
                    >
                      OK
                    </button>
                  </div>
                </label>

                <span className="text-[9px] text-amber-200/75">
                  Escolha uma plaquinha <strong>VENDE-SE</strong> para posicionar sua casa (seu interior salvo na nuvem é preservado):
                </span>

                <div className="grid grid-cols-2 gap-1.5">
                  {(() => {
                    const taken = new Map<number, QuimeHouseRecord>();
                    let maxIdx = 3;
                    for (const h of Object.values(cloudHouses)) {
                      taken.set(h.lotIndex, h);
                      if (h.lotIndex > maxIdx) maxIdx = h.lotIndex;
                    }
                    const total = (Math.max(2, Math.floor(maxIdx / 2) + 1)) * 2;
                    return Array.from({ length: total }, (_, idx) => {
                      const occ = taken.get(idx);
                      const isMine = occ?.ownerUid === authUser.uid;
                      const lotLabel = `Lote ${String(idx + 1).padStart(2, '0')}`;
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={Boolean(occ && !isMine)}
                          onClick={() => void handleSelectHouseLot(idx)}
                          className={`p-2 text-left flex flex-col gap-0.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            isMine
                              ? 'quime-pixel-btn quime-pixel-btn-active'
                              : 'quime-pixel-btn'
                          }`}
                        >
                          <span className="font-bold uppercase">{lotLabel}</span>
                          <span className="text-[9px] opacity-85 truncate">
                            {isMine
                              ? 'Sua casa atual'
                              : occ
                                ? `De ${occ.ownerName}`
                                : 'VENDE-SE'}
                          </span>
                        </button>
                      );
                    });
                  })()}
                </div>

                <button
                  type="button"
                  onClick={() => setLotPickerOpen(false)}
                  className="h-7 quime-pixel-btn font-bold uppercase cursor-pointer"
                >
                  Continuar explorando
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Exclusive Wardrobe Character Creator Modal (opened ONLY by interacting with a wardrobe object) */}
        {!editor.active && wardrobeOpen && (
          <div
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 p-3"
            role="dialog"
            aria-modal="true"
            aria-label="Guarda-Roupas"
            data-testid="quime-wardrobe-modal"
          >
            <div className="w-full max-w-[380px] max-h-[88vh] quime-pixel-panel flex flex-col overflow-hidden text-amber-50">
              <div className="h-10 px-3 border-b-2 border-[#090705] bg-[#120d0a] flex items-center justify-between shrink-0">
                <span className="text-[11px] font-bold uppercase flex items-center gap-1.5 text-emerald-300">
                  <Shirt className="w-4 h-4" strokeWidth={2} />
                  Guarda-Roupas
                </span>
                <PixelIconButton
                  label="Fechar guarda-roupas"
                  size="sm"
                  tooltipSide="left"
                  onClick={() => setWardrobeOpen(false)}
                >
                  <X className="w-[14px] h-[14px]" strokeWidth={2} />
                </PixelIconButton>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-3 flex flex-col gap-3">
                {/* Editable Display Name (decoupled from account name) */}
                <div className="p-2 quime-pixel-panel-dark flex flex-col gap-1.5">
                  <span className="text-[9px] font-bold uppercase text-amber-200/80">
                    NOME DE EXIBIÇÃO
                  </span>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      maxLength={40}
                      value={displayNameDraft}
                      onChange={(e) => setDisplayNameDraft(e.target.value)}
                      placeholder="SEU NOME NO QUIMÊ..."
                      aria-label="Nome de exibição no Quimê"
                      className="flex-1 min-w-0 h-7 px-2 quime-pixel-input"
                    />
                    <button
                      type="button"
                      onClick={() => handleUpdateDisplayName(displayNameDraft)}
                      className="px-2.5 h-7 quime-pixel-btn quime-pixel-btn-active text-[10px] font-bold uppercase cursor-pointer"
                    >
                      APLICAR
                    </button>
                  </div>
                </div>

                <CharacterAppearanceStudio
                  character={save.player.character}
                  face={save.player.face}
                  onChange={({ character, face }) =>
                    handleUpdatePlayer({
                      ...save.player,
                      character,
                      face,
                      avatarRecipe: character.recipe,
                    })
                  }
                />

                {/* Saved Looks / Cabides */}
                <div className="p-2 quime-pixel-panel-dark flex flex-col gap-2">
                  <span className="text-[9px] font-bold uppercase text-amber-200/80">
                    CABIDES SALVOS ({(save.savedLooks ?? []).length})
                  </span>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={lookNameInput}
                      onChange={(e) => setLookNameInput(e.target.value)}
                      placeholder="NOME DO LOOK..."
                      aria-label="Nome do look favorito"
                      className="flex-1 min-w-0 h-7 px-2 quime-pixel-input"
                    />
                    <button
                      type="button"
                      onClick={handleSaveWardrobeLook}
                      className="px-2.5 h-7 quime-pixel-btn quime-pixel-btn-active text-[10px] font-bold uppercase cursor-pointer"
                    >
                      SALVAR
                    </button>
                  </div>
                  {(save.savedLooks ?? []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {(save.savedLooks ?? []).map((look) => (
                        <div key={look.id} className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => handleApplyWardrobeLook(look)}
                            className="px-2 h-6 quime-pixel-btn text-[10px] font-bold cursor-pointer"
                          >
                            {look.name}
                          </button>
                          <PixelIconButton
                            label={`Excluir look ${look.name}`}
                            danger
                            size="sm"
                            onClick={() => handleDeleteWardrobeLook(look.id)}
                          >
                            <Trash2 className="w-[11px] h-[11px]" strokeWidth={2} />
                          </PixelIconButton>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Unified Pixel/Arcade Minigame Cabinet Modal */}
        {!editor.active && activeMinigame && (
          <MinigameHostModal
            activeGameId={activeMinigame.gameId}
            mapId={currentMap.id}
            stationId={activeMinigame.stationId}
            stationLabel={activeMinigame.label}
            authUser={authUser}
            playerDisplayName={resolveDisplayName(
              save.player.name,
              authUser?.displayName,
              authUser?.email,
            )}
            onClose={() => setActiveMinigame(null)}
          />
        )}

        {/* Pixel/Arcade Mobile D-Pad */}
        {!editor.active && !dialogue && !activeMinigame && (
          <>
            <div
              className="md:hidden absolute bottom-3 left-3 z-20 grid grid-cols-3 gap-1"
              aria-label="Controles direcionais"
            >
              <div />
              <button
                type="button"
                aria-label="Mover para cima"
                className={padBtnCls}
                onPointerDown={() => setVirtualDir({ dx: 0, dy: -1 })}
                onPointerUp={() => setVirtualDir({ dx: 0, dy: 0 })}
                onPointerCancel={() => setVirtualDir({ dx: 0, dy: 0 })}
                onPointerLeave={() => setVirtualDir({ dx: 0, dy: 0 })}
              >
                <ChevronUp className="w-[18px] h-[18px]" strokeWidth={2} />
              </button>
              <div />
              <button
                type="button"
                aria-label="Mover para a esquerda"
                className={padBtnCls}
                onPointerDown={() => setVirtualDir({ dx: -1, dy: 0 })}
                onPointerUp={() => setVirtualDir({ dx: 0, dy: 0 })}
                onPointerCancel={() => setVirtualDir({ dx: 0, dy: 0 })}
                onPointerLeave={() => setVirtualDir({ dx: 0, dy: 0 })}
              >
                <ChevronLeft className="w-[18px] h-[18px]" strokeWidth={2} />
              </button>
              <button
                type="button"
                aria-label="Mover para baixo"
                className={padBtnCls}
                onPointerDown={() => setVirtualDir({ dx: 0, dy: 1 })}
                onPointerUp={() => setVirtualDir({ dx: 0, dy: 0 })}
                onPointerCancel={() => setVirtualDir({ dx: 0, dy: 0 })}
                onPointerLeave={() => setVirtualDir({ dx: 0, dy: 0 })}
              >
                <ChevronDown className="w-[18px] h-[18px]" strokeWidth={2} />
              </button>
              <button
                type="button"
                aria-label="Mover para a direita"
                className={padBtnCls}
                onPointerDown={() => setVirtualDir({ dx: 1, dy: 0 })}
                onPointerUp={() => setVirtualDir({ dx: 0, dy: 0 })}
                onPointerCancel={() => setVirtualDir({ dx: 0, dy: 0 })}
                onPointerLeave={() => setVirtualDir({ dx: 0, dy: 0 })}
              >
                <ChevronRight className="w-[18px] h-[18px]" strokeWidth={2} />
              </button>
            </div>

            <button
              type="button"
              aria-label="Falar por proximidade"
              onClick={() => setChatOpen(true)}
              className="md:hidden absolute bottom-20 right-4 z-20 w-10 h-10 inline-flex items-center justify-center quime-pixel-btn"
            >
              <MessageSquare className="w-[16px] h-[16px]" strokeWidth={2} />
            </button>

            {hud.prompt && (
              <button
                type="button"
                aria-label={hud.prompt.label}
                onClick={() => setInteractSignal((n) => n + 1)}
                className="md:hidden absolute bottom-6 right-4 z-20 w-11 h-11 inline-flex items-center justify-center quime-pixel-btn quime-pixel-btn-active"
              >
                <MessageCircle className="w-[18px] h-[18px]" strokeWidth={2} />
              </button>
            )}
          </>
        )}

        {/* Compact Pixel Status Strip */}
        <div
          className="pointer-events-none hidden md:flex absolute bottom-3 left-3 z-20 px-2 h-6 quime-pixel-panel-dark items-center text-[9px] font-bold text-amber-200/80 uppercase"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {editor.active
            ? 'ARRASTAR: GRID · SHIFT: PIXEL LIVRE · R: GIRAR · CTRL+Z'
            : `WASD / CLIQUE: ANDAR · E: AÇÃO · ENTER: FALAR · ${zoom}X · ${hud.fps} FPS`}
        </div>
      </div>

      {/* Collapsible Visual Pixel/Arcade Editor (strictly gated by canEditCurrentMap) */}
      {editor.active && canEditCurrentMap && (
        <MapEditorPanel
          maps={isAdmin ? Object.values(allRuntimeMaps) : [currentMap]}
          currentMap={currentMap}
          editor={editor}
          canUndo={undoStack.length > 0}
          player={save.player}
          literaryCharacters={literaryCharacters}
          npcAssignments={save.npcAssignments}
          onClose={() =>
            setEditor((prev) => ({
              ...prev,
              active: false,
              placingNpcId: null,
              selectedPropId: null,
              selectedLightId: null,
            }))
          }
          onSelectMap={(id) => {
            setActiveMapId(id);
            setUndoStack([]);
          }}
          onCreateMap={handleCreateMap}
          onDeleteMap={handleDeleteMap}
          onResizeMap={handleResizeMap}
          onSolidifyAllProps={handleSolidifyAllProps}
          onUpdateProp={handleUpdateProp}
          onDeleteProp={handleDeleteProp}
          onBindPropMinigame={handleBindPropMinigame}
          onBindPropAction={handleBindPropAction}
          onBindPropDescription={handleBindPropDescription}
          onUpdateLight={handleUpdateLight}
          onDeleteLight={handleDeleteLight}
          onUpdatePortal={handleUpdatePortal}
          onDeletePortal={handleDeletePortal}
          onCreateReturnPortal={handleCreateReturnPortal}
          onUpdateInteractable={handleUpdateInteractable}
          onDeleteInteractable={handleDeleteInteractable}
          onChangeEditor={(patch) => setEditor((prev) => ({ ...prev, ...patch }))}
          onUndo={handleUndo}
          onExportMap={() => downloadJsonFile(`${currentMap.id}.json`, currentMap)}
          onImportMap={(file) => void handleImportMap(file)}
          onExportPackage={() => downloadJsonFile(`quime-pacote.json`, save)}
          onResetDefaults={handleResetDefaults}
          onUpdatePlayer={handleUpdatePlayer}
          onAddNpc={handleAddNpc}
          onUpdateNpc={handleUpdateNpc}
          onDeleteNpc={handleDeleteNpc}
          onAssignLiterary={handleAssignLiterary}
        />
      )}
    </section>
  );
}

export default QuimeModuleView;
