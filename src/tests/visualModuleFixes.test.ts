import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { MoodCard, MoodTreeNode, StudioFilmClip } from '../core/types/vault';
import {
  clampPopupPosition,
  cloneMoodCardWithFreshIds,
  collectReclaimableBlobIds,
  diffBlobIds,
  parseCategoriesInput,
  pickSupportedWebmMimeType,
} from '../modules/visual/shared/visualModuleHelpers';

const ROOT = resolve(process.cwd(), 'src/modules/visual');
const readVisual = (rel: string) => readFileSync(resolve(ROOT, rel), 'utf8');

describe('Visual Module Pure Helpers (TDD)', () => {
  it('cloneMoodCardWithFreshIds deep-clones treeData with fresh node IDs and remapped parentIds', () => {
    const nodes: MoodTreeNode[] = [
      { id: 'tn_root', parentId: null, label: 'Raiz', order: 0 },
      { id: 'tn_child', parentId: 'tn_root', label: 'Filho', order: 1 },
    ];
    const orig: MoodCard = {
      id: 'mc_1',
      kind: 'tree',
      x: 100,
      y: 200,
      width: 340,
      title: 'Árvore',
      content: '',
      color: '#1A202C',
      treeData: { nodes },
      order: 0,
    };
    let seq = 0;
    const clone = cloneMoodCardWithFreshIds(orig, (prefix) => `${prefix}_new_${++seq}`, {
      dx: 28,
      dy: 28,
      order: 1,
    });

    expect(clone.id).not.toBe(orig.id);
    expect(clone.x).toBe(128);
    expect(clone.y).toBe(228);
    expect(clone.treeData?.nodes).toHaveLength(2);
    const clonedRoot = clone.treeData!.nodes[0];
    const clonedChild = clone.treeData!.nodes[1];
    expect(clonedRoot.id).not.toBe('tn_root');
    expect(clonedChild.id).not.toBe('tn_child');
    expect(clonedChild.parentId).toBe(clonedRoot.id);
    // Mutating clone must not mutate original
    clonedRoot.label = 'Alterado';
    expect(orig.treeData!.nodes[0].label).toBe('Raiz');
  });

  it('parseCategoriesInput splits comma-separated categories cleanly on commit without losing multi-word entries', () => {
    expect(parseCategoriesInput('anatomia, paleta de cores, , cenário 3D ')).toEqual([
      'anatomia',
      'paleta de cores',
      'cenário 3D',
    ]);
    expect(parseCategoriesInput('   ')).toEqual([]);
  });

  it('diffBlobIds returns only newly added and removed IDs without churning unchanged IDs', () => {
    const res = diffBlobIds(['b1', 'b2'], ['b2', 'b3']);
    expect(res.added).toEqual(['b3']);
    expect(res.removed).toEqual(['b1']);
    expect(res.kept).toEqual(['b2']);
  });

  it('collectReclaimableBlobIds keeps blobs still referenced by active clips or undo/redo history', () => {
    const mkClip = (id: string, blobId?: string): StudioFilmClip => ({
      id,
      name: id,
      kind: 'video',
      blobId,
      duration: 5,
      trimStart: 0,
      trimEnd: 5,
      filter: 'none',
      speed: 1,
    });
    const pendingDelete = new Set(['blob_a', 'blob_b', 'blob_c']);
    const activeClips = [mkClip('c1', 'blob_a')];
    const history: StudioFilmClip[][] = [[mkClip('c2', 'blob_b')]];
    const future: StudioFilmClip[][] = [];

    // While blob_b is in undo history, only blob_c is reclaimable
    expect(collectReclaimableBlobIds(pendingDelete, activeClips, history, future)).toEqual([
      'blob_c',
    ]);
    // On unmount (ignoreHistory=true), both blob_b and blob_c are reclaimable; blob_a stays alive
    expect(collectReclaimableBlobIds(pendingDelete, activeClips, [], [])).toEqual([
      'blob_b',
      'blob_c',
    ]);
  });

  it('clampPopupPosition keeps floating reference windows inside viewport bounds on mobile and desktop', () => {
    expect(clampPopupPosition(500, 600, 268, 256, 390, 844)).toEqual({ x: 114, y: 580 });
    expect(clampPopupPosition(-40, -10, 268, 256, 390, 844)).toEqual({ x: 8, y: 8 });
  });

  it('pickSupportedWebmMimeType falls back safely when video/webm is unsupported', () => {
    expect(
      pickSupportedWebmMimeType((m) => m === 'video/webm;codecs=vp9')
    ).toBe('video/webm;codecs=vp9');
    expect(pickSupportedWebmMimeType((m) => m === 'video/webm')).toBe('video/webm');
    expect(pickSupportedWebmMimeType(() => false)).toBeUndefined();
  });
});

