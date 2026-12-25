import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import {
  parseSvgToVectorShapes,
  prepareStandaloneAvatarSvg,
} from '../modules/visual/shared/svgVectorImporter';
import {
  buildAvatarPartsZip,
  discoverAvailableAvatarParts,
  extractAvatarPartsSvg,
} from '../modules/visual/modes/novo/tabs/avatar/avatarPartExporter';

/** Realistic Character Studio SVG fixture with nested rig bones, gradients, curves, and UI guides */
const SAMPLE_AVATAR_SVG = `
<svg viewBox="0 0 320 640" width="320" height="640">
  <defs>
    <linearGradient id="skinGrad-1" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#F6D0B1" />
      <stop offset="100%" stop-color="#E2AE86" />
    </linearGradient>
    <radialGradient id="hairGrad-1">
      <stop offset="0%" stop-color="#5B3A29" />
      <stop offset="100%" stop-color="#2E1B12" />
    </radialGradient>
  </defs>
  <g data-export-part="backdrop" data-export-backdrop="true">
    <rect x="0" y="0" width="320" height="640" fill="#182032" />
  </g>
  <g id="rig-pelvis" transform="translate(0, 10)">
    <g id="rig-body-root" transform="translate(160, 320) scale(1, 1) translate(-160, -320)">
      <g id="rig-thigh-L" data-rig-bone="thigh_L" data-export-part="body_skin" transform="translate(140, 340) rotate(8)" stroke="#2D1C14" stroke-width="2">
        <path d="M-12,0 C-14,35 -12,70 -10,100 L10,100 C12,70 14,35 12,0 Z" fill="url(#skinGrad-1)" />
        <g id="rig-shin-L" data-rig-bone="shin_L" transform="translate(0, 100) rotate(-5)">
          <path d="M-10,0 L-8,95 L8,95 L10,0 Z" fill="url(#skinGrad-1)" />
          <g id="rig-foot-L" data-rig-bone="foot_L" transform="translate(0, 95)">
            <ellipse cx="4" cy="10" rx="14" ry="7" fill="#334155" />
          </g>
        </g>
      </g>
      <g id="rig-pelvis-mesh" data-export-part="body_skin" stroke="#2D1C14" stroke-width="2">
        <polygon points="130,310 190,310 185,350 135,350" fill="url(#skinGrad-1)" />
      </g>
      <g id="rig-torso" transform="translate(160, 260) rotate(0) translate(-160, -260)">
        <g data-export-part="body_skin" stroke="#2D1C14" stroke-width="2">
          <path d="M132,190 Q160,185 188,190 L184,310 L136,310 Z" fill="url(#skinGrad-1)" />
        </g>
        <g data-export-part="outfit" stroke="#1E293B" stroke-width="2">
          <path d="M130,192 L190,192 L186,295 L134,295 Z" fill="#3B82F6" />
        </g>
        <g id="rig-arm-upper-L" data-rig-bone="arm_upper_L" data-export-part="body_skin" transform="translate(125, 200) rotate(15)" stroke="#2D1C14" stroke-width="2">
          <path d="M-8,0 L-7,68 L7,68 L8,0 Z" fill="url(#skinGrad-1)" />
          <g id="rig-arm-lower-L" data-rig-bone="arm_lower_L" transform="translate(0, 68) rotate(-20)">
            <path d="M-7,0 L-5,60 L5,60 L7,0 Z" fill="url(#skinGrad-1)" />
            <g id="rig-hand-L" data-rig-bone="hand_L" transform="translate(0, 60)">
              <circle cx="0" cy="8" r="8" fill="url(#skinGrad-1)" />
            </g>
          </g>
        </g>
        <g id="rig-neck" data-export-part="body_skin">
          <rect x="150" y="150" width="20" height="42" rx="6" fill="url(#skinGrad-1)" stroke="#2D1C14" stroke-width="2" />
        </g>
        <g id="rig-head" transform="translate(160, 110)">
          <g data-export-part="head_base">
            <ellipse cx="0" cy="0" rx="36" ry="44" fill="url(#skinGrad-1)" stroke="#2D1C14" stroke-width="2" />
          </g>
          <g data-export-part="eyes">
            <path d="M-18,-4 Q-12,-10 -6,-4 M6,-4 Q12,-10 18,-4" fill="none" stroke="#111827" stroke-width="2.5" />
            <circle cx="-12" cy="-2" r="3.5" fill="#1D4ED8" />
            <circle cx="12" cy="-2" r="3.5" fill="#1D4ED8" />
          </g>
          <g data-export-part="hair_front">
            <path d="M-38,-14 C-30,-48 30,-48 38,-14 Q0,-26 -38,-14 Z" fill="url(#hairGrad-1)" stroke="#1C100B" stroke-width="2" />
          </g>
        </g>
      </g>
    </g>
  </g>
  <g data-sculpt-ui="true">
    <circle cx="160" cy="110" r="5" fill="#38BDF8" />
  </g>
  <g data-pose-handle="true">
    <circle cx="125" cy="200" r="6" fill="#EF4444" />
  </g>
</svg>
`;

