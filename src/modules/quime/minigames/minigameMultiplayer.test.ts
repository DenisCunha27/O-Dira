import { describe, expect, it } from 'vitest';
import {
  assignOrUpdateStationSeats,
  buildMinigameStationKey,
  createSeededRng,
  generateDeterministicDinoEvent,
  getMaxSeatsForMinigame,
  getOnlineSnakeCornerSpawn,
  PLAYER_SEAT_PALETTE,
  removePlayerFromStationSeats,
  resolveActiveHostUid,
  resolveInteractableStationId,
  STATION_HOST_STALE_MS,
  type MinigameSeatMember,
} from './minigameMultiplayerService';

describe('Quimê Minigames — Estação Física Multiplayer (Tasks 2–6)', () => {
  it('sanitiza mapId (incluindo house:<uid>) e stationId em stationKey compatível com Firestore isValidId (<=128 chars)', () => {
    const keyHouse = buildMinigameStationKey(
      'house:user-alice-123',
      'hotel-table-tictactoe',
      'tictactoe',
    );
    expect(keyHouse).toMatch(/^[a-zA-Z0-9_-]{1,128}$/);
    expect(keyHouse).not.toContain(':');

    const veryLong = buildMinigameStationKey(
      'house:' + 'a'.repeat(110),
      'prop-' + 'b'.repeat(90),
      'chess',
    );
    expect(veryLong.length).toBeLessThanOrEqual(128);
    expect(veryLong).toMatch(/^[a-zA-Z0-9_-]{1,128}$/);
  });

  it('define 2 assentos (+ espectadores) para Xadrez/Velha e 4 assentos para Memória/Campo Minado/Cobra/Dino', () => {
    expect(getMaxSeatsForMinigame('chess')).toBe(2);
    expect(getMaxSeatsForMinigame('tictactoe')).toBe(2);
    expect(getMaxSeatsForMinigame('memory')).toBe(4);
    expect(getMaxSeatsForMinigame('minesweeper')).toBe(4);
    expect(getMaxSeatsForMinigame('snake')).toBe(4);
    expect(getMaxSeatsForMinigame('dino')).toBe(4);
  });

  it('atribui assentos respeitando maxSeats e coloca excedentes (3º no Xadrez, 5º na Cobra) como espectadores sem corromper seatUids', () => {
    let seats: MinigameSeatMember[] = [];
    const r1 = assignOrUpdateStationSeats(seats, 'u1', 'Alice', 2, 1000);
    expect(r1.joined).toBe(true);
    expect(r1.seatIndex).toBe(0);
    seats = r1.seats;

    const r2 = assignOrUpdateStationSeats(seats, 'u2', 'Bruno', 2, 1100);
    expect(r2.joined).toBe(true);
    expect(r2.seatIndex).toBe(1);
    expect(r2.seats[0].color).toBe(PLAYER_SEAT_PALETTE[0]);
    expect(r2.seats[1].color).toBe(PLAYER_SEAT_PALETTE[1]);
    seats = r2.seats;

    // 3º jogador no Xadrez -> espectador (joined = false, seatIndex = -1)
    const r3 = assignOrUpdateStationSeats(seats, 'u3', 'Carla', 2, 1200);
    expect(r3.joined).toBe(false);
    expect(r3.seatIndex).toBe(-1);
    expect(r3.seatUids).toEqual(['u1', 'u2']);

    // Quando u1 sai, o assento 0 fica livre e Carla pode sentar no índice 0
    const afterLeave = removePlayerFromStationSeats(seats, 'u1');
    expect(afterLeave.seatUids).toEqual(['u2']);
    expect(afterLeave.seats[0].seatIndex).toBe(1);

    const rCarlaSit = assignOrUpdateStationSeats(afterLeave.seats, 'u3', 'Carla', 2, 1300);
    expect(rCarlaSit.joined).toBe(true);
    expect(rCarlaSit.seatIndex).toBe(0);
    expect(rCarlaSit.seatUids).toEqual(['u3', 'u2']);
  });

  it('promove automaticamente o próximo jogador sentado a Host quando o Host atual sai ou fica inativo (>25s)', () => {
    const now = 100_000;
    // Host presente e recente -> mantém u1
    expect(resolveActiveHostUid(['u1', 'u2', 'u3'], 'u1', now - 4_000, now)).toBe('u1');

    // Host saiu de seatUids -> promove u2 imediatamente
    expect(resolveActiveHostUid(['u2', 'u3'], 'u1', now - 1_000, now)).toBe('u2');

    // Host ainda listado mas documento travado há mais de STATION_HOST_STALE_MS -> permite failover para outro membro
    expect(
      resolveActiveHostUid(
        ['u1', 'u2'],
        'u1',
        now - STATION_HOST_STALE_MS - 1_000,
        now,
        'u2',
      ),
    ).toBe('u2');
  });

  it('resolve stationId físico priorizando linkedPropId do objeto no mapa', () => {
    expect(
      resolveInteractableStationId({
        id: 'mg-table-chess',
        linkedPropId: 'table-chess',
      }),
    ).toBe('table-chess');

    expect(
      resolveInteractableStationId({
        id: 'arcade-custom-1',
      }),
    ).toBe('arcade-custom-1');
  });

  it('gera sequência 100% determinística de obstáculos do Dino Run a partir da mesma raceSeed', () => {
    const rngA = createSeededRng(20270102);
    const rngB = createSeededRng(20270102);
    for (let i = 0; i < 25; i++) {
      expect(rngA()).toBe(rngB());
    }

    for (let idx = 0; idx < 15; idx++) {
      const evA = generateDeterministicDinoEvent(987654, idx);
      const evB = generateDeterministicDinoEvent(987654, idx);
      expect(evA).toEqual(evB);
    }
  });

  it('posiciona até 4 cobras online em cantos distintos e seguros da arena 20x16', () => {
    const spawns = [0, 1, 2, 3].map((idx) => getOnlineSnakeCornerSpawn(idx));
    const headKeys = new Set(spawns.map((s) => `${s.segments[0].x},${s.segments[0].y}`));
    expect(headKeys.size).toBe(4);
    for (const sp of spawns) {
      expect(sp.segments.length).toBe(3);
      for (const seg of sp.segments) {
        expect(seg.x).toBeGreaterThanOrEqual(0);
        expect(seg.x).toBeLessThan(20);
        expect(seg.y).toBeGreaterThanOrEqual(0);
        expect(seg.y).toBeLessThan(16);
      }
    }
  });

  it('mapeia assentos e permissão de turno para Xadrez e Jogo da Velha Online (2p + espectadores)', async () => {
    const { canActInTwoPlayerTurn, resolveTwoPlayerSeatRole } = await import(
      './minigameMultiplayerService'
    );

    expect(resolveTwoPlayerSeatRole(0)).toBe('p1');
    expect(resolveTwoPlayerSeatRole(1)).toBe('p2');
    expect(resolveTwoPlayerSeatRole(-1)).toBe('spectator');
    expect(resolveTwoPlayerSeatRole(2)).toBe('spectator');

    // Somente P1 age no turno 0 ('w' / 'X'), somente P2 age no turno 1 ('b' / 'O'), espectador nunca age
    expect(canActInTwoPlayerTurn(0, 0, true)).toBe(true);
    expect(canActInTwoPlayerTurn(0, 1, true)).toBe(false);
    expect(canActInTwoPlayerTurn(1, 1, true)).toBe(true);
    expect(canActInTwoPlayerTurn(-1, 0, true)).toBe(false);
    // Se ainda não há 2 jogadores sentados, aguarda oponente antes de mover
    expect(canActInTwoPlayerTurn(0, 0, false)).toBe(false);
  });

  it('gira turnos de 2 a 4 jogadores na Memória Online (mantém turno ao acertar par e avança ao errar, pulando assentos vazios)', async () => {
    const { advanceMultiSeatTurn, scaleCoopRpgBossAndHeroHp } = await import(
      './minigameMultiplayerService'
    );

    // Assentos ocupados: [0, 2, 3] (ex.: assento 1 saiu)
    expect(advanceMultiSeatTurn([0, 2, 3], 0, true)).toBe(0); // acertou par -> joga de novo!
    expect(advanceMultiSeatTurn([0, 2, 3], 0, false)).toBe(2); // errou -> vai p/ assento 2
    expect(advanceMultiSeatTurn([0, 2, 3], 2, false)).toBe(3); // errou -> vai p/ assento 3
    expect(advanceMultiSeatTurn([0, 2, 3], 3, false)).toBe(0); // errou -> volta p/ assento 0

    // Raid Co-op RPG escala HP da equipe e do chefe conforme 2..4 jogadores
    const solo = scaleCoopRpgBossAndHeroHp(120, 1);
    const party3 = scaleCoopRpgBossAndHeroHp(120, 3);
    expect(solo).toEqual({ heroMaxHp: 100, bossMaxHp: 120 });
    expect(party3.heroMaxHp).toBe(170);
    expect(party3.bossMaxHp).toBeGreaterThan(120);
  });

  it('ordena o pódio da corrida Dino Run 2-4p priorizando sobreviventes ou maior pontuação final', async () => {
    const { rankDinoRaceRunners } = await import('./minigameMultiplayerService');
    const ranked = rankDinoRaceRunners([
      { uid: 'u1', name: 'Alice', seatIndex: 0, score: 420, alive: false },
      { uid: 'u2', name: 'Bruno', seatIndex: 1, score: 680, alive: false },
      { uid: 'u3', name: 'Carla', seatIndex: 2, score: 510, alive: true },
    ]);
    // Ranking por pontuação decrescente (em caso de empate, sobrevivente fica na frente)
    expect(ranked.map((r) => r.uid)).toEqual(['u2', 'u3', 'u1']);
  });
});
