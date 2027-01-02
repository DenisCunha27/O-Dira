import { useEffect, useRef } from 'react';
import {
  QuimeEngine,
  type EditorDragUpdate,
  type FnafEngineBridgeState,
} from './engine';
import { generateNpcDialogueWithAi } from './gemmaDialogue';
import type {
  ActiveDialogueState,
  LiteraryCharacterSummary,
  LocalPlayerPose,
  MapPortal,
  MinigameId,
  NpcEmoteKind,
  PlayerAppearance,
  QuimeEditorState,
  QuimeHudState,
  QuimeMapData,
  RemotePlayerSnapshot,
  TimeOfDay,
  WeatherKind,
  ZoomLevel,
} from './types';

export interface QuimeCanvasProps {
  currentMap: QuimeMapData;
  allMaps: Record<string, QuimeMapData>;
  player: PlayerAppearance;
  remotePlayers: RemotePlayerSnapshot[];
  zoom: ZoomLevel;
  timeOfDay: TimeOfDay;
  weather: WeatherKind;
  showDebugHitboxes: boolean;
  dialogueOpen: boolean;
  gemmaEnabled: boolean;
  characterLinks: Record<string, LiteraryCharacterSummary | undefined>;
  editor: QuimeEditorState;
  emoteTrigger: { npcId: string; kind: NpcEmoteKind; seq: number } | null;
  localSpeechTrigger: { text: string; seq: number } | null;
  localEmoteTrigger: { kind: NpcEmoteKind; seq: number } | null;
  recenterSignal: number;
  interactSignal: number;
  virtualDir: { dx: number; dy: number };
  fnafBridge?: FnafEngineBridgeState;
  onHudUpdate: (hud: QuimeHudState) => void;
  onLocalPoseChange: (pose: LocalPlayerPose) => void;
  onOpenDialogue: (dialogue: ActiveDialogueState) => void;
  onOpenMinigame: (minigameId: MinigameId, label: string, stationId: string) => void;
  onOpenWardrobe: () => void;
  onRestBed: () => void;
  onToggleJukebox: () => void;
  onClaimLot: (lotIndex: number) => void;
  onFnafInteract?: (targetId: string) => void;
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
  onEditorRotateProp: (propId: string, rotation: number) => void;
}

