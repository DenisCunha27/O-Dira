import { useCallback, useRef, type PointerEvent as ReactPointerEvent } from 'react';

export interface TouchPinchPanOptions {
  /** Called with multiplicative scale factor (e.g. 1.05 or 0.95) and midpoint coordinates */
  onPinchZoom?: (scaleDelta: number, centerX: number, centerY: number) => void;
  /** Called with incremental pan delta in pixels during 2-finger pan */
  onPan?: (dx: number, dy: number) => void;
}

interface ActivePointer {
  x: number;
  y: number;
}

/**
 * Reusable PointerEvent-based 2-finger pinch-to-zoom & pan gesture hook
 * for touch devices (tablets & smartphones). Safe to attach alongside
 * existing single-pointer drawing/selection handlers.
 */
export function useTouchPinchPan(options: TouchPinchPanOptions) {
  const pointersRef = useRef<Map<number, ActivePointer>>(new Map());
  const lastDistRef = useRef<number | null>(null);
  const lastCenterRef = useRef<{ x: number; y: number } | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const onPointerDown = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'touch') return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      lastDistRef.current = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      lastCenterRef.current = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
    }
  }, []);

  const onPointerMove = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'touch') return;
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const cx = (p1.x + p2.x) / 2;
      const cy = (p1.y + p2.y) / 2;

      if (lastDistRef.current && lastDistRef.current > 8 && dist > 8) {
        const ratio = dist / lastDistRef.current;
        if (Math.abs(ratio - 1) > 0.002) {
          optionsRef.current.onPinchZoom?.(ratio, cx, cy);
          lastDistRef.current = dist;
        }
      } else if (dist > 8) {
        lastDistRef.current = dist;
      }

      if (lastCenterRef.current) {
        const dx = cx - lastCenterRef.current.x;
        const dy = cy - lastCenterRef.current.y;
        if (Math.abs(dx) > 0.25 || Math.abs(dy) > 0.25) {
          optionsRef.current.onPan?.(dx, dy);
          lastCenterRef.current = { x: cx, y: cy };
        }
      } else {
        lastCenterRef.current = { x: cx, y: cy };
      }
    }
  }, []);

  const clearPointer = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'touch') return;
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      lastDistRef.current = null;
      lastCenterRef.current = null;
    }
  }, []);

  return {
    isMultiTouch: () => pointersRef.current.size >= 2,
    touchHandlers: {
      onPointerDownCapture: onPointerDown,
      onPointerMoveCapture: onPointerMove,
      onPointerUpCapture: clearPointer,
      onPointerCancelCapture: clearPointer,
    },
  };
}
