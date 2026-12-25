import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  applyDraftPatch,
  buildFunctionalPatch,
  createBufferedDraftState,
  reconcileDraftWithExternal,
} from '../core/hooks/useBufferedEntityDraft';
import {
  duplicateUniverseWithRemappedIds,
  mergeBroadcastVaultUpdate,
  patchWorldBibleEntryInVault,
  shouldClearPendingDriveSync,
} from '../core/utils/vaultAppHelpers';
import {
  normalizeFolderOnBlur,
  normalizeFolderOnChange,
  resolveNextSelectionAfterDelete,
  resolvePinnedActiveId,
} from '../modules/literario/modes/worldbuilding/worldBuildingWave1Utils';
import { replaceTextInHtmlSafely } from '../modules/literario/modes/documentos/wordcraft/WordCraftEditor';
import { computeVaultHash } from '../services/driveService';
import { createEmptyVault } from '../core/data/settingsDefaults';
import type { VaultDatabase, WorldBibleEntry } from '../core/types/vault';
import driveTokenHandler from '../../api/drive-token';
import { resolveSafeRedirectTarget } from '../../api/pinterest-board';

function makeEntry(overrides: Partial<WorldBibleEntry> = {}): WorldBibleEntry {
  return {
    id: 'wb_1',
    universeId: 'u_1',
    category: 'local',
    title: 'Abismo',
    subtitle: '',
    summary: 'Resumo inicial',
    lore: 'Lore inicial',
    tags: [],
    fields: [],
    linkedEntryIds: [],
    linkedNoteIds: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('P0-1: Buffered Entity Draft & Functional Patch (No Stale-Closure Rollback)', () => {
  it('accumulates rapid multi-field patches without stale-closure overwrite', () => {
    const base = makeEntry();
    let state = createBufferedDraftState(base);

    state = applyDraftPatch(state, { title: 'Abismo Profundo' });
    state = applyDraftPatch(state, { lore: 'Texto longo digitado rapidamente' });

    expect(state.draft?.title).toBe('Abismo Profundo');
    expect(state.draft?.lore).toBe('Texto longo digitado rapidamente');
    expect(Array.from(state.dirtyKeys).sort()).toEqual(['lore', 'title']);

    // Applying functional patch onto a newer vault record (e.g. cover uploaded concurrently)
    // must preserve the concurrent coverImage while committing title + lore
    const concurrentVaultEntry = makeEntry({
      coverImage: 'data:image/png;base64,COVER',
      updatedAt: '2026-01-01T00:00:05.000Z',
    });
    const updater = buildFunctionalPatch(state.pendingPatch);
    const merged = updater(concurrentVaultEntry);

    expect(merged.title).toBe('Abismo Profundo');
    expect(merged.lore).toBe('Texto longo digitado rapidamente');
    expect(merged.coverImage).toBe('data:image/png;base64,COVER');
  });

  it('reconciles external updates without rolling back active dirty fields', () => {
    const base = makeEntry({ title: 'Abismo', lore: 'Original' });
    let state = createBufferedDraftState(base);
    state = applyDraftPatch(state, { lore: 'Editando agora...' });

    // External update arrives (e.g. coverImage updated or older title snapshot)
    const external = makeEntry({
      title: 'Abismo',
      lore: 'Original',
      coverImage: 'data:image/png;base64,NEW',
      updatedAt: '2026-01-01T00:00:02.000Z',
    });
    const reconciled = reconcileDraftWithExternal(state, external);

    expect(reconciled.draft?.lore).toBe('Editando agora...');
    expect(reconciled.draft?.coverImage).toBe('data:image/png;base64,NEW');
    expect(reconciled.dirtyKeys.has('lore')).toBe(true);
  });

  it('switches draft cleanly when external entity id changes', () => {
    const a = makeEntry({ id: 'wb_a', title: 'A' });
    const b = makeEntry({ id: 'wb_b', title: 'B', lore: 'Lore B' });
    let state = createBufferedDraftState(a);
    state = applyDraftPatch(state, { title: 'A editado' });

    const switched = reconcileDraftWithExternal(state, b);
    expect(switched.entityId).toBe('wb_b');
    expect(switched.draft?.title).toBe('B');
    expect(switched.dirtyKeys.size).toBe(0);
  });

  it('patchWorldBibleEntryInVault applies functional patch onto latest vault state', () => {
    const vault = createEmptyVault();
    vault.worldBibleEntries = [makeEntry({ id: 'wb_1', title: 'Antes', lore: 'Lore 1' })];

    const v1 = patchWorldBibleEntryInVault(vault, 'wb_1', (cur) => ({
      ...cur,
      title: 'Depois',
    }));
    const v2 = patchWorldBibleEntryInVault(v1, 'wb_1', (cur) => ({
      ...cur,
      coverImage: 'data:image/png;base64,IMG',
    }));

    expect(v2.worldBibleEntries?.[0].title).toBe('Depois');
    expect(v2.worldBibleEntries?.[0].coverImage).toBe('data:image/png;base64,IMG');
  });
});

describe('P0-2: Pinned Selection & Neighbor Selection on Delete', () => {
  it('selects neighbor entry on delete instead of falling back to empty string', () => {
    const list = [
      makeEntry({ id: 'wb_1', title: 'Abismo' }),
      makeEntry({ id: 'wb_2', title: 'Castelo' }),
      makeEntry({ id: 'wb_3', title: 'Tempestade' }),
    ];
    expect(resolveNextSelectionAfterDelete(list, 'wb_2')).toBe('wb_3');
    expect(resolveNextSelectionAfterDelete(list, 'wb_3')).toBe('wb_2');
    expect(resolveNextSelectionAfterDelete([list[0]], 'wb_1')).toBe('');
  });

  it('pins fallback selection so alphabetical re-sort on title edit never jumps to another entry', () => {
    const abismo = makeEntry({ id: 'wb_1', title: 'Abismo' });
    const castelo = makeEntry({ id: 'wb_2', title: 'Castelo' });
    const filteredInitial = [abismo, castelo];

    const pinned = resolvePinnedActiveId([abismo, castelo], filteredInitial, '');
    expect(pinned).toBe('wb_1');

    // Now title changes to Zbismo so filtered re-sorts [castelo, zbismo]
    const zbismo = makeEntry({ id: 'wb_1', title: 'Zbismo' });
    const afterSort = [castelo, zbismo];
    expect(resolvePinnedActiveId([zbismo, castelo], afterSort, pinned)).toBe('wb_1');
  });
});

describe('P0-3: Folder Input Preserves Spaces While Typing', () => {
  it('keeps trailing spaces during onChange and trims only onBlur', () => {
    expect(normalizeFolderOnChange('Reinos ')).toBe('Reinos ');
    expect(normalizeFolderOnChange('Reinos do Norte')).toBe('Reinos do Norte');
    expect(normalizeFolderOnChange('')).toBeUndefined();
    expect(normalizeFolderOnBlur('  Reinos do Norte  ')).toBe('Reinos do Norte');
    expect(normalizeFolderOnBlur('   ')).toBeUndefined();
  });
});

describe('P0-4 & P0-5: BroadcastChannel Merge & Drive Pending Sync Guard', () => {
  it('merges incoming BroadcastChannel vault without rolling back newer local entry', () => {
    const localVault = createEmptyVault();
    localVault.universes = [
      {
        id: 'u_1',
        name: 'Mundo',
        tagline: '',
        genre: '',
        calendarName: 'Era',
        description: '',
        eras: [],
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    localVault.activeUniverseId = 'u_1';
    localVault.worldBibleEntries = [
      makeEntry({
        id: 'wb_1',
        title: 'Digitado Agora',
        lore: 'Texto mais recente na aba ativa',
        updatedAt: '2026-01-01T00:01:00.000Z',
      }),
    ];

    const staleBroadcast: VaultDatabase = {
      ...structuredClone(localVault),
      worldBibleEntries: [
        makeEntry({
          id: 'wb_1',
          title: 'Versão Antiga',
          lore: 'Texto antigo da outra aba',
          updatedAt: '2026-01-01T00:00:30.000Z',
        }),
        makeEntry({
          id: 'wb_2',
          title: 'Criado na Aba B',
          updatedAt: '2026-01-01T00:00:50.000Z',
        }),
      ],
    };

    const merged = mergeBroadcastVaultUpdate(localVault, staleBroadcast);
    const e1 = merged.worldBibleEntries?.find((e) => e.id === 'wb_1');
    const e2 = merged.worldBibleEntries?.find((e) => e.id === 'wb_2');
    expect(e1?.lore).toBe('Texto mais recente na aba ativa');
    expect(e2?.title).toBe('Criado na Aba B');
  });

  it('keeps Drive sync pending if vault mutated while upload was in flight', () => {
    const v1 = createEmptyVault();
    v1.worldBibleEntries = [makeEntry({ lore: 'Antes' })];
    const uploadedHash = computeVaultHash(v1);

    const v2 = createEmptyVault();
    v2.worldBibleEntries = [makeEntry({ lore: 'Editado durante upload' })];

    expect(shouldClearPendingDriveSync(uploadedHash, v1)).toBe(true);
    expect(shouldClearPendingDriveSync(uploadedHash, v2)).toBe(false);
  });
});

describe('P1-1: WordCraft Safe HTML Replace', () => {
  it('replaces text content without corrupting HTML tags or attributes', () => {
    const html = '<span class="wc-wikilink" style="color:#fff">span style class</span><br><span>style</span>';
    const replaced = replaceTextInHtmlSafely(html, 'style', 'estilo');
    expect(replaced).toContain('style="color:#fff"');
    expect(replaced).toContain('<span class="wc-wikilink"');
    expect(replaced).toContain('>span estilo class</span>');
    expect(replaced).toContain('>estilo</span>');
  });
});

describe('P1-3: Duplicate Universe Remaps Internal Foreign Keys', () => {
  it('remaps folderId, avatarId, linkedNoteIds, linkedEntryIds, parentLocationId, linkedMapId and map pin links', () => {
    const vault = createEmptyVault();
    const now = '2026-01-02T00:00:00.000Z';
    vault.activeUniverseId = 'u_src';
    vault.universes = [
      {
        id: 'u_src',
        name: 'Origem',
        tagline: '',
        genre: '',
        calendarName: 'Era',
        description: '',
        eras: [],
        createdAt: now,
        updatedAt: now,
      },
    ];
    vault.folders = [
      { id: 'fld_1', universeId: 'u_src', name: 'Pasta', parentId: null, order: 0, createdAt: now },
      { id: 'fld_2', universeId: 'u_src', name: 'Sub', parentId: 'fld_1', order: 1, createdAt: now },
    ];
    vault.characterAvatars = [
      {
        id: 'av_1',
        universeId: 'u_src',
        name: 'Heroi',
        linkedNoteId: 'note_1',
        config: {} as never,
        createdAt: now,
        updatedAt: now,
      },
    ];
    vault.notes = [
      {
        id: 'note_1',
        universeId: 'u_src',
        title: 'Heroi',
        aliases: [],
        type: 'personagem',
        supertags: [],
        summary: '',
        editorMode: 'documento',
        blocks: [],
        properties: { status: 'rascunho', mundoNome: 'Origem', importancia: 3, custom: {} },
        snapshots: [],
        folderId: 'fld_2',
        avatarId: 'av_1',
        createdAt: now,
        updatedAt: now,
      },
    ];
    vault.maps = [
      {
        id: 'map_1',
        universeId: 'u_src',
        parentMapId: null,
        name: 'Continente',
        subtitle: '',
        preset: 'blank',
        scaleUnit: 'Km',
        scaleFactor: 10,
        pins: [
          {
            id: 'pin_1',
            label: 'Capital',
            x: 50,
            y: 50,
            category: 'capital',
            region: 'Norte',
            description: '',
            linkedNoteId: 'note_1',
            linkedBibleEntryId: 'wb_2',
          },
        ],
        routes: [],
        createdAt: now,
      },
    ];
    vault.worldBibleEntries = [
      makeEntry({
        id: 'wb_1',
        universeId: 'u_src',
        title: 'Continente',
        linkedEntryIds: ['wb_2'],
        linkedNoteIds: ['note_1'],
        locationMeta: { linkedMapId: 'map_1', parentLocationId: null },
      }),
      makeEntry({
        id: 'wb_2',
        universeId: 'u_src',
        title: 'Capital',
        locationMeta: { parentLocationId: 'wb_1' },
      }),
    ];
    vault.timelineEvents = [
      {
        id: 'ev_1',
        universeId: 'u_src',
        title: 'Fundação',
        year: 1,
        dateLabel: '1 DC',
        eraId: '',
        track: 'Geral',
        category: 'historia',
        importance: 4,
        description: '',
        linkedNoteIds: ['note_1'],
      },
    ];

    const dup = duplicateUniverseWithRemappedIds(vault, 'u_src', 'u_copy', now);
    const copiedFolders = (dup.folders || []).filter((f) => f.universeId === 'u_copy');
    const copiedNotes = dup.notes.filter((n) => n.universeId === 'u_copy');
    const copiedAvatars = (dup.characterAvatars || []).filter((a) => a.universeId === 'u_copy');
    const copiedEntries = (dup.worldBibleEntries || []).filter((e) => e.universeId === 'u_copy');
    const copiedMaps = dup.maps.filter((m) => m.universeId === 'u_copy');
    const copiedEvents = dup.timelineEvents.filter((e) => e.universeId === 'u_copy');

    expect(copiedFolders).toHaveLength(2);
    const fParent = copiedFolders.find((f) => f.name === 'Pasta')!;
    const fSub = copiedFolders.find((f) => f.name === 'Sub')!;
    expect(fSub.parentId).toBe(fParent.id);
    expect(fSub.parentId).not.toBe('fld_1');

    expect(copiedNotes[0].folderId).toBe(fSub.id);
    expect(copiedNotes[0].avatarId).toBe(copiedAvatars[0].id);
    expect(copiedAvatars[0].linkedNoteId).toBe(copiedNotes[0].id);

    const wbCont = copiedEntries.find((e) => e.title === 'Continente')!;
    const wbCap = copiedEntries.find((e) => e.title === 'Capital')!;
    expect(wbCont.linkedEntryIds).toEqual([wbCap.id]);
    expect(wbCont.linkedNoteIds).toEqual([copiedNotes[0].id]);
    expect(wbCont.locationMeta?.linkedMapId).toBe(copiedMaps[0].id);
    expect(wbCap.locationMeta?.parentLocationId).toBe(wbCont.id);

    expect(copiedMaps[0].pins[0].linkedNoteId).toBe(copiedNotes[0].id);
    expect(copiedMaps[0].pins[0].linkedBibleEntryId).toBe(wbCap.id);
    expect(copiedEvents[0].linkedNoteIds).toEqual([copiedNotes[0].id]);
  });
});

describe('P1-6: API Hardening (drive-token & pinterest-board)', () => {
  const originalFetch = globalThis.fetch;
  const originalClientId = process.env.GOOGLE_CLIENT_ID;
  const originalClientSecret = process.env.GOOGLE_CLIENT_SECRET;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    process.env.GOOGLE_CLIENT_ID = originalClientId;
    process.env.GOOGLE_CLIENT_SECRET = originalClientSecret;
  });

  it('drive-token returns 502 JSON cleanly on fetch network failure instead of unhandled rejection', async () => {
    process.env.GOOGLE_CLIENT_ID = 'test-client';
    process.env.GOOGLE_CLIENT_SECRET = 'test-secret';
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('ECONNRESET'));

    let statusCode = 0;
    let payload: unknown = null;
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      setHeader() {},
      json(body: unknown) {
        payload = body;
      },
    };

    await driveTokenHandler(
      { method: 'POST', headers: { cookie: 'odira_drive_rt=abc' }, body: { action: 'refresh' } },
      res
    );

    expect(statusCode).toBe(502);
    expect(payload).toMatchObject({ error: expect.any(String) });
  });

  it('pinterest-board blocks SSRF redirects to non-Pinterest hosts', () => {
    expect(
      resolveSafeRedirectTarget('https://pin.it/abc', 'http://169.254.169.254/latest/meta-data/')
    ).toBeNull();
    expect(
      resolveSafeRedirectTarget('https://pin.it/abc', 'https://evil.example.com/steal')
    ).toBeNull();
    expect(
      resolveSafeRedirectTarget('https://pin.it/abc', 'https://www.pinterest.com/user/board/')
    ).toBe('https://www.pinterest.com/user/board/');
    expect(resolveSafeRedirectTarget('https://www.pinterest.com/a', '/user/board/')).toBe(
      'https://www.pinterest.com/user/board/'
    );
  });
});
