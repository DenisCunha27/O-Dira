/**
 * Bidirectional Gacha Nebula / Gacha Club Character Code Converter.
 * Supports:
 * - Lossless O-Dirã `GN1:<base64>` character code
 * - Standard Gacha Nebula / Gacha Club Offline Export Code (`|` pipe-delimited string)
 * - Raw JSON character config
 * Strict TypeScript, zero `any`.
 */

import {
  createDefaultGachaNebulaConfig,
  deriveDarkOutline,
  makeSlotColors,
  normalizeGachaNebulaConfig,
  type GachaNebulaConfig,
} from './gachaNebulaTypes';

export type GachaCodeFormat = 'nebula_offline' | 'gn1' | 'json';

export interface GachaCodeImportResult {
  name?: string;
  config: GachaNebulaConfig;
  format: GachaCodeFormat;
}

function toBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function fromBase64Utf8(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function cleanHex(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const trimmed = raw.trim().replace(/^0x/i, '');
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toUpperCase();
  if (/^[0-9a-f]{6}$/i.test(trimmed)) return `#${trimmed.toUpperCase()}`;
  return fallback;
}

function parseIntSafe(raw: string | undefined, fallback: number, min = 0, max = 999): number {
  if (!raw) return fallback;
  const n = parseInt(raw.trim(), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function parseFloatSafe(raw: string | undefined, fallback: number, min = 0.25, max = 3): number {
  if (!raw) return fallback;
  const n = parseFloat(raw.trim());
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n * 100) / 100));
}

/**
 * Exports a GachaNebulaConfig into either:
 * - `'nebula_offline'`: Gacha Nebula / Gacha Club pipe-delimited offline character code
 * - `'gn1'`: Lossless O-Dirã `GN1:...` code preserving all adjustments, rigs, extras & inclusive settings
 */
