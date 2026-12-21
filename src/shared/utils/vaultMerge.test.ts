import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VaultDatabase, VaultNote } from '../../core/types/vault';
import { DEFAULT_SETTINGS } from '../../core/data/settingsDefaults';
import { createDefaultCalendarData } from './calendarLogic';
import { createInitialQuimePocketSave } from './pokeredEngine';
import { createInitialQuimeEconomy } from './quimeEconomy';
import { createDefaultCasualData } from './workspaceExtrasLogic';
import {
  MERGE_RECOVERY_STORAGE_KEY,
  clearMergeRecoveryHistory,
  mergeVaultDeterministic,
  readMergeRecoveryHistory,
} from './vaultMerge';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

function makeNote(overrides: Partial<VaultNote> & { id: string }): VaultNote {
  return {
    universeId: 'u1',
    title: `Nota ${overrides.id}`,
    aliases: [],
    type: 'nota',
    supertags: [],
    summary: '',
    editorMode: 'documento',
    blocks: [],
    properties: { status: 'rascunho', custom: {} },
    snapshots: [],
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    ...overrides,
  };
}

function makeBaseVault(overrides: Partial<VaultDatabase> = {}): VaultDatabase {
  return {
    version: 2,
    activeUniverseId: 'u1',
    universes: [
      {
        id: 'u1',
        name: 'Espaço Principal',
        tagline: '',
        genre: 'Fantasia',
        calendarName: 'Padrão',
        description: '',
        eras: [],
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    notes: [],
    timelineEvents: [],
    maps: [],
    genealogyTrees: [],
    whiteboards: [],
    standaloneTasks: [],
    inboxItems: [],
    ...overrides,
  };
}

describe('mergeVaultDeterministic', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
    clearMergeRecoveryHistory();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('preserva itens criados offline em dispositivos diferentes sem perda', () => {
    const localNote = makeNote({ id: 'n_local', title: 'Criada no Desktop' });
    const remoteNote = makeNote({ id: 'n_remote', title: 'Criada no Celular' });

    const localVault = makeBaseVault({
      notes: [localNote],
      quickNotes: [
        {
          id: 'qn_local',
          universeId: 'u1',
          text: 'Ideia local',
          createdAt: '2026-01-02T10:00:00.000Z',
          updatedAt: '2026-01-02T10:00:00.000Z',
        },
      ],
      libraryData: {
        u1: {
          books: [
            {
              id: 'b_local',
              title: 'Livro Local',
              author: 'Autor A',
              format: 'pdf',
              fileName: 'a.pdf',
              fileSize: 100,
              coverColor: '#111',
              totalUnits: 10,
              currentUnit: 1,
              status: 'lendo',
              collection: 'Geral',
              tags: [],
              bookmarks: [],
              annotations: [],
              addedAt: '2026-01-02T10:00:00.000Z',
            },
          ],
          collections: ['Geral', 'Ficção'],
          readerTheme: 'escuro',
          readerFontSize: 16,
        },
      },
    });

    const remoteVault = makeBaseVault({
      notes: [remoteNote],
      quickNotes: [
        {
          id: 'qn_remote',
          universeId: 'u1',
          text: 'Ideia remota',
          createdAt: '2026-01-02T11:00:00.000Z',
          updatedAt: '2026-01-02T11:00:00.000Z',
        },
      ],
      libraryData: {
        u1: {
          books: [
            {
              id: 'b_remote',
              title: 'Livro Remoto',
              author: 'Autor B',
              format: 'epub',
              fileName: 'b.epub',
              fileSize: 200,
              coverColor: '#222',
              totalUnits: 20,
              currentUnit: 2,
              status: 'quero_ler',
              collection: 'Geral',
              tags: [],
              bookmarks: [],
              annotations: [],
              addedAt: '2026-01-02T11:00:00.000Z',
            },
          ],
          collections: ['Geral', 'Referência'],
          readerTheme: 'escuro',
          readerFontSize: 16,
        },
      },
    });

    const merged = mergeVaultDeterministic(localVault, remoteVault);

    expect(merged.notes.map((n) => n.id)).toEqual(['n_remote', 'n_local']);
    expect(merged.quickNotes?.map((q) => q.id)).toEqual(['qn_remote', 'qn_local']);
    expect(merged.libraryData?.u1.books.map((b) => b.id)).toEqual(['b_remote', 'b_local']);
    expect(merged.libraryData?.u1.collections).toEqual(['Geral', 'Referência', 'Ficção']);
    expect(readMergeRecoveryHistory()).toHaveLength(0);
  });

  it('impede ressurreição de itens excluídos quando tombstone >= updatedAt', () => {
    const deletedNote = makeNote({
      id: 'n_deleted',
      title: 'Nota Excluída',
      updatedAt: '2026-01-05T10:00:00.000Z',
    });
    const recreatedNote = makeNote({
      id: 'n_recreated',
      title: 'Nota Recriada Depois',
      updatedAt: '2026-01-07T12:00:00.000Z',
    });

    const localVault = makeBaseVault({
      notes: [recreatedNote],
      tombstones: {
        'notes:n_deleted': '2026-01-06T00:00:00.000Z',
        'notes:n_recreated': '2026-01-06T00:00:00.000Z',
      },
    });

    const remoteVault = makeBaseVault({
      notes: [deletedNote],
      tombstones: {
        'notes:n_deleted': '2026-01-05T12:00:00.000Z',
      },
    });

    const merged = mergeVaultDeterministic(localVault, remoteVault);

    expect(merged.notes.map((n) => n.id)).toEqual(['n_recreated']);
    expect(merged.tombstones?.['notes:n_deleted']).toBe('2026-01-06T00:00:00.000Z');
  });

  it('vence o updatedAt mais recente e registra a versão perdedora no buffer circular de recuperação', () => {
    const localOlder = makeNote({
      id: 'n_conflict',
      title: 'Versão Local Antiga',
      summary: 'Texto local',
      updatedAt: '2026-01-10T09:00:00.000Z',
    });
    const remoteNewer = makeNote({
      id: 'n_conflict',
      title: 'Versão Remota Mais Nova',
      summary: 'Texto remoto',
      updatedAt: '2026-01-10T10:00:00.000Z',
    });

    const merged = mergeVaultDeterministic(
      makeBaseVault({ notes: [localOlder] }),
      makeBaseVault({ notes: [remoteNewer] })
    );

    expect(merged.notes).toHaveLength(1);
    expect(merged.notes[0].title).toBe('Versão Remota Mais Nova');

    const history = readMergeRecoveryHistory();
    expect(history).toHaveLength(1);
    expect(history[0].collection).toBe('notes');
    expect(history[0].entityId).toBe('n_conflict');
    expect(history[0].title).toBe('Versão Local Antiga');
    expect(history[0].source).toBe('local');
    expect(history[0].winnerUpdatedAt).toBe('2026-01-10T10:00:00.000Z');
    expect((history[0].snapshot as VaultNote).summary).toBe('Texto local');
  });

  it('mantém no máximo 50 itens no buffer circular de recuperação', () => {
    const localNotes: VaultNote[] = [];
    const remoteNotes: VaultNote[] = [];

    for (let i = 0; i < 60; i++) {
      localNotes.push(
        makeNote({
          id: `n_${i}`,
          title: `Local ${i}`,
          updatedAt: '2026-02-01T12:00:00.000Z',
        })
      );
      remoteNotes.push(
        makeNote({
          id: `n_${i}`,
          title: `Remoto ${i}`,
          updatedAt: '2026-02-01T10:00:00.000Z',
        })
      );
    }

    const merged = mergeVaultDeterministic(
      makeBaseVault({ notes: localNotes }),
      makeBaseVault({ notes: remoteNotes })
    );

    expect(merged.notes).toHaveLength(60);
    const history = readMergeRecoveryHistory();
    expect(history).toHaveLength(50);
    expect(history[0].entityId).toBe('n_10');
    expect(history[49].entityId).toBe('n_59');
    expect(history[49].source).toBe('remote');

    const raw = localStorage.getItem(MERGE_RECOVERY_STORAGE_KEY);
    expect(raw).not.toBeNull();

    clearMergeRecoveryHistory();
    expect(readMergeRecoveryHistory()).toEqual([]);
  });

  it('funciona com segurança em ambiente sem localStorage (SSR/Node)', () => {
    vi.stubGlobal('localStorage', undefined);

    const merged = mergeVaultDeterministic(
      makeBaseVault({
        notes: [makeNote({ id: 'n1', title: 'Local', updatedAt: '2026-01-01T10:00:00.000Z' })],
      }),
      makeBaseVault({
        notes: [makeNote({ id: 'n1', title: 'Remoto', updatedAt: '2026-01-01T12:00:00.000Z' })],
      })
    );

    expect(merged.notes[0].title).toBe('Remoto');
    expect(readMergeRecoveryHistory()).toEqual([]);
    expect(() => clearMergeRecoveryHistory()).not.toThrow();
  });

  it('mescla AppSettings por updatedAt e preserva personalizações de fundo por espaço', () => {
    const localVault = makeBaseVault({
      settings: {
        ...DEFAULT_SETTINGS,
        theme: { ...DEFAULT_SETTINGS.theme, accentColor: '#112233' },
        perWorkspaceBackgrounds: {
          u1: {
            mode: 'solid',
            solidColor: '#101010',
            imageUrl: '',
          },
        },
        updatedAt: '2026-03-01T10:00:00.000Z',
      },
    });

    const remoteVault = makeBaseVault({
      settings: {
        ...DEFAULT_SETTINGS,
        theme: { ...DEFAULT_SETTINGS.theme, accentColor: '#FF0088' },
        perWorkspaceBackgrounds: {
          u2: {
            mode: 'image',
            solidColor: '#000000',
            imageUrl: '',
            imageBlobId: 'bg_remote_1',
            imageDriveFileId: 'drive_file_99',
          },
        },
        updatedAt: '2026-03-01T12:00:00.000Z',
      },
    });

    const merged = mergeVaultDeterministic(localVault, remoteVault);
    expect(merged.settings?.theme.accentColor).toBe('#FF0088');
    expect(merged.settings?.perWorkspaceBackgrounds?.u1?.solidColor).toBe('#101010');
    expect(merged.settings?.perWorkspaceBackgrounds?.u2?.imageDriveFileId).toBe('drive_file_99');
  });

  it('mescla progresso de Quimê (pocket, economia, NPCs e posição) sem perder dados', () => {
    const localPocket = createInitialQuimePocketSave();
    localPocket.caughtIds = ['bulbasaur', 'pikachu'];
    localPocket.badgeNames = ['boulder'];
    localPocket.badges = 1;
    localPocket.inventory.coins = 800;

    const remotePocket = createInitialQuimePocketSave();
    remotePocket.caughtIds = ['charmander', 'pikachu'];
    remotePocket.badgeNames = ['cascade'];
    remotePocket.badges = 1;
    remotePocket.inventory.coins = 1200;

    const localEco = createInitialQuimeEconomy(800);
    localEco.arcadeTokens = 40;
    localEco.unlockedCosmetics = ['outfit:casual', 'hat:cap'];

    const remoteEco = createInitialQuimeEconomy(1200);
    remoteEco.arcadeTokens = 75;
    remoteEco.unlockedCosmetics = ['outfit:casual', 'hat:crown'];

    const baseCasual = createDefaultCasualData();

    const localVault = makeBaseVault({
      casualData: {
        u1: {
          ...baseCasual,
          highScores: { ...baseCasual.highScores, pocketDexCaught: 2 },
          quime: {
            avatar: {
              trainerName: 'Local',
              skinTone: '#F4C29F',
              hairStyle: 'spiky',
              hairColor: '#111',
              shirtColor: '#222',
              pantsColor: '#333',
              accentColor: '#444',
            },
            playerX: 12,
            playerY: 14,
            facing: 'left',
            pocket: localPocket,
            economy: localEco,
            npcMemories: {
              npc_a: {
                npcId: 'npc_a',
                shortMemories: ['Olá local'],
                longSummary: 'Resumo local',
                affinity: 3,
              },
            },
            updatedAt: '2026-03-02T09:00:00.000Z',
          },
        },
      },
    });

    const remoteVault = makeBaseVault({
      casualData: {
        u1: {
          ...baseCasual,
          highScores: { ...baseCasual.highScores, pocketDexCaught: 2 },
          quime: {
            avatar: {
              trainerName: 'Remoto',
              skinTone: '#F4C29F',
              hairStyle: 'spiky',
              hairColor: '#111',
              shirtColor: '#222',
              pantsColor: '#333',
              accentColor: '#444',
            },
            playerX: 20,
            playerY: 18,
            facing: 'up',
            activeInteriorId: 'pizzeria',
            overworldReturnPos: { x: 20, y: 18 },
            pocket: remotePocket,
            economy: remoteEco,
            npcMemories: {
              npc_a: {
                npcId: 'npc_a',
                shortMemories: ['Olá remoto'],
                longSummary: 'Resumo remoto',
                affinity: 6,
              },
              npc_b: {
                npcId: 'npc_b',
                shortMemories: ['Novo NPC'],
                longSummary: '',
                affinity: 2,
              },
            },
            updatedAt: '2026-03-02T11:00:00.000Z',
          },
        },
      },
    });

    const merged = mergeVaultDeterministic(localVault, remoteVault);
    const q = merged.casualData?.u1?.quime;
    expect(q).toBeDefined();
    expect(q?.playerX).toBe(20);
    expect(q?.activeInteriorId).toBe('pizzeria');
    expect(q?.pocket.caughtIds.sort()).toEqual(['bulbasaur', 'charmander', 'pikachu']);
    expect(q?.pocket.badgeNames.sort()).toEqual(['boulder', 'cascade']);
    expect(q?.pocket.badges).toBe(2);
    expect(q?.economy?.coins).toBe(1200);
    expect(q?.economy?.arcadeTokens).toBe(75);
    expect(q?.economy?.unlockedCosmetics).toContain('hat:cap');
    expect(q?.economy?.unlockedCosmetics).toContain('hat:crown');
    expect(q?.npcMemories?.npc_a?.affinity).toBe(6);
    expect(q?.npcMemories?.npc_a?.shortMemories).toEqual(['Olá local', 'Olá remoto']);
    expect(q?.npcMemories?.npc_b?.affinity).toBe(2);
  });

  it('remove fatias de dados de espaços deletados com tombstone e mantém aiFlashcards isolados por espaço', () => {
    const localVault = makeBaseVault({
      activeUniverseId: 'u_deleted',
      universes: [
        {
          id: 'u1',
          name: 'Ativo',
          tagline: '',
          genre: '',
          calendarName: 'Padrão',
          description: '',
          eras: [],
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      tombstones: {
        'universes:u_deleted': '2026-03-05T10:00:00.000Z',
      },
      calendarData: {
        u1: {
          ...createDefaultCalendarData(),
          aiFlashcards: [
            { id: 'fc_1', front: 'Q1', back: 'A1', subject: 'História', sourceTitle: 'Doc 1' },
          ],
        },
      },
    });

    const remoteVault = makeBaseVault({
      universes: [
        {
          id: 'u1',
          name: 'Ativo',
          tagline: '',
          genre: '',
          calendarName: 'Padrão',
          description: '',
          eras: [],
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'u_deleted',
          name: 'Deletado',
          tagline: '',
          genre: '',
          calendarName: 'Padrão',
          description: '',
          eras: [],
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-03-01T00:00:00.000Z',
        },
      ],
      casualData: {
        u_deleted: {
          ...createDefaultCasualData(),
          highScores: { ...createDefaultCasualData().highScores, snake: 99 },
        },
      },
      calendarData: {
        u1: {
          ...createDefaultCalendarData(),
          aiFlashcards: [
            { id: 'fc_2', front: 'Q2', back: 'A2', subject: 'Física', sourceTitle: 'Doc 2' },
          ],
        },
      },
    });

    const merged = mergeVaultDeterministic(localVault, remoteVault);
    expect(merged.universes.map((u) => u.id)).toEqual(['u1']);
    expect(merged.activeUniverseId).toBe('u1');
    expect(merged.casualData?.u_deleted).toBeUndefined();
    expect(merged.calendarData?.u1?.aiFlashcards?.map((c) => c.id)).toEqual(['fc_2', 'fc_1']);
  });
});
