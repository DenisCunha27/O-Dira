import type { MoodCard, MoodTreeNode, StudioFilmClip } from '../../../core/types/vault';

/**
 * Deep-clones a MoodCard with fresh IDs for the card, todos, tableData, and treeData
 * (remapping tree node parentIds so duplicated trees never share references or node IDs).
 */
export function cloneMoodCardWithFreshIds(
  card: MoodCard,
  makeId: (prefix: string) => string,
  opts?: { dx?: number; dy?: number; titleSuffix?: string; order?: number }
): MoodCard {
  const dx = opts?.dx ?? 0;
  const dy = opts?.dy ?? 0;

  let clonedTreeData: MoodCard['treeData'] = undefined;
  if (card.treeData) {
    const idMap = new Map<string, string>();
    for (const node of card.treeData.nodes) {
      idMap.set(node.id, makeId('tn'));
    }
    const nodes: MoodTreeNode[] = card.treeData.nodes.map((node) => ({
      ...node,
      id: idMap.get(node.id) ?? makeId('tn'),
      parentId: node.parentId ? (idMap.get(node.parentId) ?? null) : null,
    }));
    clonedTreeData = {
      ...card.treeData,
      nodes,
    };
  }

  return {
    ...card,
    id: makeId('mc'),
    x: card.x + dx,
    y: card.y + dy,
    title:
      opts?.titleSuffix !== undefined
        ? card.title
          ? `${card.title}${opts.titleSuffix}`
          : 'Cópia'
        : card.title,
    todos: card.todos?.map((t) => ({ ...t, id: makeId('td') })),
    tableData: card.tableData
      ? {
          headers: [...card.tableData.headers],
          rows: card.tableData.rows.map((r) => [...r]),
        }
      : undefined,
    treeData: clonedTreeData,
    order: opts?.order ?? card.order,
  };
}

/**
 * Parses comma-separated gallery categories cleanly on commit (blur / Enter)
 * without rolling back trailing commas or spaces during typing.
 */
export function parseCategoriesInput(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Diffs two lists of blob IDs so ObjectURL hydration only creates URLs for added IDs
 * and only revokes URLs for removed IDs (preventing video reload thrashing).
 */
export function diffBlobIds(
  prevIds: readonly string[],
  nextIds: readonly string[]
): { added: string[]; removed: string[]; kept: string[] } {
  const prevSet = new Set(prevIds);
  const nextSet = new Set(nextIds);
  const added: string[] = [];
  const removed: string[] = [];
  const kept: string[] = [];

  for (const id of nextSet) {
    if (prevSet.has(id)) kept.push(id);
    else added.push(id);
  }
  for (const id of prevSet) {
    if (!nextSet.has(id)) removed.push(id);
  }

  return { added, removed, kept };
}

/**
 * Returns blob IDs from `pendingDelete` that are no longer referenced by any active clip
 * or any clip snapshot still reachable in undo/redo history.
 */
export function collectReclaimableBlobIds(
  pendingDelete: ReadonlySet<string>,
  activeClips: readonly StudioFilmClip[],
  history: readonly StudioFilmClip[][],
  future: readonly StudioFilmClip[][]
): string[] {
  const referenced = new Set<string>();
  const markClips = (list: readonly StudioFilmClip[]) => {
    for (const c of list) {
      if (c.blobId) referenced.add(c.blobId);
    }
  };
  markClips(activeClips);
  for (const snap of history) markClips(snap);
  for (const snap of future) markClips(snap);

  const reclaimable: string[] = [];
  for (const blobId of pendingDelete) {
    if (!referenced.has(blobId)) reclaimable.push(blobId);
  }
  return reclaimable;
}

/**
 * Clamps floating reference popup coordinates within the visible container/viewport bounds.
 */
export function clampPopupPosition(
  x: number,
  y: number,
  width: number,
  height: number,
  viewportWidth: number,
  viewportHeight: number,
  margin = 8
): { x: number; y: number } {
  const maxX = Math.max(margin, viewportWidth - width - margin);
  const maxY = Math.max(margin, viewportHeight - height - margin);
  return {
    x: Math.max(margin, Math.min(maxX, Math.round(x))),
    y: Math.max(margin, Math.min(maxY, Math.round(y))),
  };
}

/**
 * Picks a supported WebM MediaRecorder MIME type, or returns undefined so MediaRecorder
 * uses the browser's default codec instead of throwing NotSupportedError.
 */
export function pickSupportedWebmMimeType(
  isTypeSupported?: (mime: string) => boolean
): string | undefined {
  const check =
    isTypeSupported ??
    (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
      ? (m: string) => MediaRecorder.isTypeSupported(m)
      : undefined);
  if (!check) return undefined;

  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const mime of candidates) {
    try {
      if (check(mime)) return mime;
    } catch {
      // ignore unsupported probe
    }
  }
  return undefined;
}
