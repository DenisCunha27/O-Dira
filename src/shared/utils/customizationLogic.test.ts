import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  applyCustomElementOrder,
  buildGradientCss,
  reorderIdList,
  resolveBackgroundStyles,
  resolveElementMeta,
  resolveWorkspaceBackground,
} from './customizationLogic';

test('resolveBackgroundStyles builds solid, gradient, and image styles cleanly', () => {
  const preset = resolveBackgroundStyles({ mode: 'preset' });
  assert.equal(preset.hasCustomLayer, false);

  const solid = resolveBackgroundStyles({ mode: 'solid', solidColor: '#121826' });
  assert.equal(solid.hasCustomLayer, true);
  assert.equal(solid.layerStyle.backgroundColor, '#121826');

  const grad = resolveBackgroundStyles({
    mode: 'gradient',
    gradientType: 'linear',
    gradientAngle: 90,
    gradientStops: ['#111111', '#223344'],
    dimPercent: 20,
  });
  assert.equal(grad.hasCustomLayer, true);
  assert.equal(grad.scrimOpacity, 0.2);
  assert.ok(String(grad.layerStyle.backgroundImage).includes('linear-gradient(90deg'));

  const img = resolveBackgroundStyles(
    { mode: 'image', sizeMode: 'repeat', blurPx: 8, dimPercent: 50 },
    'blob:https://example.org/abc'
  );
  assert.equal(img.hasCustomLayer, true);
  assert.equal(img.blurPx, 8);
  assert.equal(img.scrimOpacity, 0.5);
  assert.equal(img.layerStyle.backgroundRepeat, 'repeat');
});

test('buildGradientCss handles radial gradients safely', () => {
  const css = buildGradientCss({
    gradientType: 'radial',
    gradientStops: ['#101010', '#202030'],
  });
  assert.ok(css.startsWith('radial-gradient('));
});

test('reorderIdList and applyCustomElementOrder rearrange elements stably', () => {
  const reordered = reorderIdList(['visual', 'literario', 'musico', 'pontual'], 'pontual', 'literario');
  assert.deepEqual(reordered, ['visual', 'pontual', 'literario', 'musico']);

  const items = [
    { id: 'visual', name: 'Visual' },
    { id: 'literario', name: 'Literário' },
    { id: 'musico', name: 'Músico' },
    { id: 'pontual', name: 'Pontual' },
  ];
  const ordered = applyCustomElementOrder(items, (x) => x.id, ['musico', 'visual']);
  assert.deepEqual(
    ordered.map((x) => x.id),
    ['musico', 'visual', 'literario', 'pontual']
  );
});

test('resolveElementMeta applies custom label, icon, colors, and preserves ariaTitle', () => {
  const meta = resolveElementMeta(
    'nav:visual',
    { label: 'Visual', icon: 'palette', description: 'Ferramentas visuais' },
    {
      'nav:visual': {
        label: 'Ateliê',
        icon: 'sparkles',
        bgColor: '#1a2030',
        textColor: '#f8fafc',
        opacity: 0.85,
        borderRadius: '12px',
        borderWidth: '2px',
        borderColor: '#3B82F6',
        paddingScale: 'compact',
        boxShadow: 'glow',
      },
    }
  );
  assert.equal(meta.label, 'Ateliê');
  assert.equal(meta.icon, 'sparkles');
  assert.equal(meta.ariaTitle, 'Ateliê — Ferramentas visuais');
  assert.equal(meta.style.backgroundColor, '#1a2030');
  assert.equal(meta.style.opacity, 0.85);
  assert.equal(meta.style.borderRadius, '12px');
  assert.equal(meta.style.borderWidth, '2px');
  assert.equal(meta.style.borderColor, '#3B82F6');
  assert.equal(meta.style.padding, '0.35rem 0.65rem');
  assert.ok(String(meta.style.boxShadow).includes('rgba(59,130,246'));
  assert.equal(meta.hidden, false);
});

test('resolveWorkspaceBackground picks space background, section background, or home fallback', () => {
  const settings: any = {
    background: { mode: 'preset' },
    perWorkspaceBackgrounds: {
      home: { mode: 'solid', solidColor: '#101010' },
      universe_1: { mode: 'gradient', gradientType: 'radial', gradientStops: ['#000', '#333'] },
      visual: { mode: 'solid', solidColor: '#002244' },
    },
  };

  const forSpace1 = resolveWorkspaceBackground(settings, 'universe_1', 'visual');
  assert.equal(forSpace1.mode, 'gradient');

  const forVisualWithoutSpace = resolveWorkspaceBackground(settings, null, 'visual');
  assert.equal(forVisualWithoutSpace.mode, 'solid');
  assert.equal(forVisualWithoutSpace.solidColor, '#002244');

  const forHome = resolveWorkspaceBackground(settings, null, null);
  assert.equal(forHome.mode, 'solid');
  assert.equal(forHome.solidColor, '#101010');
});