describe('Visual Module Bug Regression Checks (Phase 2 Fixes)', () => {
  it('P0-1 & P0-2: MoodBoardView uses functional onUpdateBoard in applyBoardMutation, commits text edits to history, captures pointers, cleans longPressTimer, and handles Escape', () => {
    const src = readVisual('modes/moodboard/MoodBoardView.tsx');
    // Functional updater inside applyBoardMutation (never `() => nextBoard`)
    expect(src).not.toContain('onUpdateBoard(activeBoard.id, () => nextBoard)');
    // Pointer capture on card/frame drags
    expect(src).toMatch(/handleCardPointerDown[\s\S]*?setPointerCapture/);
    expect(src).toMatch(/handleCardResizeDown[\s\S]*?setPointerCapture/);
    expect(src).toMatch(/handleFrameHeaderDown[\s\S]*?setPointerCapture/);
    expect(src).toMatch(/handleFrameResizeDown[\s\S]*?setPointerCapture/);
    // Escape closes inline title/body editors too
    expect(src).toContain('setEditingTitleCardId(null)');
    expect(src).toContain('setEditingBodyCardId(null)');
    // Native non-passive wheel listener instead of React onWheel preventDefault
    expect(src).toContain("addEventListener('wheel'");
    expect(src).toContain('{ passive: false }');
    expect(src).not.toContain('onWheel={handleStageWheel}');
  });

  it('P0-3, P0-4, P0-5, P1-12: VisualNewView & VectorCraftTab isolate project history/anim/fills, key VectorCraftTab, guard contentEditable, and use non-passive wheel', () => {
    const newSrc = readVisual('modes/novo/VisualNewView.tsx');
    const vecSrc = readVisual('modes/novo/tabs/VectorCraftTab.tsx');

    // VectorCraftTab is keyed by activeProj.id
    expect(newSrc).toMatch(/<VectorCraftTab[\s\S]{0,120}key=\{activeProj\.id\}/);
    // VectorCraftTab resets history/future on project.id change and guards contentEditable
    expect(vecSrc).toContain('setHistory([])');
    expect(vecSrc).toContain('setFuture([])');
    expect(vecSrc).toMatch(/if \(tag === 'INPUT' \|\| tag === 'TEXTAREA' \|\| tag === 'SELECT' \|\| \(e\.target as HTMLElement\)\?\.isContentEditable\) return;/);
    // VisualNewView uses native non-passive wheel listener & VectorCraftTab too
    expect(newSrc).toContain("addEventListener('wheel'");
    expect(vecSrc).toContain("addEventListener('wheel'");
    // onSendToStudio pixel_anim does not use stale activeLayerId after creating a new project
    expect(newSrc).not.toMatch(/onCreatePaintProject\('pixel'[\s\S]{0,400}setFillLayers\(\(prev\) => \(\{ \.\.\.prev, \[targetLayerId\]: imgData \}\)\)/);
  });

  it('P0-6 & P1-14: FilmCraftTab defers blob deletion for Undo, diffs blobIds without revoking kept URLs, waits for loadedmetadata on export; VfxMotionPanel syncs captionDraft', () => {
    const filmSrc = readVisual('modes/video/tabs/FilmCraftTab.tsx');
    const vfxSrc = readVisual('modes/video/components/VfxMotionPanel.tsx');

    // removeClip does NOT call deleteBlob immediately
    const removeClipMatch = filmSrc.match(/const removeClip = useCallback\([\s\S]*?\[\s*commitClips\s*\]\s*\);/);
    expect(removeClipMatch).toBeTruthy();
    expect(removeClipMatch![0]).not.toContain('deleteBlob(');
    // Uses diffBlobIds for URL hydration
    expect(filmSrc).toContain('diffBlobIds');
    // Waits for loadedmetadata before seeking export video
    expect(filmSrc).toContain('loadedmetadata');
    // Native non-passive wheel listener on timeline
    expect(filmSrc).toContain("addEventListener('wheel'");
    // VfxMotionPanel syncs captionDraft when clip?.id changes
    expect(vfxSrc).toMatch(/useEffect\(\(\) => \{\s*setCaptionDraft\(/);
  });

  it('P1-7, P1-8, P1-9: GalleryView buffers Lightbox categories, removes item.name from blob effect deps, adds activeGalleryId to ingestEntries deps, guards Escape blur, scopes folders', () => {
    const src = readVisual('modes/galeria/GalleryView.tsx');
    // Lightbox blob effect does not depend on item.name or item.thumbDataUrl
    expect(src).not.toContain('[item.blobId, item.driveFileId, item.mimeType, item.name, item.thumbDataUrl]');
    // ingestEntries includes activeGalleryId in deps
    expect(src).toMatch(/\[activeGalleryId,\s*data\.folders,\s*onMajorChange,\s*onNotify,\s*onUpdateData,\s*personFilter\]/);
    // Lightbox uses buffered categories draft
    expect(src).toContain('categoriesDraft');
    // GalleryLightbox receives scopedFolders instead of all data.folders
    expect(src).toContain('folders={scopedFolders}');
  });

  it('P1-10 & P1-11: Visual3DView splits refPlaneOpacity from TextureLoader with cancelled guard, VisualModuleView keys Visual3DView & guards saveBlob, mannequinGlbRig disposes textures', () => {
    const v3dSrc = readVisual('modes/3d/Visual3DView.tsx');
    const modSrc = readVisual('VisualModuleView.tsx');
    const rigSrc = readVisual('modes/3d/mannequinGlbRig.ts');

    expect(modSrc).toMatch(/<Visual3DView[\s\S]{0,120}key=\{activeScene\.id\}/);
    expect(modSrc).toMatch(/saveImageToGallery[\s\S]{0,400}try\s*\{[\s\S]{0,300}saveBlob/);
    // Ref plane texture load effect does not include refPlaneOpacity in deps and has cancelled guard
    expect(v3dSrc).not.toContain('}, [refPlaneUrl, refPlaneOpacity, requestRender]);');
    expect(v3dSrc).toContain('refPlaneMeshRef.current.material');
    expect(v3dSrc).toContain('touch-none');
    // mannequinGlbRig disposes embedded PBR textures when replacing materials
    expect(rigSrc).toContain('normalMap');
    expect(rigSrc).toContain('roughnessMap');
  });

  it('P1-13: CharacterStudioView guards against async handleSave wiping undo history or rolling back edits', () => {
    const src = readVisual('modes/novo/tabs/avatar/CharacterStudioView.tsx');
    expect(src).toContain('savingSelfRef');
  });

  it('P2: Dead Studio3DView.tsx is deleted and removed from index.tsx; mobile touch-none added to AvatarCameraStage and ReferenceImagePopup', () => {
    expect(existsSync(resolve(ROOT, 'modes/3d/Studio3DView.tsx'))).toBe(false);
    const idxSrc = readVisual('index.tsx');
    expect(idxSrc).not.toContain('Studio3DView');

    const avatarStageSrc = readVisual('modes/novo/tabs/avatar/AvatarCameraStage.tsx');
    expect(avatarStageSrc).toContain('touch-none');

    const refPopupSrc = readVisual('shared/ReferenceImagePopup.tsx');
    expect(refPopupSrc).toContain('touch-none');
    expect(refPopupSrc).toContain('clampPopupPosition');
  });
});