export function exportGachaNebulaCode(
  config: GachaNebulaConfig,
  name = 'Personagem',
  format: 'nebula_offline' | 'gn1' = 'nebula_offline'
): string {
  const g = normalizeGachaNebulaConfig(config);
  if (format === 'gn1') {
    const payload = JSON.stringify({ v: 1, name, g });
    return `GN1:${toBase64Utf8(payload)}`;
  }

  // Standard Gacha Nebula / Gacha Club Offline Export layout (pipe-delimited)
  const fields: string[] = [
    name.replace(/\|/g, ' ').trim() || 'Personagem', // 0: Name
    '1', // 1: Version/Preset flag
    '1', // 2: Slot
    String(g.poseIndex), // 3: Pose
    String(g.flipX ? 1 : 0), // 4: Flip
    String(g.headShape), // 5: Head shape
    String(Math.round(g.bodyScale * 10)), // 6: Height/Body scale
    String(Math.round(g.headScale * 10)), // 7: Head scale
    g.skinColor, // 8: Skin color
    g.skinOutline, // 9: Skin outline
    String(g.frontHair), // 10: Front hair
    String(g.rearHair), // 11: Rear hair
    String(g.backHair), // 12: Back hair
    String(g.ponytail), // 13: Ponytail
    String(g.sideHairLeft), // 14: Side hair
    String(g.ahoge), // 15: Ahoge
    g.hairColors.c1, // 16: Hair base
    g.hairColors.c2, // 17: Hair outline
    g.hairColors.c3, // 18: Hair highlight
    g.hairColors.c5 ?? g.hairColors.c3, // 19: Hair fade
    String(g.eyeLeft), // 20: Eye L
    String(g.eyeRight), // 21: Eye R
    g.eyeLeftColors.c1, // 22: Eye L color
    g.eyeRightColors.c1, // 23: Eye R color
    String(g.pupilLeft), // 24: Pupil L
    String(g.pupilRight), // 25: Pupil R
    g.pupilLeftColors.c1, // 26: Pupil L color
    g.pupilRightColors.c1, // 27: Pupil R color
    String(g.eyebrowLeft), // 28: Eyebrow L
    String(g.eyebrowRight), // 29: Eyebrow R
    g.eyebrowColors.c1, // 30: Eyebrow color
    String(g.mouth), // 31: Mouth
    g.mouthColors.c1, // 32: Mouth color
    String(g.nose), // 33: Nose
    String(g.blush), // 34: Blush
    g.blushColor, // 35: Blush color
    String(g.earLeft), // 36: Ear L
    String(g.earRight), // 37: Ear R
    String(g.hat), // 38: Hat
    g.hatColors.c1, // 39: Hat c1
    g.hatColors.c2, // 40: Hat c2
    g.hatColors.c3, // 41: Hat c3
    String(g.glasses), // 42: Glasses
    g.glassesColors.c1, // 43: Glasses c1
    String(g.headAcc1), // 44: Head acc 1
    g.headAcc1Colors.c1, // 45: Head acc 1 c1
    String(g.headAcc2), // 46: Head acc 2
    g.headAcc2Colors.c1, // 47: Head acc 2 c1
    String(g.faceAcc1), // 48: Face acc 1
    g.faceAcc1Colors.c1, // 49: Face acc 1 c1
    String(g.faceAcc2), // 50: Face acc 2
    g.faceAcc2Colors.c1, // 51: Face acc 2 c1
    String(g.shirt), // 52: Shirt
    g.shirtColors.c1, // 53: Shirt c1
    g.shirtColors.c2, // 54: Shirt c2
    g.shirtColors.c3, // 55: Shirt c3
    String(g.shirtExtra), // 56: Shirt extra
    g.shirtExtraColors.c1, // 57: Shirt extra c1
    String(g.jacket), // 58: Jacket
    g.jacketColors.c1, // 59: Jacket c1
    g.jacketColors.c2, // 60: Jacket c2
    g.jacketColors.c3, // 61: Jacket c3
    String(g.shirtLogo), // 62: Shirt logo
    g.shirtLogoColors.c1, // 63: Shirt logo c1
    String(g.scarf), // 64: Scarf
    g.scarfColors.c1, // 65: Scarf c1
    String(g.belt), // 66: Belt/Skirt
    g.beltColors.c1, // 67: Belt c1
    String(g.sleeves), // 68: Sleeves
    g.sleevesColors.c1, // 69: Sleeves c1
    String(g.shoulder), // 70: Shoulder
    g.shoulderColors.c1, // 71: Shoulder c1
    String(g.wrist), // 72: Wrist
    g.wristColors.c1, // 73: Wrist c1
    String(g.gloves), // 74: Gloves
    g.glovesColors.c1, // 75: Gloves c1
    String(g.pants), // 76: Pants
    g.pantsColors.c1, // 77: Pants c1
    g.pantsColors.c2, // 78: Pants c2
    g.pantsColors.c3, // 79: Pants c3
    String(g.socks), // 80: Socks
    g.socksColors.c1, // 81: Socks c1
    String(g.thighAcc), // 82: Thigh acc
    g.thighAccColors.c1, // 83: Thigh acc c1
    String(g.knee), // 84: Knee
    g.kneeColors.c1, // 85: Knee c1
    String(g.shoes), // 86: Shoes
    g.shoesColors.c1, // 87: Shoes c1
    g.shoesColors.c2, // 88: Shoes c2
    String(g.cape), // 89: Cape
    g.capeColors.c1, // 90: Cape c1
    String(g.wings), // 91: Wings
    g.wingsColors.c1, // 92: Wings c1
    String(g.tail), // 93: Tail
    g.tailColors.c1, // 94: Tail c1
    String(g.weaponRight), // 95: Weapon R
    g.weaponRightColors.c1, // 96: Weapon R c1
    String(g.weaponLeft), // 97: Weapon L
    g.weaponLeftColors.c1, // 98: Weapon L c1
    String(g.shield), // 99: Shield
    g.shieldColors.c1, // 100: Shield c1
    String(g.handLeft), // 101: Hand L
    String(g.handRight), // 102: Hand R
    String(g.emote), // 103: Emote
    String(g.pet), // 104: Pet
    String(g.fx), // 105: FX
    'GN_END',
  ];

  return fields.join('|');
}

/**
 * Imports any supported character code (`GN1:...`, Gacha Nebula/Club offline `|`-code, or JSON)
 * and normalizes it into a valid `GachaNebulaConfig`.
 */
