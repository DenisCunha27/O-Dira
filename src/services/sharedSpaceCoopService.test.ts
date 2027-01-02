import { describe, expect, it } from 'vitest';
import { createEmptyVault } from '../core/data/settingsDefaults';
import {
  applySharedSpaceBundleToVault,
  extractSharedSpaceBundle,
  generateSpaceShareCode,
  normalizeShareCode,
  parseSharedSpaceMembers,
} from './sharedSpaceCoopService';

describe('O-Dirã — Código de Espaço Compartilhado & Co-op Simultâneo (Abas Independentes)', () => {
  it('gera e normaliza códigos de compartilhamento válidos para Firestore (ODIRA-XXXXXX)', () => {
    const code = generateSpaceShareCode();
    expect(code).toMatch(/^ODIRA-[A-Z2-9]{6}$/);
    expect(normalizeShareCode('  odira-ab12cd  ')).toBe('ODIRA-AB12CD');
    expect(normalizeShareCode('ab12cd')).toBe('ODIRA-AB12CD');
    expect(normalizeShareCode('')).toBe('');
  });

  it('extrai apenas os dados do espaço compartilhado e mescla no cofre remoto preservando os outros espaços e sem sobrescrever abas locais', () => {
    const vaultA = createEmptyVault();
    const spaceId = 'space-shared-1';
    vaultA.universes.push({
      id: spaceId,
      name: 'Estúdio Co-op',
      tagline: 'Compartilhado',
      genre: 'Fantasia',
      calendarName: 'Padrão',
      description: 'Espaço em equipe',
      eras: [],
      shareCode: 'ODIRA-ABC123',
      createdAt: '2027-01-02T10:00:00.000Z',
      updatedAt: '2027-01-02T10:00:00.000Z',
    });
    vaultA.characterAvatars = [
      {
        id: 'av-1',
        universeId: spaceId,
        name: 'Lyra',
        hairColor: '#ff88aa',
        skinTone: '#f5d0b5',
        createdAt: '2027-01-02T10:00:00.000Z',
        updatedAt: '2027-01-02T10:05:00.000Z',
      } as unknown as NonNullable<typeof vaultA.characterAvatars>[number],
    ];

    const bundle = extractSharedSpaceBundle(vaultA, spaceId);
    expect(bundle).not.toBeNull();
    expect(bundle!.universe.id).toBe(spaceId);
    expect(bundle!.characterAvatars.length).toBe(1);

    // Usuário B já tem seu próprio espaço privado e entra no espaço compartilhado
    const vaultB = createEmptyVault();
    vaultB.universes.push({
      id: 'space-private-b',
      name: 'Meu Espaço Privado',
      tagline: '',
      genre: '',
      calendarName: '',
      description: '',
      eras: [],
      createdAt: '2027-01-02T09:00:00.000Z',
      updatedAt: '2027-01-02T09:00:00.000Z',
    });

    const mergedB = applySharedSpaceBundleToVault(vaultB, bundle!, 'ODIRA-ABC123');
    // Espaço privado de B permanece intacto
    expect(mergedB.universes.some((u) => u.id === 'space-private-b')).toBe(true);
    // Espaço compartilhado entra no cofre de B com shareCode preservado e avatares sincronizados
    const sharedInB = mergedB.universes.find((u) => u.id === spaceId);
    expect(sharedInB?.shareCode).toBe('ODIRA-ABC123');
    expect((mergedB.characterAvatars ?? []).some((a) => a.id === 'av-1')).toBe(true);
    // Não altera o activeUniverseId local de B (navegação/abas permanecem 100% independentes!)
    expect(mergedB.activeUniverseId).toBe(vaultB.activeUniverseId);
  });

  it('faz parse seguro da lista de membros do espaço compartilhado', () => {
    const parsed = parseSharedSpaceMembers(
      JSON.stringify([
        { uid: 'u1', name: 'Alice', joinedAtMs: 1000 },
        { uid: 'u2', name: 'Bruno', joinedAtMs: 2000 },
      ]),
    );
    expect(parsed).toHaveLength(2);
    expect(parsed[1].name).toBe('Bruno');
    expect(parseSharedSpaceMembers('invalid')).toEqual([]);
  });
});
