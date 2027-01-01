import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crosshair,
  Eye,
  EyeOff,
  MessageCircle,
  Moon,
  PencilRuler,
  Play,
  Sparkles,
  Sun,
  Sunset,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { VaultNote } from '../../core/types/vault';
import { DialogueBox, type DialogueBoxHandle } from './components/DialogueBox';
import { MapEditorPanel } from './components/MapEditorPanel';
import { PixelIconButton } from './components/PixelUi';
import { VILA_QUIME_MAP } from './data/vilaQuimeMap';
import type { EditorDragUpdate } from './engine';
import {
  inferDefaultPropCollision,
  normalizeMapLights,
  removeInteractablesInTileRect,
  removeOrphanedPortals,
  sanitizeMapInteractables,
} from './mapIntegrity';
import { MINIGAME_REGISTRY, MinigameHostModal } from './minigames/MinigameHostModal';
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
  MapInteractable,
  MapLightObject,
  MapNpcSpawn,
  MapPortal,
  MapPropInstance,
  MinigameId,
  NpcEmoteKind,
  PlayerAppearance,
  QuimeEditorState,
  QuimeHudState,
  QuimeMapData,
  QuimeProjectSave,
  TimeOfDay,
  ZoomLevel,
} from './types';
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
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('manha');
  const [showDebugHitboxes, setShowDebugHitboxes] = useState(false);
  const [gemmaEnabled, setGemmaEnabled] = useState(false);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [interactSignal, setInteractSignal] = useState(0);
  const [fading, setFading] = useState(false);
  const [dialogue, setDialogue] = useState<ActiveDialogueState | null>(null);
  const [activeMinigame, setActiveMinigame] = useState<MinigameId | null>(null);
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
  const lastStrokeCellRef = useRef<string>('');

  const currentMap = save.maps[activeMapId] ?? Object.values(save.maps)[0] ?? VILA_QUIME_MAP;

  const [hud, setHud] = useState<QuimeHudState>({
    mapId: currentMap.id,
    mapName: currentMap.name,
    zoom: 1,
    timeOfDay: 'manha',
    playerTileX: Math.floor(currentMap.playerSpawn.tx),
    playerTileY: Math.floor(currentMap.playerSpawn.ty),
    fps: 60,
    showDebugHitboxes: false,
    prompt: null,
  });

  useEffect(() => {
    saveQuimeProject(storageKey, save);
  }, [storageKey, save]);

  const literaryCharacters = useMemo<LiteraryCharacterSummary[]>(
    () =>
      characterNotes.map((note) => ({
        id: note.id,
        name: note.title || 'Sem nome',
        summary: note.summary || '',
        avatarUrl: note.coverImage,
      })),
    [characterNotes]
  );

  const characterLinks = useMemo<Record<string, LiteraryCharacterSummary | undefined>>(() => {
    const byId = new Map(literaryCharacters.map((c) => [c.id, c]));
    const mapped: Record<string, LiteraryCharacterSummary | undefined> = {};
    for (const [npcId, charId] of Object.entries(save.npcAssignments)) {
      if (charId) mapped[npcId] = byId.get(charId);
    }
    return mapped;
  }, [literaryCharacters, save.npcAssignments]);

  const mutateCurrentMap = useCallback(
    (updater: (prev: QuimeMapData) => QuimeMapData, pushUndo = true) => {
      setSave((prev) => {
        const target = prev.maps[activeMapId];
        if (!target) return prev;
        if (pushUndo) {
          setUndoStack((stack) => [...stack.slice(-24), cloneData(target)]);
        }
        const nextMap = updater(cloneData(target));
        return {
          ...prev,
          maps: {
            ...prev.maps,
            [activeMapId]: nextMap,
          },
        };
      });
    },
    [activeMapId]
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

  const handleBindPropDescription = useCallback(
    (prop: MapPropInstance, text: string) => {
      const cx = prop.x + prop.tw * 0.5;
      const cy = prop.y + prop.th * 0.5;
      mutateCurrentMap(
        (map) => {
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
                label: 'Objeto',
                tx: cx,
                ty: cy,
                radiusPx: 66,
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
    setTimeOfDay((prev) => TIME_ORDER[(TIME_ORDER.indexOf(prev) + 1) % TIME_ORDER.length]);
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

  const handleCreateMap = useCallback((name: string, w: number, h: number, isIndoor: boolean) => {
    const blank = createBlankMap(name, w, h, isIndoor);
    setSave((prev) => ({
      ...prev,
      maps: { ...prev.maps, [blank.id]: blank },
    }));
    setActiveMapId(blank.id);
    setUndoStack([]);
  }, []);

  const handleDeleteMap = useCallback(
    (mapId: string) => {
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
    [activeMapId]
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
    const fresh = createDefaultSave();
    setSave(fresh);
    setActiveMapId(VILA_QUIME_MAP.id);
    setUndoStack([]);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (editor.active && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }

      if (!dialogue) return;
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
  }, [dialogue, editor.active, handleAdvanceDialogue, handleUndo]);

  const padBtnCls =
    'w-9 h-9 inline-flex items-center justify-center quime-pixel-btn text-amber-50 touch-none';

  return (
    <section
      className="quime-pixel-root relative w-full h-full overflow-hidden flex bg-[#182419]"
      aria-label="Módulo Quimê"
      data-testid="quime-module"
    >
      <div className="relative flex-1 min-w-0 h-full overflow-hidden">
        <QuimeCanvas
          currentMap={currentMap}
          allMaps={save.maps}
          player={save.player}
          zoom={zoom}
          timeOfDay={timeOfDay}
          showDebugHitboxes={showDebugHitboxes}
          dialogueOpen={Boolean(dialogue || activeMinigame)}
          gemmaEnabled={gemmaEnabled}
          characterLinks={characterLinks}
          editor={editor}
          emoteTrigger={emoteTrigger}
          recenterSignal={recenterSignal}
          interactSignal={interactSignal}
          virtualDir={virtualDir}
          onHudUpdate={setHud}
          onOpenDialogue={setDialogue}
          onOpenMinigame={(id) => {
            setDialogue(null);
            setActiveMinigame(id);
          }}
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
        />

        {/* Smooth fade overlay for Exterior <-> Interior transitions */}
        <div
          className={`pointer-events-none absolute inset-0 z-40 bg-black transition-opacity duration-200 ${
            fading ? 'opacity-100' : 'opacity-0'
          }`}
          aria-hidden="true"
        />

        {/* Pixel/Arcade top-left map tag + coords */}
        <div className="pointer-events-none absolute top-3 left-3 z-20 flex items-center gap-2 px-2.5 h-8 quime-pixel-panel text-[10px] text-amber-100">
          <span className="font-bold uppercase tracking-wider">{hud.mapName}</span>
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

        {/* Pure Pixel/Arcade Icon-Only HUD Toolbar (no global minigame menu!) */}
        <div
          className="absolute top-3 right-3 z-20 flex items-center gap-1 p-1 quime-pixel-panel"
          role="toolbar"
          aria-label="Controles de Quimê"
        >
          <PixelIconButton
            label={editor.active ? 'Modo Jogar' : 'Modo Editar'}
            active={editor.active}
            onClick={() => {
              setDialogue(null);
              setActiveMinigame(null);
              setEditor((prev) => ({
                ...prev,
                active: !prev.active,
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

          <PixelIconButton
            label={`Horário: ${TIME_META[timeOfDay].label}`}
            onClick={handleCycleTime}
            data-testid="quime-time-toggle"
          >
            <TimeIcon timeOfDay={timeOfDay} />
          </PixelIconButton>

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
            label={gemmaEnabled ? 'Gemma local ativo' : 'Falas via Gemma local'}
            active={gemmaEnabled}
            onClick={() => setGemmaEnabled((v) => !v)}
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
        {!editor.active && !dialogue && !activeMinigame && hud.prompt && (
          <button
            type="button"
            onClick={() => setInteractSignal((n) => n + 1)}
            aria-label={hud.prompt.label}
            data-testid="quime-interact-btn"
            className="absolute bottom-14 md:bottom-4 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-2 px-3 h-8 quime-pixel-btn quime-pixel-btn-active text-[11px] font-bold uppercase cursor-pointer"
          >
            <span className="px-1.5 py-0.5 bg-emerald-400 text-[#090705] text-[9px] font-bold">
              E
            </span>
            <span>{hud.prompt.label}</span>
          </button>
        )}

        {/* Active Pixel/Arcade Dialogue Box */}
        {!editor.active && !activeMinigame && dialogue && (
          <DialogueBox
            ref={dialogueBoxRef}
            dialogue={dialogue}
            onAdvance={handleAdvanceDialogue}
          />
        )}

        {/* Unified Pixel/Arcade Minigame Cabinet Modal */}
        {!editor.active && activeMinigame && (
          <MinigameHostModal
            activeGameId={activeMinigame}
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
            ? 'ARRASTAR: GRID · SHIFT: PIXEL LIVRE · ALT: CÂMERA · CTRL+Z'
            : `WASD · E · ${zoom}X · ${hud.fps} FPS`}
        </div>
      </div>

      {/* Collapsible Visual Pixel/Arcade Editor */}
      {editor.active && (
        <MapEditorPanel
          maps={Object.values(save.maps)}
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
