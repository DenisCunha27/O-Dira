import { useCallback, useEffect, useRef, useState } from 'react';

export interface BufferedDraftState<T extends { id: string }> {
  entityId: string | null;
  draft: T | null;
  pendingPatch: Partial<T>;
  dirtyKeys: Set<keyof T>;
}

export function createBufferedDraftState<T extends { id: string }>(
  entity: T | null
): BufferedDraftState<T> {
  return {
    entityId: entity?.id ?? null,
    draft: entity,
    pendingPatch: {},
    dirtyKeys: new Set<keyof T>(),
  };
}

/**
 * Applies a partial patch to the local buffered draft state, accumulating
 * dirty keys and pendingPatch without stale-closure overwrites.
 */
export function applyDraftPatch<T extends { id: string }>(
  state: BufferedDraftState<T>,
  patch: Partial<T>
): BufferedDraftState<T> {
  if (!state.draft) return state;
  const nextDirty = new Set<keyof T>(state.dirtyKeys);
  const nextPending: Partial<T> = { ...state.pendingPatch };

  for (const key of Object.keys(patch) as Array<keyof T>) {
    nextDirty.add(key);
    nextPending[key] = patch[key];
  }

  return {
    entityId: state.entityId,
    draft: {
      ...state.draft,
      ...patch,
    },
    pendingPatch: nextPending,
    dirtyKeys: nextDirty,
  };
}

/**
 * Builds a functional updater that merges only the pending patched keys onto
 * the latest vault entity (so concurrent async updates to other fields such as
 * cover images or tags are never clobbered).
 */
export function buildFunctionalPatch<T extends { id: string; updatedAt?: string }>(
  pendingPatch: Partial<T>,
  stampUpdatedAt = true
): (current: T) => T {
  const snapshot: Partial<T> = { ...pendingPatch };
  return (current: T) => ({
    ...current,
    ...snapshot,
    ...(stampUpdatedAt ? { updatedAt: new Date().toISOString() } : {}),
  });
}

/**
 * Reconciles incoming external entity props with the local buffered draft:
 * - Switching to a different entity replaces the draft cleanly.
 * - Updates to non-dirty fields from external sources (e.g. cover upload, sync)
 *   are adopted immediately without rolling back any actively edited dirty keys.
 */
export function reconcileDraftWithExternal<T extends { id: string }>(
  state: BufferedDraftState<T>,
  external: T | null
): BufferedDraftState<T> {
  if (!external) {
    return createBufferedDraftState<T>(null);
  }
  if (state.entityId !== external.id || !state.draft) {
    return createBufferedDraftState<T>(external);
  }
  if (state.dirtyKeys.size === 0) {
    return {
      entityId: external.id,
      draft: external,
      pendingPatch: {},
      dirtyKeys: new Set<keyof T>(),
    };
  }

  const merged: T = { ...external };
  const nextDirty = new Set<keyof T>();
  const nextPending: Partial<T> = {};

  for (const key of state.dirtyKeys) {
    const localVal = state.draft[key];
    const extVal = external[key];
    if (extVal === localVal) {
      // External state caught up with our committed value
      continue;
    }
    merged[key] = localVal;
    nextDirty.add(key);
    if (key in state.pendingPatch) {
      nextPending[key] = state.pendingPatch[key];
    }
  }

  return {
    entityId: external.id,
    draft: merged,
    pendingPatch: nextPending,
    dirtyKeys: nextDirty,
  };
}

export interface UseBufferedEntityDraftOptions<T extends { id: string; updatedAt?: string }> {
  entity: T | null;
  onCommit: (id: string, updater: (current: T) => T) => void;
  delayMs?: number;
}

