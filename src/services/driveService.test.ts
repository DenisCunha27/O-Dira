import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  computeVaultHash,
  createDebouncedVaultSaver,
  DRIVE_DEBOUNCE_MS,
  DRIVE_ROOT_FOLDER_NAME,
  DRIVE_SUBFOLDERS,
  DRIVE_VAULT_FILENAME,
  hasVaultChanged,
} from './driveService';

test('Drive service constants match O-DIRÃ Vault specification', () => {
  assert.equal(DRIVE_ROOT_FOLDER_NAME, 'O-DIRÃ Vault');
  assert.equal(DRIVE_VAULT_FILENAME, 'odira-vault.json');
  assert.equal(DRIVE_DEBOUNCE_MS, 8000);
  assert.deepEqual(DRIVE_SUBFOLDERS, {
    books: 'books',
    media: 'media',
    backups: 'backups',
  });
});

test('computeVaultHash and hasVaultChanged detect real edits and skip identical payloads', () => {
  const v1 = { universes: [{ id: '1', name: 'Alfa' }], notes: [] };
  const v1Copy = { universes: [{ id: '1', name: 'Alfa' }], notes: [] };
  const v2 = { universes: [{ id: '1', name: 'Beta' }], notes: [] };

  const h1 = computeVaultHash(v1);
  const h1Copy = computeVaultHash(v1Copy);
  const h2 = computeVaultHash(v2);

  assert.equal(h1, h1Copy);
  assert.notEqual(h1, h2);

  assert.equal(hasVaultChanged(v1, null).changed, true);
  assert.equal(hasVaultChanged(v1Copy, h1).changed, false);
  assert.equal(hasVaultChanged(v2, h1).changed, true);
});

test('createDebouncedVaultSaver coalesces rapid edits, skips unchanged hashes, and respects force', async () => {
  let saveCalls = 0;
  let skippedCalls = 0;
  let lastSavedPayload: { count: number } | null = null;

  const saver = createDebouncedVaultSaver<{ count: number }>(
    async (data) => {
      saveCalls += 1;
      lastSavedPayload = data;
    },
    25,
    {
      onSkipped: () => {
        skippedCalls += 1;
      },
    }
  );

  // Rapid bursts should coalesce into 1 upload
  saver.schedule({ count: 1 });
  saver.schedule({ count: 2 });
  saver.schedule({ count: 3 });

  await new Promise((r) => setTimeout(r, 60));
  assert.equal(saveCalls, 1);
  assert.deepEqual(lastSavedPayload, { count: 3 });

  // Scheduling identical payload must be skipped via hash/diff
  saver.schedule({ count: 3 });
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(saveCalls, 1);
  assert.equal(skippedCalls, 1);

  // Manual force sync sends even if unchanged
  const flushed = await saver.flush({ count: 3 }, true);
  assert.equal(flushed, true);
  assert.equal(saveCalls, 2);

  saver.cancel();
});
