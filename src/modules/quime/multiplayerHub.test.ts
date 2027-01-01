import { describe, expect, it } from 'vitest';
import { AREA_RESIDENCIAL_MAP } from './data/areaResidencialMap';
import { CABANA_INTERIOR_MAP } from './data/cabanaInteriorMap';
import { CASA_PADRAO_INTERIOR_MAP } from './data/casaPadraoInteriorMap';
import { VILA_QUIME_MAP } from './data/vilaQuimeMap';
import {
  buildMultiplayerResidentialMap,
  canUserEditQuimeMap,
  createInitialUserHouseMap,
  isQuimeAdminUser,
  makeHouseMapId,
  resolveDisplayName,
} from './multiplayerHub';
import type { QuimeHouseRecord } from './types';

describe('Quimê Fase 5B — Permissões, Lotes Residenciais e Casas por UID', () => {
  const adminUser = { uid: 'admin-uid-1', email: 'orlandocunhagraf@gmail.com' };
  const playerA = { uid: 'user-alice-123', email: 'alice@example.com' };
  const playerB = { uid: 'user-bruno-456', email: 'bruno@example.com' };

  it('reconhece exclusivamente orlandocunhagraf@gmail.com como Admin global', () => {
    expect(isQuimeAdminUser('orlandocunhagraf@gmail.com')).toBe(true);
    expect(isQuimeAdminUser('  OrlandoCunhaGraf@gmail.com ')).toBe(true);
    expect(isQuimeAdminUser('alice@example.com')).toBe(false);
    expect(isQuimeAdminUser(null)).toBe(false);
  });

  it('bloqueia usuários comuns e deslogados de editar a Vila Centro, Hotel, Área Residencial e Casa Modelo', () => {
    for (const publicMap of [
      VILA_QUIME_MAP,
      CABANA_INTERIOR_MAP,
      AREA_RESIDENCIAL_MAP,
      CASA_PADRAO_INTERIOR_MAP,
    ]) {
      expect(canUserEditQuimeMap(publicMap, null)).toBe(false);
      expect(canUserEditQuimeMap(publicMap, playerA)).toBe(false);
      expect(canUserEditQuimeMap(publicMap, playerB)).toBe(false);
      // Apenas o Admin tem permissão nos mapas públicos
      expect(canUserEditQuimeMap(publicMap, adminUser)).toBe(true);
    }
  });

  it('libera edição de casa exclusivamente para o próprio dono (uid) ou Admin, bloqueando visitantes', () => {
    const aliceHouse = createInitialUserHouseMap(playerA.uid, 'Alice', 0);

    expect(aliceHouse.id).toBe(makeHouseMapId(playerA.uid));
    expect(canUserEditQuimeMap(aliceHouse, playerA)).toBe(true);
    expect(canUserEditQuimeMap(aliceHouse, playerB)).toBe(false);
    expect(canUserEditQuimeMap(aliceHouse, null)).toBe(false);
    expect(canUserEditQuimeMap(aliceHouse, adminUser)).toBe(true);
  });

  it('gera Área Residencial multiplayer com placas nominais, portais visitáveis e expansão automática (>4 lotes)', () => {
    const houses: Record<string, QuimeHouseRecord> = {};
    for (let i = 0; i < 5; i++) {
      const uid = `resident-${i}`;
      houses[uid] = {
        ownerUid: uid,
        ownerName: `Morador ${i + 1}`,
        lotIndex: i,
        roofHue: (i * 55) % 360,
        map: createInitialUserHouseMap(uid, `Morador ${i + 1}`, i),
        updatedAtMs: Date.now(),
      };
    }

    const resMap = buildMultiplayerResidentialMap(AREA_RESIDENCIAL_MAP, houses, 'resident-2');
    // 5 lotes -> 3 fileiras -> altura expandida de 24 para 32 tiles
    expect(resMap.height).toBe(32);

    // Todos os 5 portais de visita + portal sul de retorno para a Vila existem
    expect(resMap.portals?.some((p) => p.targetMapId === 'vila-quime-pracinha')).toBe(true);
    for (let i = 0; i < 5; i++) {
      const targetId = makeHouseMapId(`resident-${i}`);
      expect(resMap.portals?.some((p) => p.targetMapId === targetId)).toBe(true);
    }

    // Placa da própria casa destaca "(Sua Casa!)"
    const ownPlaque = resMap.interactables?.find((it) =>
      it.lines.some((ln) => ln.includes('Morador 3 (Sua Casa!)'))
    );
    expect(ownPlaque).toBeDefined();

    // Lote livre #6 exibe plaquinha de VENDE-SE (sem casa vazia)
    const forSaleSign = resMap.interactables?.find((it) => it.id === 'for-sale-lot-5');
    expect(forSaleSign).toBeDefined();
    expect(forSaleSign?.label).toContain('VENDE-SE');
  });

  it('prioriza o nome de exibição customizado sobre o nome da conta', () => {
    expect(resolveDisplayName('Luma', 'Alice Google', 'alice@gmail.com')).toBe('Luma');
    expect(resolveDisplayName('Viajante', 'Alice Google', 'alice@gmail.com')).toBe('Alice Google');
    expect(resolveDisplayName('', '', 'alice@gmail.com')).toBe('alice');
  });
});
