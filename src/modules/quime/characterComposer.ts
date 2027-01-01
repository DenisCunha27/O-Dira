import { normalizeHue } from './hueCache';
import type { CharacterLayerRecipe } from './types';

export const DEFAULT_CHARACTER_RECIPE: CharacterLayerRecipe = {
  enabled: false,
  skinTone: 0,
  eyesStyle: 1,
  eyesHue: 0,
  mouthStyle: 1,
  hairStyle: 1,
  hairHue: 0,
  clothingStyle: 1,
  clothingHue: 0,
  accessory: 'none',
  accessoryHue: 0,
};

export const SKIN_TONE_PRESETS: ReadonlyArray<{
  id: number;
  swatch: string;
  filter: string;
}> = [
  { id: 0, swatch: '#fce0c8', filter: 'none' },
  { id: 1, swatch: '#f3c6a5', filter: 'brightness(0.95) saturate(1.08)' },
  { id: 2, swatch: '#dfa882', filter: 'brightness(0.86) saturate(1.14)' },
  { id: 3, swatch: '#bc815c', filter: 'brightness(0.73) saturate(1.18)' },
  { id: 4, swatch: '#8f5b3c', filter: 'brightness(0.58) saturate(1.18)' },
  { id: 5, swatch: '#623d28', filter: 'brightness(0.45) saturate(1.12)' },
];

export const COLOR_SWATCH_HUES: ReadonlyArray<{ hue: number; color: string }> = [
  { hue: 0, color: '#e5b887' },
  { hue: 35, color: '#eab308' },
  { hue: 95, color: '#4ade80' },
  { hue: 165, color: '#22d3ee' },
  { hue: 215, color: '#60a5fa' },
  { hue: 265, color: '#c084fc' },
  { hue: 315, color: '#f472b6' },
  { hue: 345, color: '#f87171' },
];

const rawImageCache = new Map<string, Promise<HTMLImageElement | null>>();
const walkSheetCache = new Map<string, HTMLCanvasElement>();
const faceCanvasCache = new Map<string, HTMLCanvasElement>();

function loadPartImage(path: string): Promise<HTMLImageElement | null> {
  const existing = rawImageCache.get(path);
  if (existing) return existing;
  const p = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = path;
  });
  rawImageCache.set(path, p);
  return p;
}

export function serializeRecipeKey(r: CharacterLayerRecipe): string {
  return [
    r.skinTone,
    r.eyesStyle,
    normalizeHue(r.eyesHue),
    r.mouthStyle,
    r.hairStyle,
    normalizeHue(r.hairHue),
    r.clothingStyle,
    normalizeHue(r.clothingHue),
    r.accessory,
    normalizeHue(r.accessoryHue),
  ].join('|');
}