export interface UseBufferedEntityDraftResult<T extends { id: string; updatedAt?: string }> {
  draft: T | null;
  /** Buffers a partial edit in local 60fps state and schedules debounced functional commit. */
  patch: (partial: Partial<T>) => void;
  /** Applies a partial edit or functional transform to local draft AND commits immediately. */
  commitImmediate: (partialOrUpdater: Partial<T> | ((current: T) => Partial<T>)) => void;
  /** Patches any entity by ID directly (safe for async callbacks like FileReader.onload). */
  patchById: (targetId: string, updater: (current: T) => T) => void;
  /** Flushes any pending debounced edits immediately (call on blur or before switching). */
  flush: () => void;
}

export function useBufferedEntityDraft<T extends { id: string; updatedAt?: string }>({
  entity,
  onCommit,
  delayMs = 180,
}: UseBufferedEntityDraftOptions<T>): UseBufferedEntityDraftResult<T> {
  const [state, setState] = useState<BufferedDraftState<T>>(() =>
    createBufferedDraftState<T>(entity)
  );
  const stateRef = useRef<BufferedDraftState<T>>(state);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const flush = useCallback(() => {
    clearTimer();
    const cur = stateRef.current;
    if (!cur.entityId || Object.keys(cur.pendingPatch).length === 0) return;

    const targetId = cur.entityId;
    const pending = cur.pendingPatch;
    const cleared: BufferedDraftState<T> = {
      entityId: cur.entityId,
      draft: cur.draft,
      pendingPatch: {},
      dirtyKeys: cur.dirtyKeys,
    };
    stateRef.current = cleared;
    setState(cleared);
    onCommitRef.current(targetId, buildFunctionalPatch<T>(pending, true));
  }, [clearTimer]);

  // Reconcile when external entity changes (or flush old entity before switching)
  const prevEntityIdRef = useRef<string | null>(entity?.id ?? null);
  useEffect(() => {
    const nextId = entity?.id ?? null;
    if (prevEntityIdRef.current !== nextId) {
      flush();
      prevEntityIdRef.current = nextId;
    }
    const nextState = reconcileDraftWithExternal(stateRef.current, entity);
    stateRef.current = nextState;
    setState(nextState);
  }, [entity, flush]);

  // Flush pending edits on unmount and pagehide/visibilitychange
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHidden);
      flush();
    };
  }, [flush]);

  const patch = useCallback(
    (partial: Partial<T>) => {
      const next = applyDraftPatch(stateRef.current, partial);
      stateRef.current = next;
      setState(next);

      clearTimer();
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        flush();
      }, delayMs);
    },
    [clearTimer, delayMs, flush]
  );

  const commitImmediate = useCallback(
    (partialOrUpdater: Partial<T> | ((current: T) => Partial<T>)) => {
      clearTimer();
      const cur = stateRef.current;
      if (!cur.draft || !cur.entityId) return;

      const partial =
        typeof partialOrUpdater === 'function' ? partialOrUpdater(cur.draft) : partialOrUpdater;
      const mergedState = applyDraftPatch(cur, partial);
      const pending = mergedState.pendingPatch;
      const targetId = cur.entityId;

      const settled: BufferedDraftState<T> = {
        entityId: targetId,
        draft: mergedState.draft,
        pendingPatch: {},
        dirtyKeys: new Set<keyof T>(),
      };
      stateRef.current = settled;
      setState(settled);
      onCommitRef.current(targetId, buildFunctionalPatch<T>(pending, true));
    },
    [clearTimer]
  );

  const patchById = useCallback(
    (targetId: string, updater: (current: T) => T) => {
      if (stateRef.current.entityId === targetId && stateRef.current.draft) {
        const updatedDraft = updater(stateRef.current.draft);
        const nextState: BufferedDraftState<T> = {
          ...stateRef.current,
          draft: updatedDraft,
        };
        stateRef.current = nextState;
        setState(nextState);
      }
      onCommitRef.current(targetId, updater);
    },
    []
  );

  return {
    draft: state.draft,
    patch,
    commitImmediate,
    patchById,
    flush,
  };
}