export function QuimeCanvas({
  currentMap,
  allMaps,
  player,
  remotePlayers,
  zoom,
  timeOfDay,
  weather,
  showDebugHitboxes,
  dialogueOpen,
  gemmaEnabled,
  characterLinks,
  editor,
  emoteTrigger,
  localSpeechTrigger,
  localEmoteTrigger,
  recenterSignal,
  interactSignal,
  virtualDir,
  fnafBridge,
  onHudUpdate,
  onLocalPoseChange,
  onOpenDialogue,
  onOpenMinigame,
  onOpenWardrobe,
  onRestBed,
  onToggleJukebox,
  onClaimLot,
  onFnafInteract,
  onPortalTransition,
  onEditorCellAction,
  onEditorSelect,
  onEditorDrag,
  onEditorRotateProp,
}: QuimeCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<QuimeEngine | null>(null);
  const activeMapIdRef = useRef(currentMap.id);
  const allMapsRef = useRef(allMaps);
  const isPointerDownRef = useRef(false);
  const isPanningRef = useRef<{ x: number; y: number } | null>(null);

  const onLocalPoseChangeRef = useRef(onLocalPoseChange);
  const onOpenDialogueRef = useRef(onOpenDialogue);
  const onOpenMinigameRef = useRef(onOpenMinigame);
  const onOpenWardrobeRef = useRef(onOpenWardrobe);
  const onRestBedRef = useRef(onRestBed);
  const onToggleJukeboxRef = useRef(onToggleJukebox);
  const onClaimLotRef = useRef(onClaimLot);
  const onFnafInteractRef = useRef(onFnafInteract);
  const onPortalTransitionRef = useRef(onPortalTransition);
  const onEditorCellActionRef = useRef(onEditorCellAction);
  const onEditorSelectRef = useRef(onEditorSelect);
  const onEditorDragRef = useRef(onEditorDrag);
  const onEditorRotatePropRef = useRef(onEditorRotateProp);
  const gemmaEnabledRef = useRef(gemmaEnabled);
  const playerNameRef = useRef(player.name);

  allMapsRef.current = allMaps;
  onLocalPoseChangeRef.current = onLocalPoseChange;
  onOpenDialogueRef.current = onOpenDialogue;
  onOpenMinigameRef.current = onOpenMinigame;
  onOpenWardrobeRef.current = onOpenWardrobe;
  onRestBedRef.current = onRestBed;
  onToggleJukeboxRef.current = onToggleJukebox;
  onClaimLotRef.current = onClaimLot;
  onFnafInteractRef.current = onFnafInteract;
  onPortalTransitionRef.current = onPortalTransition;
  onEditorCellActionRef.current = onEditorCellAction;
  onEditorSelectRef.current = onEditorSelect;
  onEditorDragRef.current = onEditorDrag;
  onEditorRotatePropRef.current = onEditorRotateProp;
  gemmaEnabledRef.current = gemmaEnabled;
  playerNameRef.current = player.name;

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
      initialWeather: weather,
      onHudUpdate,
      onOpenDialogue: (d) => onOpenDialogueRef.current(d),
      onOpenMinigame: (id, label, stationId) =>
        onOpenMinigameRef.current(id, label, stationId),
      onOpenWardrobe: () => onOpenWardrobeRef.current(),
      onRestBed: () => onRestBedRef.current(),
      onToggleJukebox: () => onToggleJukeboxRef.current(),
      onClaimLot: (lotIndex) => onClaimLotRef.current(lotIndex),
      onFnafInteract: (targetId) => onFnafInteractRef.current?.(targetId),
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
      shouldRequestAiDialogue: () => gemmaEnabledRef.current,
      onRequestGemmaLine: async (npc, linked, mapName, currentTime, currentWeather) => {
        if (!gemmaEnabledRef.current) return null;
        return generateNpcDialogueWithAi({
          name: linked?.name || npc.name,
          personality: linked?.personality || npc.personality || 'calmo e acolhedor',
          appearance: linked?.appearance,
          voiceTone: linked?.voiceTone,
          archetype: linked?.archetype,
          occupation: linked?.occupation,
          origin: linked?.origin,
          summary: linked?.summary,
          loreExcerpt: linked?.loreExcerpt,
          roleplayTone: linked?.roleplayTone,
          relations: linked?.relations,
          timeOfDay: currentTime,
          weather: currentWeather,
          mapName,
          playerName: playerNameRef.current,
        });
      },
      onEditorCellAction: (tx, ty, phase, exactX, exactY) => {
        onEditorCellActionRef.current(tx, ty, phase, exactX, exactY);
      },
      onEditorSelect: (sel) => onEditorSelectRef.current(sel),
      onEditorDrag: (drag) => onEditorDragRef.current(drag),
      onEditorRotateProp: (propId, rotation) => onEditorRotatePropRef.current(propId, rotation),
      onLocalPoseChange: (pose) => onLocalPoseChangeRef.current(pose),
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
      if (engine.handleKeyDown(e.code, e.shiftKey)) {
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
    engineRef.current?.setWeather(weather);
  }, [weather]);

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
    engineRef.current?.setRemotePlayers(remotePlayers);
  }, [remotePlayers]);

  useEffect(() => {
    if (emoteTrigger) {
      engineRef.current?.showNpcEmote(emoteTrigger.npcId, emoteTrigger.kind);
    }
  }, [emoteTrigger]);

  useEffect(() => {
    if (localSpeechTrigger && localSpeechTrigger.seq > 0) {
      engineRef.current?.showLocalSpeechBubble(localSpeechTrigger.text);
    }
  }, [localSpeechTrigger]);

  useEffect(() => {
    if (localEmoteTrigger && localEmoteTrigger.seq > 0) {
      engineRef.current?.showLocalEmote(localEmoteTrigger.kind);
    }
  }, [localEmoteTrigger]);

  useEffect(() => {
    if (fnafBridge) {
      engineRef.current?.setFnafBridgeState(fnafBridge);
    }
  }, [fnafBridge]);

  useEffect(() => {
    if (recenterSignal > 0) engineRef.current?.recenter();
  }, [recenterSignal]);

  useEffect(() => {
    if (interactSignal > 0) engineRef.current?.interact();
  }, [interactSignal]);

  return (
    <div
      ref={containerRef}
      onContextMenu={(e) => e.preventDefault()}
      className="relative w-full h-full overflow-hidden select-none bg-[#182419]"
    >
      <canvas
        ref={canvasRef}
        onContextMenu={(e) => e.preventDefault()}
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
          if (!editor.active) {
            engineRef.current?.handlePlayPointerMove(e.clientX, e.clientY);
            return;
          }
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
