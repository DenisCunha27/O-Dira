import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  closeModuleWindow,
  openModuleWindow,
  resolveInitialOpenModules,
} from './sidebarWindowsLogic';

test('openModuleWindow appends new non-base modules without duplicates', () => {
  assert.deepEqual(openModuleWindow([], 'base'), []);
  assert.deepEqual(openModuleWindow([], 'literario'), ['literario']);
  assert.deepEqual(openModuleWindow(['literario'], 'visual'), ['literario', 'visual']);
  assert.deepEqual(openModuleWindow(['literario', 'visual'], 'literario'), [
    'literario',
    'visual',
  ]);
});

test('closeModuleWindow closes active module and falls back to neighbor or base', () => {
  const res1 = closeModuleWindow(['literario', 'visual', 'musico'], 'visual', 'visual');
  assert.deepEqual(res1.openModules, ['literario', 'musico']);
  assert.equal(res1.nextActive, 'literario');

  const res2 = closeModuleWindow(['literario', 'musico'], 'literario', 'literario');
  assert.deepEqual(res2.openModules, ['musico']);
  assert.equal(res2.nextActive, 'musico');

  const res3 = closeModuleWindow(['musico'], 'musico', 'musico');
  assert.deepEqual(res3.openModules, []);
  assert.equal(res3.nextActive, 'base');
});

test('closeModuleWindow preserves active module when closing an inactive window', () => {
  const res = closeModuleWindow(['literario', 'visual'], 'visual', 'literario');
  assert.deepEqual(res.openModules, ['visual']);
  assert.equal(res.nextActive, 'visual');
});

test('resolveInitialOpenModules returns empty list on base and singleton otherwise', () => {
  assert.deepEqual(resolveInitialOpenModules('base'), []);
  assert.deepEqual(resolveInitialOpenModules('musico'), ['musico']);
});
