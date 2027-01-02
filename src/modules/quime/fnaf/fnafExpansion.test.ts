import { describe, expect, it } from 'vitest';
import { FNAF_PIZZERIA_MAP } from '../data/fnafPizzeriaMap';
import { QUIME_MAPS } from '../data/mapRegistry';
import { PIZZERIA_FOREST_MAP } from '../data/pizzeriaForestMap';
import { VILA_QUIME_MAP } from '../data/vilaQuimeMap';
import {
  isPointInPortal,
  isPortalTargetValid,
  isTileWalkable,
  resolveArrivalTile,
} from '../mapIntegrity';
import { canUserEditQuimeMap } from '../multiplayerHub';
import { QUIME_ADMIN_EMAIL } from '../types';
import { FNAF_ANIMATRONIC_ORDER, FNAF_ROOMS } from './fnafData';
import {
  applyShiftClientAction,
  calculateShiftVictoryTokens,
  createInitialShiftState,
  stepFnafShiftState,
} from './fnafShiftEngine';

describe('Expansão FNaF no Quimê — Mapas, Portais, Permissões e Motor de Turno', () => {
  it('conecta Vila Centro -> Portal Oeste -> Floresta da Pizzaria -> Freddy Fazbear Pizza sem loop de portal', () => {
    const westPortal = VILA_QUIME_MAP.portals?.find((p) => p.targetMapId === 'pizzeria_forest');
    expect(westPortal).toBeDefined();
    expect(isPortalTargetValid(westPortal!, QUIME_MAPS).valid).toBe(true);

    const forestArrival = resolveArrivalTile(
      PIZZERIA_FOREST_MAP,
      westPortal!.targetTx,
      westPortal!.targetTy,
      westPortal!.targetDirection
    );
    expect(isTileWalkable(PIZZERIA_FOREST_MAP, forestArrival.tx, forestArrival.ty)).toBe(true);

    const backEastPortal = PIZZERIA_FOREST_MAP.portals?.find(
      (p) => p.targetMapId === 'vila-quime-pracinha'
    );
    expect(backEastPortal).toBeDefined();
    expect(isPortalTargetValid(backEastPortal!, QUIME_MAPS).valid).toBe(true);
    const vilaReturn = resolveArrivalTile(
      VILA_QUIME_MAP,
      backEastPortal!.targetTx,
      backEastPortal!.targetTy,
      backEastPortal!.targetDirection
    );
    expect(isTileWalkable(VILA_QUIME_MAP, vilaReturn.tx, vilaReturn.ty)).toBe(true);
    expect(
      isPointInPortal(
        (vilaReturn.tx + 0.5) * 48,
        (vilaReturn.ty + 0.5) * 48,
        westPortal!,
        48
      )
    ).toBe(false);

    const enterPizzeria = PIZZERIA_FOREST_MAP.portals?.find(
      (p) => p.targetMapId === 'fnaf_pizzeria'
    );
    expect(enterPizzeria).toBeDefined();
    expect(isPortalTargetValid(enterPizzeria!, QUIME_MAPS).valid).toBe(true);

    const pizzeriaArrival = resolveArrivalTile(
      FNAF_PIZZERIA_MAP,
      enterPizzeria!.targetTx,
      enterPizzeria!.targetTy,
      enterPizzeria!.targetDirection
    );
    expect(isTileWalkable(FNAF_PIZZERIA_MAP, pizzeriaArrival.tx, pizzeriaArrival.ty)).toBe(true);

    const exitPizzeria = FNAF_PIZZERIA_MAP.portals?.find(
      (p) => p.targetMapId === 'pizzeria_forest'
    );
    expect(exitPizzeria).toBeDefined();
    expect(isPortalTargetValid(exitPizzeria!, QUIME_MAPS).valid).toBe(true);
  });

  it('libera edição local completa da pizzaria (com tileset Fazbear_B e props editáveis), mantendo Vila Centro restrita ao Admin', () => {
    expect(PIZZERIA_FOREST_MAP.isIndoor).toBe(false);
    expect(FNAF_PIZZERIA_MAP.isIndoor).toBe(true);
    expect(FNAF_PIZZERIA_MAP.tilesets.some((t) => t.id === 'Fazbear_B')).toBe(true);
    expect(FNAF_PIZZERIA_MAP.propsYSort.some((p) => p.sheet === 'Fazbear_B')).toBe(true);

    const normalUser = { uid: 'user-123', email: 'visitante@teste.com' };
    const adminUser = { uid: 'admin-1', email: QUIME_ADMIN_EMAIL };

    // Pizzaria liberada para editar (mesmo offline/local ou usuário comum)
    expect(canUserEditQuimeMap(FNAF_PIZZERIA_MAP, null)).toBe(true);
    expect(canUserEditQuimeMap(FNAF_PIZZERIA_MAP, normalUser)).toBe(true);
    expect(canUserEditQuimeMap(PIZZERIA_FOREST_MAP, normalUser)).toBe(true);

    // Vila Centro continua protegida exclusivamente para o Admin
    expect(canUserEditQuimeMap(VILA_QUIME_MAP, null)).toBe(false);
    expect(canUserEditQuimeMap(VILA_QUIME_MAP, normalUser)).toBe(false);
    expect(canUserEditQuimeMap(VILA_QUIME_MAP, adminUser)).toBe(true);
  });

  it('possui todas as 13 salas com bounds isolados e coordenadas válidas dentro de fnaf_pizzeria para o CCTV ultra-próximo', () => {
    for (const room of Object.values(FNAF_ROOMS)) {
      expect(room.camTileX).toBeGreaterThan(0);
      expect(room.camTileX).toBeLessThan(FNAF_PIZZERIA_MAP.width);
      expect(room.camTileY).toBeGreaterThan(0);
      expect(room.camTileY).toBeLessThan(FNAF_PIZZERIA_MAP.height);
      expect(room.bounds).toBeDefined();
    }
    expect(FNAF_ROOMS.kitchen.audioOnly).toBe(true);
    expect(FNAF_ROOMS.prize_corner.hasMusicBox).toBe(true);
  });

  it('simula os 7 animatrônicos originais, contra-medidas, blecaute 0% e vitória às 06:00 AM', () => {
    let state = createInitialShiftState({
      mode: 'solo',
      shiftKind: 'custom',
      nightNumber: 5,
      aiLevels: {
        freddy: 12,
        bonnie: 12,
        chica: 12,
        foxy: 15,
        puppet: 12,
        golden_freddy: 12,
        springtrap: 14,
      },
      guardCount: 1,
      upgrades: {
        aux_battery: 1,
        silent_fan: 1,
        vent_sensor: 1,
        fast_winder: 1,
        fast_reboot: 1,
      },
    });

    expect(Object.keys(state.animatronics)).toEqual(FNAF_ANIMATRONIC_ORDER);

    // Fecha Porta Esquerda e valida bloqueio da corrida do Foxy
    state = applyShiftClientAction(state, 'toggle_left_door', '', 'Guarda').state;
    expect(state.leftDoorClosed).toBe(true);
    state.animatronics.foxy.sprinting = true;
    state.animatronics.foxy.sprintProgress = 0.96;

    const afterFoxy = stepFnafShiftState(state, {
      dt: 0.2,
      watchedCameras: [],
      anyGuardMaskedOrMonitorFlipped: false,
      upgrades: {
        aux_battery: 1,
        silent_fan: 1,
        vent_sensor: 1,
        fast_winder: 1,
        fast_reboot: 1,
      },
    });
    state = afterFoxy.state;
    expect(state.status).toBe('running');
    expect(state.animatronics.foxy.sprinting).toBe(false);
    expect(state.animatronics.foxy.room).toBe('pirate_cove');

    // Golden Freddy dissipado pela Máscara do Freddy
    state.goldenFreddyActive = true;
    const afterMask = stepFnafShiftState(state, {
      dt: 0.1,
      watchedCameras: [],
      anyGuardMaskedOrMonitorFlipped: true,
      upgrades: {
        aux_battery: 0,
        silent_fan: 0,
        vent_sensor: 0,
        fast_winder: 0,
        fast_reboot: 0,
      },
    });
    expect(afterMask.state.goldenFreddyActive).toBe(false);

    // Blecaute a 0% de bateria inicia sequência do Freddy
    const drainState = structuredClone(afterMask.state);
    drainState.battery = 0.01;
    const blackoutRes = stepFnafShiftState(drainState, {
      dt: 0.2,
      watchedCameras: [],
      anyGuardMaskedOrMonitorFlipped: false,
      upgrades: {
        aux_battery: 0,
        silent_fan: 0,
        vent_sensor: 0,
        fast_winder: 0,
        fast_reboot: 0,
      },
    });
    expect(blackoutRes.state.status).toBe('blackout');
    expect(blackoutRes.state.leftDoorClosed).toBe(false);

    // Vitória às 06:00 AM concede Fichas de Turno
    const winCandidate = structuredClone(afterMask.state);
    winCandidate.elapsedSec = winCandidate.totalNightSec - 0.05;
    const winRes = stepFnafShiftState(winCandidate, {
      dt: 0.1,
      watchedCameras: [],
      anyGuardMaskedOrMonitorFlipped: false,
      upgrades: {
        aux_battery: 0,
        silent_fan: 0,
        vent_sensor: 0,
        fast_winder: 0,
        fast_reboot: 0,
      },
    });
    expect(winRes.state.status).toBe('victory');
    expect(winRes.state.hourDisplay).toBe(6);
    expect(calculateShiftVictoryTokens(winRes.state)).toBeGreaterThan(50);
  });
});
