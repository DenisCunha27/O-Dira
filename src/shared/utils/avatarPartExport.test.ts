import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createDefaultAvatarConfig } from './avatarCatalog';
import {
  AVATAR_EXPORT_PARTS,
  computeSquareCropViewBox,
  getActiveExportParts,
  sanitizePartSlug,
} from './avatarPartExport';

test('getActiveExportParts hides unequipped parts and hiddenParts while keeping discrete anatomy active', () => {
  const base = createDefaultAvatarConfig();
  const baseIds = new Set(getActiveExportParts(base).map((p) => p.id));

  assert.ok(baseIds.has('head_base'));
  assert.ok(baseIds.has('body_skin'));
  assert.equal(baseIds.has('arm_left'), false);
  assert.equal(baseIds.has('arm_right'), false);
  assert.equal(baseIds.has('hand_left'), false);
  assert.equal(baseIds.has('hand_right'), false);
  assert.equal(baseIds.has('gloves'), false);
  assert.equal(baseIds.has('wrist_accessory'), false);
  assert.equal(baseIds.has('hand_prop'), false);
  assert.equal(baseIds.has('outfit'), false);

  const equipped = {
    ...base,
    outfit: 'jaqueta',
    collar: 'capa',
    necklace: 'gargantilha',
    glasses: 'redondo',
    hiddenParts: { ears: true, glasses: true },
  };
  const eqIds = new Set(getActiveExportParts(equipped).map((p) => p.id));
  assert.equal(eqIds.has('outfit'), false);
  assert.equal(eqIds.has('collar'), false);
  assert.ok(eqIds.has('necklace'));
  assert.equal(eqIds.has('ears'), false);
  assert.equal(eqIds.has('glasses'), false);
  assert.ok(AVATAR_EXPORT_PARTS.length >= 20);
});

test('computeSquareCropViewBox frames single or multi-element boxes into centered padded square', () => {
  assert.equal(computeSquareCropViewBox([]), null);

  const box = computeSquareCropViewBox([
    { x: 80, y: 200, width: 24, height: 30 },
    { x: 90, y: 225, width: 18, height: 22 },
  ]);
  assert.ok(box);
  const parts = box!.split(' ').map(Number);
  assert.equal(parts.length, 4);
  const [vx, vy, vw, vh] = parts;
  assert.equal(vw, vh);
  assert.ok(vx < 80 && vy < 200);
  assert.ok(vx + vw > 108 && vy + vh > 247);
});

test('sanitizePartSlug normalizes Portuguese accents safely for filenames', () => {
  assert.equal(sanitizePartSlug('Mão Esquerda (Paz)'), 'mao-esquerda-paz');
  assert.equal(sanitizePartSlug('Braços e Luvas'), 'bracos-e-luvas');
});
