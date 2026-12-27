import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createDefaultGachaNebulaConfig,
  deriveDarkOutline,
  deriveLightTint,
  GACHA_NEBULA_PRESETS,
  normalizeGachaNebulaConfig,
  randomizeGachaNebulaConfig,
} from '../shared/utils/gachaNebulaTypes';
import { normalizeAvatarConfig } from '../shared/utils/avatarCatalog';

const ASSET_ROOT = resolve(process.cwd(), 'public/assets/gacha-nebula');

describe('Gacha Nebula Character Creator — Data & Asset Integrity', () => {
  it('extracted manifest.json, poses.json, and all 52 part banks exist and are valid JSON', () => {
    const manifestPath = resolve(ASSET_ROOT, 'manifest.json');
    const posesPath = resolve(ASSET_ROOT, 'poses.json');
    expect(existsSync(manifestPath)).toBe(true);
    expect(existsSync(posesPath)).toBe(true);

    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      version: string;
      poseCount: number;
      baseSkin: Record<string, unknown[]>;
      categories: Record<string, { count: number; activeCount: number }>;
    };
    expect(manifest.poseCount).toBeGreaterThanOrEqual(630);
    expect(Object.keys(manifest.categories).length).toBeGreaterThanOrEqual(50);
    expect(manifest.baseSkin.body.length).toBeGreaterThan(0);

    const poses = JSON.parse(readFileSync(posesPath, 'utf8')) as unknown[];
    expect(poses.length).toBe(manifest.poseCount);

    for (const catKey of Object.keys(manifest.categories)) {
      const partPath = resolve(ASSET_ROOT, 'parts', `${catKey}.json`);
      expect(existsSync(partPath), `Missing part JSON: ${catKey}.json`).toBe(true);
    }
  });

  it('normalizes partial GachaNebulaConfig cleanly without losing nested color slots', () => {
    const norm = normalizeGachaNebulaConfig({
      frontHair: 300,
      hairColors: { c1: '#ff0055', c2: '#550022', c3: '#ff88aa' },
    });
    expect(norm.version).toBe(1);
    expect(norm.frontHair).toBe(300);
    expect(norm.hairColors.c1).toBe('#ff0055');
    expect(norm.hairColors.c5).toBeTruthy();
    expect(norm.shirt).toBeGreaterThan(0);
  });

  it('normalizeAvatarConfig preserves gachaNebula while keeping legacy configs untouched', () => {
    const legacy = normalizeAvatarConfig({ hairColor: '#222222' });
    expect(legacy.gachaNebula).toBeUndefined();

    const withGacha = normalizeAvatarConfig({
      gachaNebula: { ...createDefaultGachaNebulaConfig(), poseIndex: 15 },
    });
    expect(withGacha.gachaNebula?.poseIndex).toBe(15);
  });

  it('randomizeGachaNebulaConfig respects category locks and derives valid outlines', () => {
    const base = createDefaultGachaNebulaConfig();
    const rolled = randomizeGachaNebulaConfig(
      base,
      { frontHair: 425, eyeLeft: 210, shirt: 324, poses: 631 },
      { hair: true, colors: true, pose: true }
    );
    expect(rolled.frontHair).toBe(base.frontHair);
    expect(rolled.hairColors).toEqual(base.hairColors);
    expect(rolled.poseIndex).toBe(base.poseIndex);
    expect(deriveDarkOutline('#804020')).toMatch(/^#[0-9a-f]{6}$/);
    expect(deriveLightTint('#804020')).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('curated presets all normalize cleanly with valid swatches', () => {
    expect(GACHA_NEBULA_PRESETS.length).toBeGreaterThanOrEqual(6);
    for (const preset of GACHA_NEBULA_PRESETS) {
      expect(preset.swatch).toMatch(/^#[0-9a-f]{6}$/i);
      const merged = normalizeGachaNebulaConfig(preset.patch);
      expect(merged.version).toBe(1);
    }
  });
});