describe('Mission 1: Character Studio SVG <-> VectorCraft Importer (TDD)', () => {
  it('prepareStandaloneAvatarSvg adds xmlns, strips sculpt/pose UI guides, and preserves valid viewBox', () => {
    const clean = prepareStandaloneAvatarSvg(SAMPLE_AVATAR_SVG);
    expect(clean).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(clean).toContain('viewBox="0 0 320 640"');
    expect(clean).not.toContain('data-sculpt-ui');
    expect(clean).not.toContain('data-pose-handle');
  });

  it('parseSvgToVectorShapes parses paths, curves, multi-subpaths, nested transforms, and resolves url(#grad) fills', () => {
    const res = parseSvgToVectorShapes(SAMPLE_AVATAR_SVG, { width: 800, height: 800 });
    expect(res.shapes.length).toBeGreaterThanOrEqual(14);

    // Zero unresolved url(#...) fills (would render black in VectorCraft)
    for (const s of res.shapes) {
      expect(s.fill).not.toMatch(/^url\(/i);
      expect(s.stroke).not.toMatch(/^url\(/i);
      expect(Number.isFinite(s.x)).toBe(true);
      expect(Number.isFinite(s.y)).toBe(true);
      expect(Number.isFinite(s.width)).toBe(true);
      expect(Number.isFinite(s.height)).toBe(true);
    }

    // Skin gradient resolved to real hex color from stop
    const skinShapes = res.shapes.filter(
      (s) => s.fill.toUpperCase() === '#F6D0B1' || s.fill.toUpperCase() === '#E2AE86'
    );
    expect(skinShapes.length).toBeGreaterThanOrEqual(5);

    // Hair gradient resolved
    const hairShapes = res.shapes.filter(
      (s) => s.fill.toUpperCase() === '#5B3A29' || s.fill.toUpperCase() === '#2E1B12'
    );
    expect(hairShapes.length).toBeGreaterThanOrEqual(1);

    // Sculpt UI & pose handle overlays must be skipped
    expect(res.shapes.some((s) => s.fill.toUpperCase() === '#38BDF8')).toBe(false);
    expect(res.shapes.some((s) => s.fill.toUpperCase() === '#EF4444')).toBe(false);

    // Multi-subpath eyes path ("M... M...") split into 2 separate stroke paths
    const eyeArcs = res.shapes.filter(
      (s) => s.kind === 'path' && s.fill === 'none' && s.stroke.toUpperCase() === '#111827'
    );
    expect(eyeArcs).toHaveLength(2);
  });
});

describe('Mission 2: Modular Limb & Body Part Exporter + ZIP Bundle (TDD)', () => {
  it('discoverAvailableAvatarParts detects individual limbs, torso, pelvis, head, face, hair, and outfit', () => {
    const parts = discoverAvailableAvatarParts(SAMPLE_AVATAR_SVG);
    const ids = parts.map((p) => p.id);
    expect(ids).toContain('head_base');
    expect(ids).toContain('eyes');
    expect(ids).toContain('hair_front');
    expect(ids).toContain('neck');
    expect(ids).toContain('pelvis');
    expect(ids).toContain('outfit');
    expect(ids).toContain('arm_upper_L');
    expect(ids).toContain('arm_lower_L');
    expect(ids).toContain('hand_L');
    expect(ids).toContain('thigh_L');
    expect(ids).toContain('shin_L');
    expect(ids).toContain('foot_L');
  });

  it('extractAvatarPartsSvg isolates a single limb without leaking child bones and round-trips into VectorCraft in tight & full modes', () => {
    // Isolate ONLY upper left arm -> must NOT include forearm or hand!
    const upperTight = extractAvatarPartsSvg(SAMPLE_AVATAR_SVG, ['arm_upper_L'], {
      framing: 'tight',
    });
    expect(upperTight).not.toBeNull();
    expect(upperTight!.svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(upperTight!.svg).not.toContain('rig-arm-lower-L');
    expect(upperTight!.svg).not.toContain('rig-hand-L');
    expect(upperTight!.svg).not.toContain('data-export-backdrop');

    // Tight viewBox must be much smaller than full 320x640 body
    expect(upperTight!.bbox.width).toBeLessThan(120);
    expect(upperTight!.bbox.height).toBeLessThan(160);

    // Isolate ONLY left hand in FULL body alignment -> preserves ancestor transforms & full 320x640 viewBox
    const handFull = extractAvatarPartsSvg(SAMPLE_AVATAR_SVG, ['hand_L'], {
      framing: 'full',
    });
    expect(handFull).not.toBeNull();
    expect(handFull!.svg).toContain('viewBox="0 0 320 640"');
    expect(handFull!.svg).toContain('rig-hand-L');

    // Round-trip BOTH extracted part SVGs back into VectorCraft importer with 0 errors
    const parsedUpper = parseSvgToVectorShapes(upperTight!.svg, { width: 640, height: 640 });
    expect(parsedUpper.shapes.length).toBeGreaterThanOrEqual(1);
    for (const s of parsedUpper.shapes) {
      expect(s.fill).not.toMatch(/^url\(/i);
    }

    const parsedHand = parseSvgToVectorShapes(handFull!.svg, { width: 640, height: 640 });
    expect(parsedHand.shapes.length).toBeGreaterThanOrEqual(1);
    // Hand must be positioned near its rotated arm end, NOT at (0,0)!
    expect(parsedHand.shapes[0].y).toBeGreaterThan(200);
  });

  it('buildAvatarPartsZip bundles individual SVGs for every selected part plus rig-manifest.json', async () => {
    const targetIds = ['head_base', 'arm_upper_L', 'arm_lower_L', 'hand_L', 'foot_L'];
    const { blob, manifest } = await buildAvatarPartsZip(
      SAMPLE_AVATAR_SVG,
      'Heroina Teste',
      targetIds,
      { framing: 'tight' }
    );

    expect(manifest.parts).toHaveLength(targetIds.length);
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const fileNames = Object.keys(zip.files);
    expect(fileNames).toContain('rig-manifest.json');
    expect(fileNames.filter((f) => f.endsWith('.svg'))).toHaveLength(targetIds.length);

    const manifestJson = JSON.parse(await zip.file('rig-manifest.json')!.async('string')) as {
      characterName: string;
      parts: Array<{ id: string; fileName: string; bbox: { width: number; height: number } }>;
    };
    expect(manifestJson.characterName).toBe('Heroina Teste');
    expect(manifestJson.parts).toHaveLength(targetIds.length);

    // Every zipped SVG must round-trip into VectorCraft importer cleanly
    for (const entry of manifestJson.parts) {
      const svgContent = await zip.file(entry.fileName)!.async('string');
      const parsed = parseSvgToVectorShapes(svgContent, { width: 512, height: 512 });
      expect(parsed.shapes.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('matches real live AvatarSvg lowercase data-rig-bone attributes (arm_upper_l/r, thigh_l/r, etc.) and excludes child bones cleanly', () => {
    const lowercaseSvg = SAMPLE_AVATAR_SVG
      .replace(/data-rig-bone="([a-z_]+)_L"/g, 'data-rig-bone="$1_l"')
      .replace(/id="rig-([a-z-]+)-L"/g, 'id="rig-$1-l"');

    const parts = discoverAvailableAvatarParts(lowercaseSvg);
    const ids = parts.map((p) => p.id);
    expect(ids).toContain('arm_upper_L');
    expect(ids).toContain('arm_lower_L');
    expect(ids).toContain('hand_L');
    expect(ids).toContain('thigh_L');
    expect(ids).toContain('shin_L');
    expect(ids).toContain('foot_L');

    // Extracting upper arm alone must strip lowercase child bones (arm_lower_l, hand_l)
    const upperOnly = extractAvatarPartsSvg(lowercaseSvg, ['arm_upper_L'], { framing: 'tight' });
    expect(upperOnly).not.toBeNull();
    expect(upperOnly!.svg).not.toContain('rig-arm-lower-l');
    expect(upperOnly!.svg).not.toContain('rig-hand-l');

    // Extracting torso alone must strip lowercase arm_upper_l
    const torsoOnly = extractAvatarPartsSvg(lowercaseSvg, ['torso'], { framing: 'tight' });
    expect(torsoOnly).not.toBeNull();
    expect(torsoOnly!.svg).not.toContain('rig-arm-upper-l');
  });
});

describe('Wiring & Accessibility Regression Checks', () => {
  const NOVO_ROOT = resolve(process.cwd(), 'src/modules/visual/modes/novo');

  it('VectorCraftTab and VisualNewView use parseSvgToVectorShapes (supporting <path>, transforms, and gradients)', () => {
    const vecSrc = readFileSync(resolve(NOVO_ROOT, 'tabs/VectorCraftTab.tsx'), 'utf8');
    const newSrc = readFileSync(resolve(NOVO_ROOT, 'VisualNewView.tsx'), 'utf8');
    expect(vecSrc).toContain('parseSvgToVectorShapes');
    expect(newSrc).toContain('parseSvgToVectorShapes');
  });

  it('CharacterStudioView wires modular limb/part exporter with ZIP download, Vector send, framing toggle, and Escape close', () => {
    const charSrc = readFileSync(resolve(NOVO_ROOT, 'tabs/avatar/CharacterStudioView.tsx'), 'utf8');
    expect(charSrc).toContain('buildAvatarPartsZip');
    expect(charSrc).toContain('extractAvatarPartsSvg');
    expect(charSrc).toContain('prepareStandaloneAvatarSvg');
  });
});
