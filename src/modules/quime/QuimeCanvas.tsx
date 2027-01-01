import { useEffect, useRef } from 'react';
import { QuimeEngine, type EditorDragUpdate } from './engine';
import { generateNpcLineWithGemma } from './gemmaDialogue';
import type {
  ActiveDialogueState,
  LiteraryCharacterSummary,
  MapPortal,
  MinigameId,
  NpcEmoteKind,
  PlayerAppearance,
  QuimeEditorState,
  QuimeHudState,
  QuimeMapData,
  TimeOfDay,
  ZoomLevel,
} from './types';

export interface QuimeCanvasProps {
  currentMap: QuimeMapData;
  allMaps: Record<string, QuimeMapData>;
  player: PlayerAppearance;
  zoom: ZoomLevel;
  timeOfDay: TimeOfDay;
  showDebugHitboxes: boolean;
  dialogueOpen: boolean;
  gemmaEnabled: boolean;
  characterLinks: Record<string, LiteraryCharacterSummary | undefined>;
  editor: QuimeEditorState;
  emoteTrigger: { npcId: string; kind: NpcEmoteKind; seq: number } | null;
  recenterSignal: number;
  interactSignal: number;
  virtualDir: { dx: number; dy: number };
  onHudUpdate: (hud: QuimeHudState) => void;
  onOpenDialogue: (dialogue: ActiveDialogueState) => void;
  onOpenMinigame: (minigameId: MinigameId, label: string) => void;
  onPortalTransition: (portal: MapPortal, applySwap: () => Promise<void>) => void;
  onEditorCellAction: (
    tx: number,
    ty: number,
    phase: 'down' | 'move',
    exactX: number,
    exactY: number
  ) => void;
  onEditorSelect: (sel: { propId: string | null; lightId: string | null }) => void;
  onEditorDrag: (drag: EditorDragUpdate) => void;
}

