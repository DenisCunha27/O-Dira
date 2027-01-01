import { normalizeHue } from './hueCache';
import type {
  BackLayerStyle,
  CharacterLayerRecipe,
  DetailLayerStyle,
  EarsLayerStyle,
  GlassesLayerStyle,
  HatLayerStyle,
  NeckLayerStyle,
} from './types';

export const DEFAULT_CHARACTER_RECIPE: CharacterLayerRecipe = {
  enabled: false,
  skinTone: 0,
  eyesStyle: 1,
  eyesHue: 0,
  eyebrowsStyle: 1,
  mouthStyle: 1,
  hairStyle: 1,
  frontHairStyle: 1,
  rearHairStyle: 1,
  hairHue: 0,
  rearHairHue: 0,
  clothingStyle: 1,
  clothingHue: 0,
  topStyle: 0,
  topHue: 0,
  bottomStyle: 0,
  bottomHue: 0,
  shoesStyle: 0,
  shoesHue: 0,
  glassesStyle: 'none',
  glassesHue: 0,
  hatStyle: 'none',
  hatHue: 0,
  earsStyle: 'none',
  earsHue: 0,
  neckStyle: 'none',
  neckHue: 0,
  backStyle: 'none',
  backHue: 0,
  detailStyle: 'none',
  detailHue: 0,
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
  { id: 6, swatch: '#b9f3d8', filter: 'hue-rotate(115deg) saturate(0.88) brightness(1.04)' },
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

/**
 * Normaliza receitas legadas (v4) para o schema modular completo da Fase 5A/5B.
 */
export function normalizeRecipe(r: CharacterLayerRecipe): Required<
  Pick<
    CharacterLayerRecipe,
    | 'enabled'
    | 'skinTone'
    | 'eyesStyle'
    | 'eyesHue'
    | 'eyebrowsStyle'
    | 'mouthStyle'
    | 'hairStyle'
    | 'frontHairStyle'
    | 'rearHairStyle'
    | 'hairHue'
    | 'rearHairHue'
    | 'clothingStyle'
    | 'clothingHue'
    | 'topStyle'
    | 'topHue'
    | 'bottomStyle'
    | 'bottomHue'
    | 'shoesStyle'
    | 'shoesHue'
    | 'glassesStyle'
    | 'glassesHue'
    | 'hatStyle'
    | 'hatHue'
    | 'earsStyle'
    | 'earsHue'
    | 'neckStyle'
    | 'neckHue'
    | 'backStyle'
    | 'backHue'
    | 'detailStyle'
    | 'detailHue'
    | 'accessory'
    | 'accessoryHue'
  >
> {
  const legacyAcc = r.accessory ?? 'none';
  const legacyHue = r.accessoryHue ?? 0;
  const glassesStyle: GlassesLayerStyle =
    r.glassesStyle ??
    (legacyAcc === 'glasses1' || legacyAcc === 'glasses2' ? legacyAcc : 'none');
  const hatStyle: HatLayerStyle =
    r.hatStyle ?? (legacyAcc === 'ribbon' || legacyAcc === 'flower' ? legacyAcc : 'none');
  const earsStyle: EarsLayerStyle =
    r.earsStyle ?? (legacyAcc === 'ears' ? 'ears1' : 'none');

  const frontHair = r.frontHairStyle ?? r.hairStyle;
  const rearHair = r.rearHairStyle !== undefined ? r.rearHairStyle : r.hairStyle;

  return {
    enabled: r.enabled,
    skinTone: Math.max(0, Math.min(SKIN_TONE_PRESETS.length - 1, r.skinTone)),
    eyesStyle: r.eyesStyle,
    eyesHue: normalizeHue(r.eyesHue),
    eyebrowsStyle: r.eyebrowsStyle ?? 1,
    mouthStyle: r.mouthStyle,
    hairStyle: frontHair,
    frontHairStyle: frontHair,
    rearHairStyle: rearHair,
    hairHue: normalizeHue(r.hairHue),
    rearHairHue: normalizeHue(r.rearHairHue ?? r.hairHue),
    clothingStyle: r.clothingStyle,
    clothingHue: normalizeHue(r.clothingHue),
    topStyle: r.topStyle ?? 0,
    topHue: normalizeHue(r.topHue),
    bottomStyle: r.bottomStyle ?? 0,
    bottomHue: normalizeHue(r.bottomHue),
    shoesStyle: r.shoesStyle ?? 0,
    shoesHue: normalizeHue(r.shoesHue),
    glassesStyle,
    glassesHue: normalizeHue(r.glassesHue ?? legacyHue),
    hatStyle,
    hatHue: normalizeHue(r.hatHue ?? legacyHue),
    earsStyle,
    earsHue: normalizeHue(r.earsHue ?? legacyHue),
    neckStyle: r.neckStyle ?? 'none',
    neckHue: normalizeHue(r.neckHue),
    backStyle: r.backStyle ?? 'none',
    backHue: normalizeHue(r.backHue),
    detailStyle: r.detailStyle ?? 'none',
    detailHue: normalizeHue(r.detailHue),
    accessory: legacyAcc,
    accessoryHue: normalizeHue(legacyHue),
  };
}

export function serializeRecipeKey(raw: CharacterLayerRecipe): string {
  const r = normalizeRecipe(raw);
  return [
    r.skinTone,
    r.eyesStyle,
    r.eyesHue,
    r.eyebrowsStyle,
    r.mouthStyle,
    r.frontHairStyle,
    r.rearHairStyle,
    r.hairHue,
    r.rearHairHue,
    r.clothingStyle,
    r.clothingHue,
    r.topStyle,
    r.topHue,
    r.bottomStyle,
    r.bottomHue,
    r.shoesStyle,
    r.shoesHue,
    r.glassesStyle,
    r.glassesHue,
    r.hatStyle,
    r.hatHue,
    r.earsStyle,
    r.earsHue,
    r.neckStyle,
    r.neckHue,
    r.backStyle,
    r.backHue,
    r.detailStyle,
    r.detailHue,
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

function hueFilter(hue: number): string {
  const norm = normalizeHue(hue);
  return norm ? `hue-rotate(${norm}deg)` : 'none';
}

function resolveTvGlassesPath(style: GlassesLayerStyle): string | null {
  switch (style) {
    case 'glasses1':
      return '/assets/quime/generator/tv/TV_Glasses_p01.png';
    case 'glasses2':
      return '/assets/quime/generator/tv/TV_Glasses_p02.png';
    case 'glasses3':
      return '/assets/quime/generator/tv/TV_Glasses_p03.png';
    case 'glasses4':
      return '/assets/quime/generator/tv/TV_Glasses_p04.png';
    default:
      return null;
  }
}

function resolveTvHatPath(style: HatLayerStyle): string | null {
  switch (style) {
    case 'ribbon':
      return '/assets/quime/generator/tv/TV_AccA_p01.png';
    case 'tiara':
      return '/assets/quime/generator/tv/TV_AccA_p02.png';
    case 'headband':
      return '/assets/quime/generator/tv/TV_AccA_p03.png';
    case 'flower':
      return '/assets/quime/generator/tv/TV_AccA_p04.png';
    case 'beret':
      return '/assets/quime/generator/tv/TV_AccB_p01.png';
    case 'witch':
      return '/assets/quime/generator/tv/TV_AccB_p02.png';
    case 'cap':
      return '/assets/quime/generator/tv/TV_AccB_p03.png';
    case 'crown':
      return '/assets/quime/generator/tv/TV_AccB_p04.png';
    default:
      return null;
  }
}

function resolveTvEarsPath(style: EarsLayerStyle): string | null {
  switch (style) {
    case 'ears1':
      return '/assets/quime/generator/tv/TV_BeastEars_p01.png';
    case 'ears2':
      return '/assets/quime/generator/tv/TV_BeastEars_p02.png';
    case 'ears3':
      return '/assets/quime/generator/tv/TV_BeastEars_p03.png';
    default:
      return null;
  }
}

function resolveTvBackPath(style: BackLayerStyle): string | null {
  switch (style) {
    case 'cloak1':
      return '/assets/quime/generator/tv/TV_Cloak1_p01.png';
    case 'cloak2':
      return '/assets/quime/generator/tv/TV_Cloak2_p01.png';
    case 'wing1':
      return '/assets/quime/generator/tv/TV_Wing1_p01.png';
    case 'wing2':
      return '/assets/quime/generator/tv/TV_Wing2_p01.png';
    default:
      return null;
  }
}

function resolveTvDetailPath(style: DetailLayerStyle): string | null {
  switch (style) {
    case 'mark1':
      return '/assets/quime/generator/tv/TV_FacialMark_p01.png';
    case 'mark2':
      return '/assets/quime/generator/tv/TV_FacialMark_p02.png';
    default:
      return null;
  }
}

function resolveFaceClothingPaths(style: CharacterLayerRecipe['clothingStyle']): string[] {
  const base = '/assets/quime/generator/face';
  switch (style) {
    case 0:
      return [];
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
      return [`${base}/FG_Clothing2_p04_c2.png`, `${base}/FG_Clothing2_p04_c1_m007.png`];
    case 5:
      return [
        `${base}/FG_Clothing2_p05_c4_m008.png`,
        `${base}/FG_Clothing2_p05_c3.png`,
        `${base}/FG_Clothing2_p05_c2_m007.png`,
      ];
    case 6:
      return [
        `${base}/FG_Clothing2_p06_c4.png`,
        `${base}/FG_Clothing2_p06_c3_m008.png`,
        `${base}/FG_Clothing2_p06_c2_m007.png`,
        `${base}/FG_Clothing2_p06_c1.png`,
      ];
    case 7:
      return [
        `${base}/FG_Clothing2_p07_c3_m008.png`,
        `${base}/FG_Clothing2_p07_c2.png`,
        `${base}/FG_Clothing2_p07_c1_m007.png`,
      ];
    case 8:
      return [`${base}/FG_Clothing2_p08_c2_m008.png`];
  }
}

function resolveFaceGlassesPaths(style: GlassesLayerStyle): string[] {
  const base = '/assets/quime/generator/face';
  switch (style) {
    case 'glasses1':
      return [`${base}/FG_Glasses_p01_c1_m020.png`];
    case 'glasses2':
      return [`${base}/FG_Glasses_p02_c1_m020.png`];
    case 'glasses3':
      return [`${base}/FG_Glasses_p03_c2.png`, `${base}/FG_Glasses_p03_c1_m020.png`];
    case 'glasses4':
      return [
        `${base}/FG_Glasses_p04_c3.png`,
        `${base}/FG_Glasses_p04_c2_m021.png`,
        `${base}/FG_Glasses_p04_c1_m020.png`,
      ];
    default:
      return [];
  }
}

function resolveFaceHatPaths(style: HatLayerStyle): string[] {
  const base = '/assets/quime/generator/face';
  switch (style) {
    case 'ribbon':
      return [`${base}/FG_AccA_p01_c2_m013.png`, `${base}/FG_AccA_p01_c1.png`];
    case 'tiara':
      return [`${base}/FG_AccA_p02_c1_m013.png`];
    case 'headband':
      return [`${base}/FG_AccA_p03_c1_m013.png`];
    case 'flower':
      return [`${base}/FG_AccA_p04_c1_m013.png`];
    case 'beret':
      return [`${base}/FG_AccB_p01_c1_m016.png`];
    case 'witch':
      return [
        `${base}/FG_AccB_p02_c3_m016.png`,
        `${base}/FG_AccB_p02_c2_m017.png`,
        `${base}/FG_AccB_p02_c1_m018.png`,
      ];
    case 'cap':
      return [
        `${base}/FG_AccB_p03_c3_m016.png`,
        `${base}/FG_AccB_p03_c2_m018.png`,
        `${base}/FG_AccB_p03_c1_m017.png`,
      ];
    case 'crown':
      return [`${base}/FG_AccB_p04_c2.png`, `${base}/FG_AccB_p04_c1_m016.png`];
    default:
      return [];
  }
}

function resolveFaceEarsPaths(style: EarsLayerStyle): string[] {
  const base = '/assets/quime/generator/face';
  switch (style) {
    case 'ears1':
      return [`${base}/FG_BeastEars_p01_c2.png`, `${base}/FG_BeastEars_p01_c1_m006.png`];
    case 'ears2':
      return [`${base}/FG_BeastEars_p02_c2_m006.png`, `${base}/FG_BeastEars_p02_c1.png`];
    case 'ears3':
      return [`${base}/FG_BeastEars_p03_c2.png`, `${base}/FG_BeastEars_p03_c1_m006.png`];
    default:
      return [];
  }
}

function resolveFaceBackPaths(style: BackLayerStyle): string[] {
  const base = '/assets/quime/generator/face';
  switch (style) {
    case 'cloak1':
      return [`${base}/FG_Cloak1_p01_c1_m011.png`];
    case 'cloak2':
      return [`${base}/FG_Cloak1_p02_c1_m011.png`];
    default:
      return [];
  }
}

function resolveFaceDetailPaths(style: DetailLayerStyle): string[] {
  const base = '/assets/quime/generator/face';
  switch (style) {
    case 'mark1':
      return [`${base}/FG_FacialMark_p01_c1_m005.png`];
    case 'mark2':
      return [`${base}/FG_FacialMark_p02_c1_m005.png`];
    default:
      return [];
  }
}

function drawNeckOverlayOnFace(ctx: CanvasRenderingContext2D, style: NeckLayerStyle, hue: number): void {
  if (style === 'none') return;
  ctx.save();
  ctx.filter = hueFilter(hue);
  if (style === 'choker') {
    ctx.fillStyle = '#1f172a';
    ctx.fillRect(52, 114, 40, 6);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(70, 115, 4, 4);
  } else if (style === 'necklace') {
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(54, 116, 36, 3);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(69, 119, 6, 6);
  } else if (style === 'scarf') {
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(46, 110, 52, 12);
    ctx.fillStyle = '#fda4af';
    ctx.fillRect(46, 114, 52, 2);
  } else if (style === 'bowtie') {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(58, 113, 12, 9);
    ctx.fillRect(74, 113, 12, 9);
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(69, 115, 6, 5);
  }
  ctx.restore();
}

function drawBlushOverlayOnFace(ctx: CanvasRenderingContext2D, hue: number): void {
  ctx.save();
  ctx.filter = hueFilter(hue);
  ctx.fillStyle = 'rgba(251, 113, 133, 0.45)';
  ctx.fillRect(48, 86, 14, 6);
  ctx.fillRect(82, 86, 14, 6);
  ctx.restore();
}

export function getCachedWalkSheet(recipe: CharacterLayerRecipe): HTMLCanvasElement | undefined {
  return walkSheetCache.get(serializeRecipeKey(recipe));
}

/**
 * Compõe uma folha de caminhada 3×4 (144×192px) idêntica a um `$single.png` do RPG Maker MZ.
 */
export async function composeCharacterWalkSheet(
  rawRecipe: CharacterLayerRecipe
): Promise<HTMLCanvasElement> {
  const recipe = normalizeRecipe(rawRecipe);
  const key = serializeRecipeKey(recipe);
  const cached = walkSheetCache.get(key);
  if (cached) return cached;

  const tvBase = '/assets/quime/generator/tv';
  const backPath = resolveTvBackPath(recipe.backStyle);
  const glassesPath = resolveTvGlassesPath(recipe.glassesStyle);
  const hatPath = resolveTvHatPath(recipe.hatStyle);
  const earsPath = resolveTvEarsPath(recipe.earsStyle);
  const detailPath = resolveTvDetailPath(recipe.detailStyle);

  const [back, rearHair, body, clothing, frontHair, detail, glasses, ears, hat] =
    await Promise.all([
      backPath ? loadPartImage(backPath) : Promise.resolve(null),
      recipe.rearHairStyle > 0
        ? loadPartImage(`${tvBase}/TV_RearHair1_p${pad2(recipe.rearHairStyle)}.png`)
        : Promise.resolve(null),
      loadPartImage(`${tvBase}/TV_Body_p01.png`),
      recipe.clothingStyle > 0
        ? loadPartImage(`${tvBase}/TV_Clothing2_p${pad2(recipe.clothingStyle)}.png`)
        : Promise.resolve(null),
      loadPartImage(`${tvBase}/TV_FrontHair1_p${pad2(recipe.frontHairStyle)}.png`),
      detailPath ? loadPartImage(detailPath) : Promise.resolve(null),
      glassesPath ? loadPartImage(glassesPath) : Promise.resolve(null),
      earsPath ? loadPartImage(earsPath) : Promise.resolve(null),
      hatPath ? loadPartImage(hatPath) : Promise.resolve(null),
    ]);

  const canvas = document.createElement('canvas');
  canvas.width = 144;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    const skinFilter = SKIN_TONE_PRESETS[recipe.skinTone]?.filter ?? 'none';

    drawFilteredLayer(ctx, back, hueFilter(recipe.backHue));
    drawFilteredLayer(ctx, rearHair, hueFilter(recipe.rearHairHue));
    drawFilteredLayer(ctx, body, skinFilter);
    drawFilteredLayer(ctx, clothing, hueFilter(recipe.clothingHue));
    drawFilteredLayer(ctx, frontHair, hueFilter(recipe.hairHue));
    drawFilteredLayer(ctx, detail, hueFilter(recipe.detailHue));
    drawFilteredLayer(ctx, glasses, hueFilter(recipe.glassesHue));
    drawFilteredLayer(ctx, ears, hueFilter(recipe.earsHue));
    drawFilteredLayer(ctx, hat, hueFilter(recipe.hatHue));
  }

  if (walkSheetCache.size >= 48) {
    const first = walkSheetCache.keys().next().value;
    if (first !== undefined) walkSheetCache.delete(first);
  }
  walkSheetCache.set(key, canvas);
  return canvas;
}

/**
 * Compõe o retrato 144×144px em camadas para a Caixa de Diálogo e Guarda-Roupas.
 */
export async function composeCharacterFaceCanvas(
  rawRecipe: CharacterLayerRecipe
): Promise<HTMLCanvasElement> {
  const recipe = normalizeRecipe(rawRecipe);
  const key = serializeRecipeKey(recipe);
  const cached = faceCanvasCache.get(key);
  if (cached) return cached;

  const fgBase = '/assets/quime/generator/face';
  const clothingPaths = resolveFaceClothingPaths(recipe.clothingStyle);
  const glassesPaths = resolveFaceGlassesPaths(recipe.glassesStyle);
  const hatPaths = resolveFaceHatPaths(recipe.hatStyle);
  const earsPaths = resolveFaceEarsPaths(recipe.earsStyle);
  const backPaths = resolveFaceBackPaths(recipe.backStyle);
  const detailPaths = resolveFaceDetailPaths(recipe.detailStyle);

  const frontHairPaths =
    recipe.frontHairStyle === 1
      ? [`${fgBase}/FG_FrontHair_p01_c2_m003.png`, `${fgBase}/FG_FrontHair_p01_c1_m004.png`]
      : [`${fgBase}/FG_FrontHair_p${pad2(recipe.frontHairStyle)}_c1_m003.png`];
  const mouthPaths =
    recipe.mouthStyle === 3
      ? [`${fgBase}/FG_Mouth_p03_c2.png`, `${fgBase}/FG_Mouth_p03_c1_m001.png`]
      : recipe.mouthStyle === 2
        ? [`${fgBase}/FG_Mouth_p02_c2.png`, `${fgBase}/FG_Mouth_p02_c1_m001.png`]
        : [`${fgBase}/FG_Mouth_p${pad2(recipe.mouthStyle)}_c1_m001.png`];

  const [
    backImgs,
    rearHair,
    body,
    nose,
    mouthImgs,
    eyeWhite,
    eyeIris,
    eyebrows,
    detailImgs,
    clothingImgs,
    frontHairImgs,
    glassesImgs,
    earsImgs,
    hatImgs,
  ] = await Promise.all([
    Promise.all(backPaths.map(loadPartImage)),
    recipe.rearHairStyle > 0
      ? loadPartImage(`${fgBase}/FG_RearHair1_p${pad2(recipe.rearHairStyle)}_c1_m003.png`)
      : Promise.resolve(null),
    loadPartImage(`${fgBase}/FG_Body_p01_c1_m001.png`),
    loadPartImage(`${fgBase}/FG_Nose_p01_c1_m001.png`),
    Promise.all(mouthPaths.map(loadPartImage)),
    loadPartImage(`${fgBase}/FG_Eyes_p${pad2(recipe.eyesStyle)}_c2.png`),
    loadPartImage(`${fgBase}/FG_Eyes_p${pad2(recipe.eyesStyle)}_c1_m002.png`),
    loadPartImage(`${fgBase}/FG_Eyebrows_p${pad2(recipe.eyebrowsStyle)}_c1_m003.png`),
    Promise.all(detailPaths.map(loadPartImage)),
    Promise.all(clothingPaths.map(loadPartImage)),
    Promise.all(frontHairPaths.map(loadPartImage)),
    Promise.all(glassesPaths.map(loadPartImage)),
    Promise.all(earsPaths.map(loadPartImage)),
    Promise.all(hatPaths.map(loadPartImage)),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = 144;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    const skinFilter = SKIN_TONE_PRESETS[recipe.skinTone]?.filter ?? 'none';

    for (const b of backImgs) drawFilteredLayer(ctx, b, hueFilter(recipe.backHue));
    drawFilteredLayer(ctx, rearHair, hueFilter(recipe.rearHairHue));
    drawFilteredLayer(ctx, body, skinFilter);
    drawFilteredLayer(ctx, nose, skinFilter);
    if (recipe.detailStyle === 'blush') {
      drawBlushOverlayOnFace(ctx, recipe.detailHue);
    } else {
      for (const d of detailImgs) drawFilteredLayer(ctx, d, hueFilter(recipe.detailHue));
    }
    for (const m of mouthImgs) drawFilteredLayer(ctx, m, 'none');
    drawFilteredLayer(ctx, eyeWhite, 'none');
    drawFilteredLayer(ctx, eyeIris, hueFilter(recipe.eyesHue));
    drawFilteredLayer(ctx, eyebrows, hueFilter(recipe.hairHue));
    for (const c of clothingImgs) drawFilteredLayer(ctx, c, hueFilter(recipe.clothingHue));
    drawNeckOverlayOnFace(ctx, recipe.neckStyle, recipe.neckHue);
    for (const fh of frontHairImgs) drawFilteredLayer(ctx, fh, hueFilter(recipe.hairHue));
    for (const g of glassesImgs) drawFilteredLayer(ctx, g, hueFilter(recipe.glassesHue));
    for (const e of earsImgs) drawFilteredLayer(ctx, e, hueFilter(recipe.earsHue));
    for (const h of hatImgs) drawFilteredLayer(ctx, h, hueFilter(recipe.hatHue));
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
  const hHue = pick(COLOR_SWATCH_HUES).hue;
  return {
    enabled: true,
    skinTone: Math.floor(Math.random() * SKIN_TONE_PRESETS.length),
    eyesStyle: pick([1, 2, 3, 4, 5, 6] as const),
    eyesHue: pick(COLOR_SWATCH_HUES).hue,
    eyebrowsStyle: pick([1, 2, 3, 4] as const),
    mouthStyle: pick([1, 2, 3, 4, 5] as const),
    hairStyle: pick([1, 2, 3, 4, 5, 6, 7, 8] as const),
    frontHairStyle: pick([1, 2, 3, 4, 5, 6, 7, 8] as const),
    rearHairStyle: pick([0, 1, 2, 3, 4, 5, 6, 7, 8] as const),
    hairHue: hHue,
    rearHairHue: hHue,
    clothingStyle: pick([1, 2, 3, 4, 5, 6, 7, 8] as const),
    clothingHue: pick(COLOR_SWATCH_HUES).hue,
    glassesStyle: pick(['none', 'none', 'glasses1', 'glasses2', 'glasses3', 'glasses4'] as const),
    glassesHue: pick(COLOR_SWATCH_HUES).hue,
    hatStyle: pick(['none', 'none', 'ribbon', 'flower', 'tiara', 'beret', 'witch', 'cap', 'crown'] as const),
    hatHue: pick(COLOR_SWATCH_HUES).hue,
    earsStyle: pick(['none', 'none', 'ears1', 'ears2', 'ears3'] as const),
    earsHue: hHue,
    neckStyle: pick(['none', 'none', 'choker', 'necklace', 'scarf', 'bowtie'] as const),
    neckHue: pick(COLOR_SWATCH_HUES).hue,
    backStyle: pick(['none', 'none', 'cloak1', 'cloak2', 'wing1', 'wing2'] as const),
    backHue: pick(COLOR_SWATCH_HUES).hue,
    detailStyle: pick(['none', 'none', 'blush', 'mark1', 'mark2'] as const),
    detailHue: pick(COLOR_SWATCH_HUES).hue,
    accessory: 'none',
    accessoryHue: 0,
  };
}