export function importGachaNebulaCode(rawCode: string): GachaCodeImportResult {
  const trimmed = rawCode.trim();
  if (!trimmed) {
    throw new Error('Código vazio.');
  }

  // 1. Lossless O-Dirã GN1 code
  if (trimmed.startsWith('GN1:')) {
    const jsonText = fromBase64Utf8(trimmed.slice(4).trim());
    const parsed = JSON.parse(jsonText) as { name?: string; g?: Partial<GachaNebulaConfig> };
    return {
      name: typeof parsed.name === 'string' ? parsed.name : undefined,
      config: normalizeGachaNebulaConfig(parsed.g ?? {}),
      format: 'gn1',
    };
  }

  // 2. Raw JSON
  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as {
      name?: string;
      config?: { gachaNebula?: Partial<GachaNebulaConfig> };
      gachaNebula?: Partial<GachaNebulaConfig>;
      g?: Partial<GachaNebulaConfig>;
    };
    const rawG = parsed.gachaNebula ?? parsed.config?.gachaNebula ?? parsed.g ?? (parsed as Partial<GachaNebulaConfig>);
    return {
      name: typeof parsed.name === 'string' ? parsed.name : undefined,
      config: normalizeGachaNebulaConfig(rawG),
      format: 'json',
    };
  }

  // 3. Gacha Nebula / Gacha Club pipe-delimited offline export code
  if (!trimmed.includes('|')) {
    throw new Error('Formato de código não reconhecido. Use um código Gacha Nebula (|), GN1: ou JSON.');
  }

  const parts = trimmed.split('|');
  const base = createDefaultGachaNebulaConfig();

  // Detect whether field 0 is a numeric version/slot or character name
  const hasNumericPrefix = /^\d+$/.test(parts[0]?.trim() ?? '') && parts.length > 10 && !/^#/.test(parts[1] ?? '');
  const charName = hasNumericPrefix ? parts[1]?.trim() : parts[0]?.trim();

  // If this is our structured Gacha Nebula offline export (ends with GN_END or >= 100 fields with hex at index 8)
  const isNativePipe = parts[parts.length - 1] === 'GN_END' || /^#?[0-9a-f]{6}$/i.test(parts[8] ?? '');
  if (isNativePipe) {
    const skin = cleanHex(parts[8], base.skinColor);
    const hairC1 = cleanHex(parts[16], base.hairColors.c1);
    const eyeLC1 = cleanHex(parts[22], base.eyeLeftColors.c1);
    const eyeRC1 = cleanHex(parts[23], eyeLC1);
    const pupilLC1 = cleanHex(parts[26], base.pupilLeftColors.c1);
    const pupilRC1 = cleanHex(parts[27], pupilLC1);
    const shirtC1 = cleanHex(parts[53], base.shirtColors.c1);
    const jacketC1 = cleanHex(parts[59], base.jacketColors.c1);
    const pantsC1 = cleanHex(parts[77], base.pantsColors.c1);
    const shoesC1 = cleanHex(parts[87], base.shoesColors.c1);

    const next: Partial<GachaNebulaConfig> = {
      poseIndex: parseIntSafe(parts[3], base.poseIndex, 0, 630),
      flipX: parts[4] === '1' || parts[4] === 'true',
      headShape: parseIntSafe(parts[5], base.headShape, 1, 31),
      bodyScale: parseFloatSafe(String(parseIntSafe(parts[6], 10, 5, 20) / 10), 1, 0.5, 2),
      headScale: parseFloatSafe(String(parseIntSafe(parts[7], 10, 5, 20) / 10), 1, 0.5, 2),
      skinColor: skin,
      skinOutline: cleanHex(parts[9], deriveDarkOutline(skin, 0.58)),
      frontHair: parseIntSafe(parts[10], 0, 0, 500),
      rearHair: parseIntSafe(parts[11], 0, 0, 500),
      backHair: parseIntSafe(parts[12], 0, 0, 500),
      ponytail: parseIntSafe(parts[13], 0, 0, 500),
      sideHairLeft: parseIntSafe(parts[14], 0, 0, 500),
      sideHairRight: parseIntSafe(parts[14], 0, 0, 500),
      ahoge: parseIntSafe(parts[15], 0, 0, 500),
      hairColors: {
        c1: hairC1,
        c2: cleanHex(parts[17], deriveDarkOutline(hairC1, 0.36)),
        c3: cleanHex(parts[18], base.hairColors.c3),
        c4: base.hairColors.c4,
        c5: cleanHex(parts[19], base.hairColors.c5 ?? base.hairColors.c3),
      },
      eyeLeft: parseIntSafe(parts[20], base.eyeLeft, 0, 300),
      eyeRight: parseIntSafe(parts[21], base.eyeRight, 0, 300),
      eyeLeftColors: makeSlotColors(eyeLC1, deriveDarkOutline(eyeLC1, 0.3), '#FFFFFF', base.eyeLeftColors.c4),
      eyeRightColors: makeSlotColors(eyeRC1, deriveDarkOutline(eyeRC1, 0.3), '#FFFFFF', base.eyeRightColors.c4),
      pupilLeft: parseIntSafe(parts[24], base.pupilLeft, 0, 200),
      pupilRight: parseIntSafe(parts[25], base.pupilRight, 0, 200),
      pupilLeftColors: makeSlotColors(pupilLC1),
      pupilRightColors: makeSlotColors(pupilRC1),
      eyebrowLeft: parseIntSafe(parts[28], base.eyebrowLeft, 0, 200),
      eyebrowRight: parseIntSafe(parts[29], base.eyebrowRight, 0, 200),
      eyebrowColors: makeSlotColors(cleanHex(parts[30], base.eyebrowColors.c1)),
      mouth: parseIntSafe(parts[31], base.mouth, 0, 400),
      mouthColors: makeSlotColors(cleanHex(parts[32], base.mouthColors.c1)),
      nose: parseIntSafe(parts[33], base.nose, 0, 100),
      blush: parseIntSafe(parts[34], base.blush, 0, 100),
      blushColor: cleanHex(parts[35], base.blushColor),
      earLeft: parseIntSafe(parts[36], 0, 0, 120),
      earRight: parseIntSafe(parts[37], 0, 0, 120),
      hat: parseIntSafe(parts[38], 0, 0, 300),
      hatColors: makeSlotColors(cleanHex(parts[39], base.hatColors.c1), cleanHex(parts[40], base.hatColors.c2), cleanHex(parts[41], base.hatColors.c3)),
      glasses: parseIntSafe(parts[42], 0, 0, 200),
      glassesColors: makeSlotColors(cleanHex(parts[43], base.glassesColors.c1)),
      headAcc1: parseIntSafe(parts[44], 0, 0, 600),
      headAcc1Colors: makeSlotColors(cleanHex(parts[45], base.headAcc1Colors.c1)),
      headAcc2: parseIntSafe(parts[46], 0, 0, 600),
      headAcc2Colors: makeSlotColors(cleanHex(parts[47], base.headAcc2Colors.c1)),
      faceAcc1: parseIntSafe(parts[48], 0, 0, 400),
      faceAcc1Colors: makeSlotColors(cleanHex(parts[49], base.faceAcc1Colors.c1)),
      faceAcc2: parseIntSafe(parts[50], 0, 0, 400),
      faceAcc2Colors: makeSlotColors(cleanHex(parts[51], base.faceAcc2Colors.c1)),
      shirt: parseIntSafe(parts[52], 0, 0, 400),
      shirtColors: makeSlotColors(shirtC1, cleanHex(parts[54], deriveDarkOutline(shirtC1, 0.35)), cleanHex(parts[55], base.shirtColors.c3)),
      shirtExtra: parseIntSafe(parts[56], 0, 0, 400),
      shirtExtraColors: makeSlotColors(cleanHex(parts[57], base.shirtExtraColors.c1)),
      jacket: parseIntSafe(parts[58], 0, 0, 300),
      jacketColors: makeSlotColors(jacketC1, cleanHex(parts[60], deriveDarkOutline(jacketC1, 0.35)), cleanHex(parts[61], base.jacketColors.c3)),
      shirtLogo: parseIntSafe(parts[62], 0, 0, 200),
      shirtLogoColors: makeSlotColors(cleanHex(parts[63], base.shirtLogoColors.c1)),
      scarf: parseIntSafe(parts[64], 0, 0, 400),
      scarfColors: makeSlotColors(cleanHex(parts[65], base.scarfColors.c1)),
      belt: parseIntSafe(parts[66], 0, 0, 400),
      beltColors: makeSlotColors(cleanHex(parts[67], base.beltColors.c1)),
      sleeves: parseIntSafe(parts[68], 0, 0, 300),
      sleevesColors: makeSlotColors(cleanHex(parts[69], base.sleevesColors.c1)),
      shoulder: parseIntSafe(parts[70], 0, 0, 200),
      shoulderColors: makeSlotColors(cleanHex(parts[71], base.shoulderColors.c1)),
      wrist: parseIntSafe(parts[72], 0, 0, 200),
      wristColors: makeSlotColors(cleanHex(parts[73], base.wristColors.c1)),
      gloves: parseIntSafe(parts[74], 0, 0, 200),
      glovesColors: makeSlotColors(cleanHex(parts[75], base.glovesColors.c1)),
      pants: parseIntSafe(parts[76], 0, 0, 300),
      pantsColors: makeSlotColors(pantsC1, cleanHex(parts[78], deriveDarkOutline(pantsC1, 0.35)), cleanHex(parts[79], base.pantsColors.c3)),
      socks: parseIntSafe(parts[80], 0, 0, 300),
      socksColors: makeSlotColors(cleanHex(parts[81], base.socksColors.c1)),
      thighAcc: parseIntSafe(parts[82], 0, 0, 100),
      thighAccColors: makeSlotColors(cleanHex(parts[83], base.thighAccColors.c1)),
      knee: parseIntSafe(parts[84], 0, 0, 100),
      kneeColors: makeSlotColors(cleanHex(parts[85], base.kneeColors.c1)),
      shoes: parseIntSafe(parts[86], 0, 0, 300),
      shoesColors: makeSlotColors(shoesC1, cleanHex(parts[88], deriveDarkOutline(shoesC1, 0.35))),
      cape: parseIntSafe(parts[89], 0, 0, 200),
      capeColors: makeSlotColors(cleanHex(parts[90], base.capeColors.c1)),
      wings: parseIntSafe(parts[91], 0, 0, 200),
      wingsColors: makeSlotColors(cleanHex(parts[92], base.wingsColors.c1)),
      tail: parseIntSafe(parts[93], 0, 0, 200),
      tailColors: makeSlotColors(cleanHex(parts[94], base.tailColors.c1)),
      weaponRight: parseIntSafe(parts[95], 0, 0, 500),
      weaponRightColors: makeSlotColors(cleanHex(parts[96], base.weaponRightColors.c1)),
      weaponLeft: parseIntSafe(parts[97], 0, 0, 500),
      weaponLeftColors: makeSlotColors(cleanHex(parts[98], base.weaponLeftColors.c1)),
      shield: parseIntSafe(parts[99], 0, 0, 200),
      shieldColors: makeSlotColors(cleanHex(parts[100], base.shieldColors.c1)),
      handLeft: parseIntSafe(parts[101], base.handLeft, 1, 64),
      handRight: parseIntSafe(parts[102], base.handRight, 1, 64),
      emote: parseIntSafe(parts[103], 0, 0, 32),
      pet: parseIntSafe(parts[104], 0, 0, 300),
      fx: parseIntSafe(parts[105], 0, 0, 50),
    };

    return {
      name: charName || undefined,
      config: normalizeGachaNebulaConfig(next),
      format: 'nebula_offline',
    };
  }

  // Generic Gacha Club / Nebula external offline code fallback (extracts hex colors & numeric IDs heuristically)
  const hexes = parts.filter((p) => /^#?[0-9a-f]{6}$/i.test(p.trim())).map((p) => cleanHex(p, '#3B4270'));
  const nums = parts
    .map((p) => (/^\d+$/.test(p.trim()) ? parseInt(p.trim(), 10) : null))
    .filter((n): n is number => n !== null);

  const fallbackConfig = normalizeGachaNebulaConfig({
    skinColor: hexes[0] ?? base.skinColor,
    skinOutline: deriveDarkOutline(hexes[0] ?? base.skinColor, 0.58),
    hairColors: makeSlotColors(hexes[1] ?? base.hairColors.c1),
    eyeLeftColors: makeSlotColors(hexes[2] ?? base.eyeLeftColors.c1),
    eyeRightColors: makeSlotColors(hexes[2] ?? base.eyeRightColors.c1),
    shirtColors: makeSlotColors(hexes[3] ?? base.shirtColors.c1),
    pantsColors: makeSlotColors(hexes[4] ?? base.pantsColors.c1),
    shoesColors: makeSlotColors(hexes[5] ?? base.shoesColors.c1),
    poseIndex: nums[0] !== undefined ? Math.min(629, nums[0]) : base.poseIndex,
    frontHair: nums[1] !== undefined ? Math.min(425, nums[1]) : base.frontHair,
    rearHair: nums[2] !== undefined ? Math.min(360, nums[2]) : base.rearHair,
    eyeLeft: nums[3] !== undefined ? Math.min(210, Math.max(1, nums[3])) : base.eyeLeft,
    eyeRight: nums[3] !== undefined ? Math.min(210, Math.max(1, nums[3])) : base.eyeRight,
    mouth: nums[4] !== undefined ? Math.min(358, Math.max(1, nums[4])) : base.mouth,
    shirt: nums[5] !== undefined ? Math.min(324, nums[5]) : base.shirt,
    pants: nums[6] !== undefined ? Math.min(90, nums[6]) : base.pants,
    shoes: nums[7] !== undefined ? Math.min(152, nums[7]) : base.shoes,
  });

  return {
    name: charName || undefined,
    config: fallbackConfig,
    format: 'nebula_offline',
  };
}