function drawFilteredLayer(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  filter: string
): void {
  if (!img) return;
  ctx.save();
  ctx.filter = filter;
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function resolveTvAccessoryPath(acc: CharacterLayerRecipe['accessory']): string | null {
  switch (acc) {
    case 'glasses1':
      return '/assets/quime/generator/tv/TV_Glasses_p01.png';
    case 'glasses2':
      return '/assets/quime/generator/tv/TV_Glasses_p02.png';
    case 'ribbon':
      return '/assets/quime/generator/tv/TV_AccA_p01.png';
    case 'flower':
      return '/assets/quime/generator/tv/TV_AccA_p04.png';
    case 'ears':
      return '/assets/quime/generator/tv/TV_BeastEars_p01.png';
    default:
      return null;
  }
}

function resolveFaceClothingPaths(style: 1 | 2 | 3 | 4 | 5): string[] {
  const base = '/assets/quime/generator/face';
  switch (style) {
    case 1:
      return [
        `${base}/FG_Clothing2_p01_c4_m007.png`,
        `${base}/FG_Clothing2_p01_c3_m009.png`,
        `${base}/FG_Clothing2_p01_c2.png`,
        `${base}/FG_Clothing2_p01_c1_m008.png`,
      ];
    case 2:
      return [
        `${base}/FG_Clothing2_p02_c6_m008.png`,
        `${base}/FG_Clothing2_p02_c5_m009.png`,
        `${base}/FG_Clothing2_p02_c4.png`,
        `${base}/FG_Clothing2_p02_c3_m007.png`,
        `${base}/FG_Clothing2_p02_c2.png`,
        `${base}/FG_Clothing2_p02_c1_m010.png`,
      ];
    case 3:
      return [
        `${base}/FG_Clothing2_p03_c4_m007.png`,
        `${base}/FG_Clothing2_p03_c3_m008.png`,
        `${base}/FG_Clothing2_p03_c2_m010.png`,
      ];
    case 4:
      return [
        `${base}/FG_Clothing2_p04_c2.png`,
        `${base}/FG_Clothing2_p04_c1_m007.png`,
      ];
    case 5:
      return [
        `${base}/FG_Clothing2_p05_c4_m008.png`,
        `${base}/FG_Clothing2_p05_c3.png`,
        `${base}/FG_Clothing2_p05_c2_m007.png`,
      ];
  }
}

function resolveFaceAccessoryPaths(acc: CharacterLayerRecipe['accessory']): string[] {
  const base = '/assets/quime/generator/face';
  switch (acc) {
    case 'glasses1':
      return [`${base}/FG_Glasses_p01_c1_m020.png`];
    case 'glasses2':
      return [`${base}/FG_Glasses_p02_c1_m020.png`];
    case 'ribbon':
      return [`${base}/FG_AccA_p01_c2_m013.png`, `${base}/FG_AccA_p01_c1.png`];
    case 'flower':
      return [`${base}/FG_AccA_p04_c1_m013.png`];
    case 'ears':
      return [`${base}/FG_BeastEars_p01_c2.png`, `${base}/FG_BeastEars_p01_c1_m006.png`];
    default:
      return [];
  }
}

export function getCachedWalkSheet(recipe: CharacterLayerRecipe): HTMLCanvasElement | undefined {
  return walkSheetCache.get(serializeRecipeKey(recipe));
}

/**
 * Compõe uma folha de caminhada 3×4 (144×192px) idêntica a um `$single.png` do RPG Maker MZ.
 */
export async function composeCharacterWalkSheet(
  recipe: CharacterLayerRecipe
): Promise<HTMLCanvasElement> {
  const key = serializeRecipeKey(recipe);
  const cached = walkSheetCache.get(key);
  if (cached) return cached;

  const tvBase = '/assets/quime/generator/tv';
  const accPath = resolveTvAccessoryPath(recipe.accessory);

  const [rearHair, body, clothing, frontHair, acc] = await Promise.all([
    loadPartImage(`${tvBase}/TV_RearHair1_p${pad2(recipe.hairStyle)}.png`),
    loadPartImage(`${tvBase}/TV_Body_p01.png`),
    loadPartImage(`${tvBase}/TV_Clothing2_p${pad2(recipe.clothingStyle)}.png`),
    loadPartImage(`${tvBase}/TV_FrontHair1_p${pad2(recipe.hairStyle)}.png`),
    accPath ? loadPartImage(accPath) : Promise.resolve(null),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = 144;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    const skinFilter = SKIN_TONE_PRESETS[recipe.skinTone]?.filter ?? 'none';
    const hairFilter = recipe.hairHue ? `hue-rotate(${normalizeHue(recipe.hairHue)}deg)` : 'none';
    const clothFilter = recipe.clothingHue ? `hue-rotate(${normalizeHue(recipe.clothingHue)}deg)` : 'none';
    const accFilter = recipe.accessoryHue ? `hue-rotate(${normalizeHue(recipe.accessoryHue)}deg)` : 'none';

    drawFilteredLayer(ctx, rearHair, hairFilter);
    drawFilteredLayer(ctx, body, skinFilter);
    drawFilteredLayer(ctx, clothing, clothFilter);
    drawFilteredLayer(ctx, frontHair, hairFilter);
    drawFilteredLayer(ctx, acc, accFilter);
  }

  if (walkSheetCache.size >= 48) {
    const first = walkSheetCache.keys().next().value;
    if (first !== undefined) walkSheetCache.delete(first);
  }
  walkSheetCache.set(key, canvas);
  return canvas;
}

/**
 * Compõe o retrato 144×144px em camadas para a Caixa de Diálogo e Editor de Personagem.
 */
export async function composeCharacterFaceCanvas(
  recipe: CharacterLayerRecipe
): Promise<HTMLCanvasElement> {
  const key = serializeRecipeKey(recipe);
  const cached = faceCanvasCache.get(key);
  if (cached) return cached;

  const fgBase = '/assets/quime/generator/face';
  const clothingPaths = resolveFaceClothingPaths(recipe.clothingStyle);
  const accPaths = resolveFaceAccessoryPaths(recipe.accessory);
  const frontHairPaths =
    recipe.hairStyle === 1
      ? [`${fgBase}/FG_FrontHair_p01_c2_m003.png`, `${fgBase}/FG_FrontHair_p01_c1_m004.png`]
      : [`${fgBase}/FG_FrontHair_p${pad2(recipe.hairStyle)}_c1_m003.png`];
  const mouthPaths =
    recipe.mouthStyle === 3
      ? [`${fgBase}/FG_Mouth_p03_c2.png`, `${fgBase}/FG_Mouth_p03_c1_m001.png`]
      : [`${fgBase}/FG_Mouth_p${pad2(recipe.mouthStyle)}_c1_m001.png`];

  const [
    rearHair,
    body,
    nose,
    mouthImgs,
    eyeWhite,
    eyeIris,
    eyebrows,
    clothingImgs,
    frontHairImgs,
    accImgs,
  ] = await Promise.all([
    loadPartImage(`${fgBase}/FG_RearHair1_p${pad2(recipe.hairStyle)}_c1_m003.png`),
    loadPartImage(`${fgBase}/FG_Body_p01_c1_m001.png`),
    loadPartImage(`${fgBase}/FG_Nose_p01_c1_m001.png`),
    Promise.all(mouthPaths.map(loadPartImage)),
    loadPartImage(`${fgBase}/FG_Eyes_p${pad2(recipe.eyesStyle)}_c2.png`),
    loadPartImage(`${fgBase}/FG_Eyes_p${pad2(recipe.eyesStyle)}_c1_m002.png`),
    loadPartImage(`${fgBase}/FG_Eyebrows_p01_c1_m003.png`),
    Promise.all(clothingPaths.map(loadPartImage)),
    Promise.all(frontHairPaths.map(loadPartImage)),
    Promise.all(accPaths.map(loadPartImage)),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = 144;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    const skinFilter = SKIN_TONE_PRESETS[recipe.skinTone]?.filter ?? 'none';
    const hairFilter = recipe.hairHue ? `hue-rotate(${normalizeHue(recipe.hairHue)}deg)` : 'none';
    const eyeFilter = recipe.eyesHue ? `hue-rotate(${normalizeHue(recipe.eyesHue)}deg)` : 'none';
    const clothFilter = recipe.clothingHue ? `hue-rotate(${normalizeHue(recipe.clothingHue)}deg)` : 'none';
    const accFilter = recipe.accessoryHue ? `hue-rotate(${normalizeHue(recipe.accessoryHue)}deg)` : 'none';

    drawFilteredLayer(ctx, rearHair, hairFilter);
    drawFilteredLayer(ctx, body, skinFilter);
    drawFilteredLayer(ctx, nose, skinFilter);
    for (const m of mouthImgs) drawFilteredLayer(ctx, m, 'none');
    drawFilteredLayer(ctx, eyeWhite, 'none');
    drawFilteredLayer(ctx, eyeIris, eyeFilter);
    drawFilteredLayer(ctx, eyebrows, hairFilter);
    for (const c of clothingImgs) drawFilteredLayer(ctx, c, clothFilter);
    for (const fh of frontHairImgs) drawFilteredLayer(ctx, fh, hairFilter);
    for (const a of accImgs) drawFilteredLayer(ctx, a, accFilter);
  }

  if (faceCanvasCache.size >= 48) {
    const first = faceCanvasCache.keys().next().value;
    if (first !== undefined) faceCanvasCache.delete(first);
  }
  faceCanvasCache.set(key, canvas);
  return canvas;
}

export function createRandomCharacterRecipe(): CharacterLayerRecipe {
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
  return {
    enabled: true,
    skinTone: Math.floor(Math.random() * SKIN_TONE_PRESETS.length),
    eyesStyle: pick([1, 2, 3, 4] as const),
    eyesHue: pick(COLOR_SWATCH_HUES).hue,
    mouthStyle: pick([1, 3, 4] as const),
    hairStyle: pick([1, 2, 3, 4, 5] as const),
    hairHue: pick(COLOR_SWATCH_HUES).hue,
    clothingStyle: pick([1, 2, 3, 4, 5] as const),
    clothingHue: pick(COLOR_SWATCH_HUES).hue,
    accessory: pick(['none', 'none', 'glasses1', 'glasses2', 'ribbon', 'flower', 'ears'] as const),
    accessoryHue: pick(COLOR_SWATCH_HUES).hue,
  };
}
