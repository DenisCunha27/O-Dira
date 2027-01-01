import { useEffect, useRef } from 'react';
import { getQuimeMapById } from './data/mapRegistry';
import { QuimeEngine } from './engine';
import { generateNpcLineWithGemma } from './gemmaDialogue';
import type {
  ActiveDialogueState,
  LiteraryCharacterSummary,
  MapPortal,
  NpcEmoteKind,
  QuimeHudState,
  QuimeMapData,
  TimeOfDay,
  ZoomLevel,
} from './types';

export interface QuimeCanvasProps {
  initialMap: QuimeMapData;
  playerCharacterPath: string;
  playerCharacterIndex: number;
  zoom: ZoomLevel;
  timeOfDay: TimeOfDay;
  showDebugHitboxes: boolean;
  dialogueOpen: boolean;
  gemmaEnabled: boolean;
  characterLinks: Record<string, LiteraryCharacterSummary | undefined>;
  emoteTrigger: { npcId: string; kind: NpcEmoteKind; seq: number } | null;
  recenterSignal: number;
  interactSignal: number;
  virtualDir: { dx: number; dy: number };
  onHudUpdate: (hud: QuimeHudState) => void;
  onOpenDialogue: (dialogue: ActiveDialogueState) => void;
  onPortalTransition: (portal: MapPortal, applySwap: () => Promise<void>) => void;
}

export function QuimeCanvas({
  initialMap,
  playerCharacterPath,
  playerCharacterIndex,
  zoom,
  timeOfDay,
  showDebugHitboxes,
  dialogueOpen,
  gemmaEnabled,
  characterLinks,
  emoteTrigger,
  recenterSignal,
  interactSignal,
  virtualDir,
  onHudUpdate,
  onOpenDialogue,
  onPortalTransition,
}: QuimeCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<QuimeEngine | null>(null);
  const onOpenDialogueRef = useRef(onOpenDialogue);
  const onPortalTransitionRef = useRef(onPortalTransition);
  const gemmaEnabledRef = useRef(gemmaEnabled);
  onOpenDialogueRef.current = onOpenDialogue;
  onPortalTransitionRef.current = onPortalTransition;
  gemmaEnabledRef.current = gemmaEnabled;

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const engine = new QuimeEngine({
      canvas,
      map: initialMap,
      playerCharacterPath,
      playerCharacterIndex,
      initialZoom: zoom,
      initialTimeOfDay: timeOfDay,
      onHudUpdate,
      onOpenDialogue: (d) => onOpenDialogueRef.current(d),
      onPortalEnter: (portal) => {
        const nextMap = getQuimeMapById(portal.targetMapId);
        if (!nextMap) return;
        onPortalTransitionRef.current(portal, async () => {
          await engine.switchMap(
            nextMap,
            portal.targetTx,
            portal.targetTy,
            portal.targetDirection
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

    const onKeyUp = (e: KeyboardEvent) => {
      engine.handleKeyUp(e.code);
    };

    const onBlur = () => {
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
    // Inicializa uma única vez; trocas de mapa acontecem via engine.switchMap()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMap, playerCharacterPath, playerCharacterIndex]);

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
    engineRef.current?.setVirtualDirection(virtualDir.dx, virtualDir.dy);
  }, [virtualDir]);

  useEffect(() => {
    if (emoteTrigger) {
      engineRef.current?.showNpcEmote(emoteTrigger.npcId, emoteTrigger.kind);
    }
  }, [emoteTrigger]);

  useEffect(() => {
    if (recenterSignal > 0) {
      engineRef.current?.recenter();
    }
  }, [recenterSignal]);

  useEffect(() => {
    if (interactSignal > 0) {
      engineRef.current?.interact();
    }
  }, [interactSignal]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden select-none bg-[#182419]"
    >
      <canvas
        ref={canvasRef}
        onClick={(e) => engineRef.current?.handleCanvasClick(e.clientX, e.clientY)}
        className="block w-full h-full cursor-pointer"
        style={{ imageRendering: 'pixelated' }}
        aria-label={`Mapa jogável de Quimê: ${initialMap.name}`}
      />
    </div>
  );
}
