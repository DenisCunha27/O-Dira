import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { VaultDatabase } from '../../core/types/vault';
import { migrateLocationsToBible } from './literaryMigrations';

function makeMinimalVault(overrides: Partial<VaultDatabase> = {}): VaultDatabase {
  return {
    version: 1,
    activeUniverseId: 'u1',
    universes: [],
    notes: [],
    locations: [],
    worldBibleEntries: [],
    timelineEvents: [],
    maps: [],
    genealogyTrees: [],
    whiteboards: [],
    standaloneTasks: [],
    inboxItems: [],
    ...overrides,
  };
}

test('migrateLocationsToBible converts legacy locations preserving IDs, pins, and idempotency', () => {
  const vault = makeMinimalVault({
    locations: [
      {
        id: 'loc_123',
        universeId: 'u1',
        name: 'Cidadela de Prata',
        region: 'Norte Gelado',
        kind: 'Fortaleza',
        climate: 'Subártico',
        population: '12.000',
        government: 'Ordem dos Vigias',
        summary: 'Bastião no alto das montanhas.',
        lore: 'Erguida na Primeira Era.',
        tags: ['fortaleza', 'norte'],
        linkedNoteIds: ['note_1'],
        parentLocationId: null,
        linkedMapId: 'map_1',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
      },
    ],
    maps: [
      {
        id: 'map_1',
        universeId: 'u1',
        name: 'Mapa do Norte',
        subtitle: '',
        preset: 'continent',
        scaleUnit: 'km',
        scaleFactor: 10,
        pins: [
          {
            id: 'pin_1',
            label: 'Cidadela',
            x: 42,
            y: 68,
            category: 'cidade',
            region: 'Norte Gelado',
            description: '',
            linkedLocationId: 'loc_123',
          },
        ],
        routes: [],
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  });

  const migrated = migrateLocationsToBible(vault);
  assert.equal(migrated.migrations?.locationsToBibleV1, true);
  assert.equal(migrated.locations?.length, 0);
  assert.equal(migrated.worldBibleEntries?.length, 1);

  const entry = migrated.worldBibleEntries![0];
  assert.equal(entry.id, 'loc_123');
  assert.equal(entry.category, 'local');
  assert.equal(entry.title, 'Cidadela de Prata');
  assert.equal(entry.subtitle, 'Fortaleza · Norte Gelado');
  assert.equal(entry.locationMeta?.linkedMapId, 'map_1');
  assert.equal(entry.locationMeta?.climate, 'Subártico');
  assert.equal(entry.fields.some((f) => f.label === 'Clima' && f.value === 'Subártico'), true);

  const pin = migrated.maps[0].pins[0];
  assert.equal(pin.linkedBibleEntryId, 'loc_123');
  assert.equal(pin.x, 42);
  assert.equal(pin.y, 68);

  // Idempotência: rodar novamente não duplica e retorna a mesma referência
  const secondPass = migrateLocationsToBible(migrated);
  assert.equal(secondPass, migrated);
  assert.equal(secondPass.worldBibleEntries?.length, 1);
});