export function QuimeCanvas({
  currentMap,
  allMaps,
  player,
  zoom,
  timeOfDay,
  showDebugHitboxes,
  dialogueOpen,
  gemmaEnabled,
  characterLinks,
  editor,
  emoteTrigger,
  recenterSignal,
  interactSignal,
  virtualDir,
  onHudUpdate,
  onOpenDialogue,
  onOpenMinigame,
  onPortalTransition,
  onEditorCellAction,
  onEditorSelect,
  onEditorDrag,
}: QuimeCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<QuimeEngine | null>(null);
  const activeMapIdRef = useRef(currentMap.id);
  const allMapsRef = useRef(allMaps);
  const isPointerDownRef = useRef(false);
  const isPanningRef = useRef<{ x: number; y: number } | null>(null);

  const onOpenDialogueRef = useRef(onOpenDialogue);
  const onOpenMinigameRef = useRef(onOpenMinigame);
  const onPortalTransitionRef = useRef(onPortalTransition);
  const onEditorCellActionRef = useRef(onEditorCellAction);
  const onEditorSelectRef = useRef(onEditorSelect);
  const onEditorDragRef = useRef(onEditorDrag);
  const gemmaEnabledRef = useRef(gemmaEnabled);

  allMapsRef.current = allMaps;
  onOpenDialogueRef.current = onOpenDialogue;
  onOpenMinigameRef.current = onOpenMinigame;
  onPortalTransitionRef.current = onPortalTransition;
  onEditorCellActionRef.current = onEditorCellAction;
  onEditorSelectRef.current = onEditorSelect;
  onEditorDragRef.current = onEditorDrag;
  gemmaEnabledRef.current = gemmaEnabled;

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const engine = new QuimeEngine({
      canvas,
      map: currentMap,
      playerCharacterPath: player.character.path,
      playerCharacterIndex: player.character.index,
      initialZoom: zoom,
      initialTimeOfDay: timeOfDay,
      onHudUpdate,
      onOpenDialogue: (d) => onOpenDialogueRef.current(d),
      onOpenMinigame: (id, label) => onOpenMinigameRef.current(id, label),
      onPortalEnter: (portal) => {
        const nextMap = allMapsRef.current[portal.targetMapId];
        if (!nextMap) return;
        onPortalTransitionRef.current(portal, async () => {
          activeMapIdRef.current = nextMap.id;
          await engine.switchMap(
            nextMap,
            portal.targetTx,
            portal.targetTy,
            portal.targetDirection,
            true
          );
        });
      },
      onRequestGemmaLine: async (npc, linked, mapName, currentTime) => {
        if (!gemmaEnabledRef.current) return null;
        return generateNpcLineWithGemma({
          name: linked?.name || npc.name,
          personality: linked?.summary || npc.personality || 'calmo e acolhedor',
          timeOfDay: currentTime,
          mapName,
        });
      },
      onEditorCellAction: (tx, ty, phase, exactX, exactY) => {
        onEditorCellActionRef.current(tx, ty, phase, exactX, exactY);
      },
      onEditorSelect: (sel) => onEditorSelectRef.current(sel),
      onEditorDrag: (drag) => onEditorDragRef.current(drag),
    });
    engineRef.current = engine;

    const applySize = () => {
      const rect = container.getBoundingClientRect();
      engine.resize(rect.width, rect.height);
    };
    applySize();

    const resizeObserver = new ResizeObserver(applySize);
    resizeObserver.observe(container);

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (engine.handleKeyDown(e.code)) {
        e.preventDefault();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => engine.handleKeyUp(e.code);
    const onBlur = () => {
      isPointerDownRef.current = false;
      isPanningRef.current = null;
      engine.handleEditorPointerUp();
      engine.clearKeys();
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    void engine.start();

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (activeMapIdRef.current !== currentMap.id) {
      activeMapIdRef.current = currentMap.id;
      void engine.switchMap(
        currentMap,
        currentMap.playerSpawn.tx,
        currentMap.playerSpawn.ty,
        currentMap.playerSpawn.direction
      );
    } else {
      void engine.replaceCurrentMapData(currentMap);
    }
  }, [currentMap]);

  useEffect(() => {
    void engineRef.current?.setPlayerAppearance(
      player.character.path,
      player.character.index,
      player.character.hue ?? 0,
      player.character.saturation ?? 100,
      player.character.recipe
    );
  }, [
    player.character.path,
    player.character.index,
    player.character.hue,
    player.character.saturation,
    player.character.recipe,
  ]);

  useEffect(() => {
    engineRef.current?.setZoom(zoom);
  }, [zoom]);

  useEffect(() => {
    engineRef.current?.setTimeOfDay(timeOfDay);
  }, [timeOfDay]);

  useEffect(() => {
    engineRef.current?.setShowDebugHitboxes(showDebugHitboxes);
  }, [showDebugHitboxes]);

  useEffect(() => {
    engineRef.current?.setPaused(dialogueOpen);
  }, [dialogueOpen]);

  useEffect(() => {
    engineRef.current?.setCharacterLinks(characterLinks);
  }, [characterLinks]);

  useEffect(() => {
    engineRef.current?.setAllMaps(allMaps);
  }, [allMaps]);

  useEffect(() => {
    engineRef.current?.setEditorState(editor);
  }, [editor]);

  useEffect(() => {
    engineRef.current?.setVirtualDirection(virtualDir.dx, virtualDir.dy);
  }, [virtualDir]);

  useEffect(() => {
    if (emoteTrigger) {
      engineRef.current?.showNpcEmote(emoteTrigger.npcId, emoteTrigger.kind);
    }
  }, [emoteTrigger]);

  useEffect(() => {
    if (recenterSignal > 0) engineRef.current?.recenter();
  }, [recenterSignal]);

  useEffect(() => {
    if (interactSignal > 0) engineRef.current?.interact();
  }, [interactSignal]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden select-none bg-[#182419]"
    >
      <canvas
        ref={canvasRef}
        onContextMenu={(e) => {
          if (editor.active) e.preventDefault();
        }}
        onPointerDown={(e) => {
          if (!editor.active) return;
          if (e.button === 1 || e.button === 2 || e.altKey) {
            isPanningRef.current = { x: e.clientX, y: e.clientY };
            return;
          }
          isPointerDownRef.current = true;
          engineRef.current?.handleEditorPointerDown(e.clientX, e.clientY, e.shiftKey);
        }}
        onPointerMove={(e) => {
          if (!editor.active) return;
          if (isPanningRef.current) {
            engineRef.current?.panByScreenDelta(
              e.clientX - isPanningRef.current.x,
              e.clientY - isPanningRef.current.y
            );
            isPanningRef.current = { x: e.clientX, y: e.clientY };
            return;
          }
          engineRef.current?.handleEditorPointerMove(
            e.clientX,
            e.clientY,
            isPointerDownRef.current,
            e.shiftKey
          );
        }}
        onPointerUp={() => {
          isPointerDownRef.current = false;
          isPanningRef.current = null;
          engineRef.current?.handleEditorPointerUp();
        }}
        onPointerLeave={() => {
          isPointerDownRef.current = false;
          isPanningRef.current = null;
          engineRef.current?.handleEditorPointerUp();
        }}
        onClick={(e) => {
          if (editor.active) return;
          engineRef.current?.handleCanvasClick(e.clientX, e.clientY);
        }}
        className={`block w-full h-full ${
          editor.active
            ? editor.tool === 'select'
              ? 'cursor-grab active:cursor-grabbing'
              : 'cursor-crosshair'
            : 'cursor-pointer'
        }`}
        style={{ imageRendering: 'pixelated' }}
        aria-label={`Mapa jogável de Quimê: ${currentMap.name}`}
      />
    </div>
  );
}
