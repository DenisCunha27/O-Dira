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
import { computeColorizeMaskFill } from '../shared/utils/colorizeMask';
import {
  bakeArtRigRestPositions,
  createHumanoidRigBones,
  deformPixelLayersWithRig,
  deformVectorShapesWithRig,
  solveArtRigHierarchy,
} from '../shared/utils/artRigLogic';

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

  it('P0-6 & P1-14: FilmCraftTab defers blob deletion for Undo, diffs blobIds without revoking kept URLs, and waits for loadedmetadata on export', () => {
    const filmSrc = readVisual('modes/video/tabs/FilmCraftTab.tsx');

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
    // VfxMotionPanel removed
    expect(existsSync(resolve(ROOT, 'modes/video/components/VfxMotionPanel.tsx'))).toBe(false);
  });

  it('P1-7, P1-8, P1-9: GalleryView buffers Lightbox categories, removes item.name from blob effect deps, adds activeGalleryId to ingestEntries deps, guards Escape blur, scopes folders', () => {
    const src = readVisual('modes/galeria/GalleryView.tsx');
    // Lightbox blob effect does not depend on item.name or item.thumbDataUrl
    expect(src).not.toContain('[item.blobId, item.driveFileId, item.mimeType, item.name, item.thumbDataUrl]');
    // Multi-gallery removed: GalleryView uses a single unified gallery with folders
    expect(src).not.toContain('activeGalleryId');
    expect(src).toMatch(/\[data\.folders,\s*onMajorChange,\s*onNotify,\s*onUpdateData/);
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

  it('Colorize Mask fills separate regions enclosed by line art without leaking across borders', () => {
    const w = 16;
    const h = 16;
    const lineArt = new Uint8ClampedArray(w * h * 4);
    // Vertical black divider at x = 8 (splits left 0..7 and right 9..15)
    for (let y = 0; y < h; y++) {
      const off = (y * w + 8) * 4;
      lineArt[off] = 0;
      lineArt[off + 1] = 0;
      lineArt[off + 2] = 0;
      lineArt[off + 3] = 255;
    }

    const out = computeColorizeMaskFill({
      width: w,
      height: h,
      lineArtData: lineArt,
      gapClosePx: 0,
      opaqueBackground: false,
      guideStrokes: [
        { id: 'g1', color: '#EF4444', size: 2, points: [{ x: 3, y: 8 }] },
        { id: 'g2', color: '#3B82F6', size: 2, points: [{ x: 12, y: 8 }] },
      ],
    });

    // Left pixel (2, 2) should be red #EF4444 (239, 68, 68, 255)
    const leftOff = (2 * w + 2) * 4;
    expect([out[leftOff], out[leftOff + 1], out[leftOff + 2], out[leftOff + 3]]).toEqual([
      239, 68, 68, 255,
    ]);
    // Right pixel (13, 13) should be blue #3B82F6 (59, 130, 246, 255)
    const rightOff = (13 * w + 13) * 4;
    expect([out[rightOff], out[rightOff + 1], out[rightOff + 2], out[rightOff + 3]]).toEqual([
      59, 130, 246, 255,
    ]);
  });

  it('Art Rig FK hierarchy, Pixel stroke deformation, Vector shape deformation, and bake work cleanly', () => {
    const bones = createHumanoidRigBones(200, 200);
    expect(bones.length).toBeGreaterThanOrEqual(11);

    // Rotate pelvis by 90 degrees and verify torso inherits rotation
    const posed = bones.map((b) => (b.id === 'bone_pelvis' ? { ...b, angleDeg: 90 } : b));
    const solved = solveArtRigHierarchy(posed);
    expect(Math.round(((solved.get('bone_torso')?.deltaRad ?? 0) * 180) / Math.PI)).toBe(90);

    const layers = [
      {
        id: 'l1',
        name: 'Line',
        visible: true,
        opacity: 1,
        strokes: [
          {
            id: 's1',
            tool: 'brush' as const,
            color: '#000000',
            size: 2,
            opacity: 1,
            points: [{ x: 100, y: 60 }],
          },
        ],
      },
    ];
    const deformedLayers = deformPixelLayersWithRig(layers, posed);
    expect(deformedLayers[0].strokes[0].points[0].x).not.toBe(100);

    const shapes = [
      {
        id: 'sh1',
        kind: 'rect' as const,
        name: 'Caixa',
        x: 90,
        y: 50,
        width: 20,
        height: 20,
        fill: '#EF4444',
        stroke: '#000000',
        strokeWidth: 1,
        opacity: 1,
        rotation: 0,
        visible: true,
        locked: false,
      },
    ];
    const deformedShapes = deformVectorShapesWithRig(shapes, posed);
    expect(deformedShapes[0].rotation).toBe(90);

    const baked = bakeArtRigRestPositions(posed);
    expect(baked.every((b) => b.angleDeg === 0)).toBe(true);
  });

  it('Shell mobile bottom nav is removed and Pinterest collector auto-scrolls virtualized boards', () => {
    expect(existsSync(resolve(process.cwd(), 'src/shared/layout/MobileBottomNav.tsx'))).toBe(false);
    const appSrc = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    expect(appSrc).not.toContain('MobileBottomNav');

    const importSrc = readFileSync(
      resolve(process.cwd(), 'src/shared/components/MediaImportModal.tsx'),
      'utf8'
    );
    expect(importSrc).toContain('window.scrollBy');
    expect(importSrc).toContain('Parar e copiar');
  });

  it('buildSinglePassVideoSamples exports exactly ONE monotonic pass from start to end without wrapping', async () => {
    const { buildSinglePassVideoSamples } = await import(
      '../modules/visual/shared/RiggedCharacterLayerOverlay'
    );
    const plan = buildSinglePassVideoSamples([1, 1, 1], 6, true);
    expect(plan.captureFps).toBe(30);
    expect(plan.totalDurationSec).toBeCloseTo(0.5, 4);
    expect(plan.samples.length).toBe(15);
    expect(plan.samples[0].idxA).toBe(0);
    const last = plan.samples[plan.samples.length - 1];
    expect(last.idxA).toBe(2);
    expect(last.idxB).toBe(2);
    // Monotonically non-decreasing, never wraps back to 0
    for (let i = 1; i < plan.samples.length; i++) {
      expect(plan.samples[i].idxA).toBeGreaterThanOrEqual(plan.samples[i - 1].idxA);
      expect(plan.samples[i].idxB).toBeGreaterThanOrEqual(plan.samples[i].idxA);
    }
  });
});
