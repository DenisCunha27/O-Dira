import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  db,
  guardFirestoreWrite,
  isFirestoreCircuitOpen,
} from '../../services/firebaseClient';
import { AREA_RESIDENCIAL_MAP } from './data/areaResidencialMap';
import { CASA_PADRAO_INTERIOR_MAP } from './data/casaPadraoInteriorMap';
import { normalizeHue } from './hueCache';
import { normalizeMapLights, sanitizeMapInteractables } from './mapIntegrity';
import { cloneData } from './storage';
import {
  QUIME_ADMIN_EMAIL,
  type CharacterLayerRecipe,
  type LocalPlayerPose,
  type MapInteractable,
  type MapLightObject,
  type MapPortal,
  type MapPropInstance,
  type NpcEmoteKind,
  type PlayerAppearance,
  type QuimeHouseRecord,
  type QuimeMapData,
  type RemotePlayerSnapshot,
  type TileRef,
  type TimeOfDay,
  type WeatherKind,
} from './types';

export const HOUSE_MAP_PREFIX = 'house:';
const PRESENCE_THROTTLE_MS = 135;
const PRESENCE_HEARTBEAT_MS = 14_000;
const PRESENCE_TTL_MS = 38_000;

const LOT_ROOF_HUES: ReadonlyArray<number> = [0, 155, 285, 330, 40, 205, 115, 250];

export function isQuimeAdminUser(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === QUIME_ADMIN_EMAIL);
}

export function makeHouseMapId(ownerUid: string): string {
  return `${HOUSE_MAP_PREFIX}${ownerUid}`;
}

export function getHouseOwnerUidFromMap(mapOrId: QuimeMapData | string): string | null {
  const id = typeof mapOrId === 'string' ? mapOrId : mapOrId.id;
  if (id.startsWith(HOUSE_MAP_PREFIX)) {
    const uid = id.slice(HOUSE_MAP_PREFIX.length).trim();
    return uid || null;
  }
  if (typeof mapOrId !== 'string' && mapOrId.ownerUid && mapOrId.ownerUid !== 'local-player') {
    return mapOrId.ownerUid;
  }
  return null;
}

/**
 * Regra estrita de permissões de edição da Fase 5B:
 * 1. `orlandocunhagraf@gmail.com` -> acesso total em TODOS os mapas públicos/globais e casas.
 * 2. Usuário comum autenticado -> acesso EXCLUSIVO dentro do interior da sua própria casa (`house:<uid>`).
 * 3. Cidade, Vila Centro, Hotel, Tenda, Área Residencial, exteriores e casas de terceiros -> BLOQUEADOS.
 */
export function canUserEditQuimeMap(
  map: QuimeMapData,
  user: { uid?: string | null; email?: string | null } | null
): boolean {
  // Pizzaria FNaF (e Floresta da Pizzaria) liberadas para edição e customização local;
  // publicação global na nuvem continua restrita ao Admin em publishGlobalMapAsAdmin.
  if (map.id === 'fnaf_pizzeria' || map.id === 'pizzeria_forest') {
    return true;
  }
  if (!user) return false;
  if (isQuimeAdminUser(user.email)) return true;
  const houseOwner = getHouseOwnerUidFromMap(map);
  return Boolean(user.uid && houseOwner && houseOwner === user.uid);
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export function getLotOriginCoords(lotIndex: number): { x: number; y: number; doorTx: number; doorTy: number } {
  const col = lotIndex % 2;
  const row = Math.floor(lotIndex / 2);
  const x = col === 0 ? 7 : 22;
  const y = 3.0 + row * 8;
  return {
    x,
    y,
    doorTx: x + 2.0,
    doorTy: y + 4.85,
  };
}

/**
 * Cria o interior inicial da casa de um jogador clonando o molde oficial (`cabana-interior.json`)
 * e vinculando o portal de saída exatamente à porta do seu lote na Área Residencial.
 */
export function createInitialUserHouseMap(
  ownerUid: string,
  ownerName: string,
  lotIndex: number
): QuimeMapData {
  const mapId = makeHouseMapId(ownerUid);
  const base = cloneData(CASA_PADRAO_INTERIOR_MAP);
  const { doorTx, doorTy } = getLotOriginCoords(lotIndex);
  const cleanName = ownerName.trim().slice(0, 40) || 'Morador';

  base.id = mapId;
  base.mapId = mapId;
  base.ownerUid = ownerUid;
  base.name = `Casa de ${cleanName}`;
  base.isIndoor = true;
  base.portals = [
    {
      id: 'exit-user-house',
      tx: 5,
      ty: 9.729166666666666,
      tw: 2,
      th: 0.6,
      targetMapId: AREA_RESIDENCIAL_MAP.id,
      targetTx: doorTx + 0.5,
      targetTy: doorTy + 1.15,
      targetDirection: 'down',
      label: 'Sair para Área Residencial',
    },
  ];
  return normalizeMapLights(sanitizeMapInteractables(base));
}

export function resolveDisplayName(
  preferredName?: string | null,
  fallbackAccountName?: string | null,
  fallbackEmail?: string | null
): string {
  const cleanPreferred = preferredName?.trim();
  if (cleanPreferred && cleanPreferred.toLowerCase() !== 'viajante') {
    return cleanPreferred.slice(0, 60);
  }
  const cleanAccount = fallbackAccountName?.trim();
  if (cleanAccount) return cleanAccount.slice(0, 60);
  const emailPrefix = fallbackEmail?.split('@')[0]?.trim();
  if (emailPrefix) return emailPrefix.slice(0, 60);
  return cleanPreferred?.slice(0, 60) || 'Viajante';
}

function buildForSaleLotProps(lotIndex: number, signText: string): MapPropInstance[] {
  const { x, y } = getLotOriginCoords(lotIndex);
  const prefix = `for-sale-lot-${lotIndex}`;
  return [
    // Estacas/canteiro vazio aguardando casa do morador
    {
      id: `${prefix}-stake-l`,
      sheet: 'Outside_B',
      tx: 12,
      ty: 1,
      tw: 1,
      th: 1,
      x: x + 0.1,
      y: y + 2.2,
    },
    {
      id: `${prefix}-stake-r`,
      sheet: 'Outside_B',
      tx: 12,
      ty: 1,
      tw: 1,
      th: 1,
      x: x + 2.2,
      y: y + 2.2,
    },
    // Plaquinha VENDE-SE interativa
    {
      id: `${prefix}-sign`,
      sheet: 'Outside_B',
      tx: 9,
      ty: 1,
      tw: 1,
      th: 1,
      x: x + 1.15,
      y: y + 2.1,
      shadow: true,
      objectAction: 'sign',
      description: signText,
      collision: { ox: 10, oy: 20, w: 28, h: 22 },
    },
  ];
}

function buildDynamicLotProps(
  lotIndex: number,
  roofHue: number,
  signText: string
): MapPropInstance[] {
  const { x, y } = getLotOriginCoords(lotIndex);
  const prefix = `dyn-lot-${lotIndex + 1}`;
  const houseHue = roofHue || 330;
  // Exatamente as peças da casa antiga da personagem em `vila-quime-pracinha.json` (ancoradas em x=17, y=3)
  return [
    {
      id: `${prefix}-roof-l`,
      sheet: 'Outside_C',
      tx: 8,
      ty: 3,
      tw: 2,
      th: 3,
      x,
      y,
      hue: houseHue,
      shadow: true,
      sortYOffset: 180,
      collision: { ox: 4, oy: 72, w: 92, h: 68 },
    },
    {
      id: `${prefix}-roof-r`,
      sheet: 'Outside_C',
      tx: 9,
      ty: 3,
      tw: 2,
      th: 3,
      x: x + 2,
      y,
      hue: houseHue,
      shadow: true,
      sortYOffset: 180,
      collision: { ox: 0, oy: 72, w: 92, h: 68 },
    },
    {
      id: `${prefix}-win`,
      sheet: 'Outside_B',
      tx: 7,
      ty: 12,
      tw: 1,
      th: 2,
      x: x + 0.5,
      y: y + 2.9166666666666667,
      hue: houseHue,
      shadow: true,
      sortYOffset: 76,
    },
    {
      id: `${prefix}-door`,
      sheet: 'Outside_B',
      tx: 2,
      ty: 14,
      tw: 1,
      th: 2,
      x: x + 2.2708333333333335,
      y: y + 3.4375,
      hue: houseHue,
      shadow: true,
      sortYOffset: 76,
    },
    {
      id: `${prefix}-planter`,
      sheet: 'Outside_B',
      tx: 14,
      ty: 4,
      tw: 1,
      th: 1,
      x: x + 1.2916666666666667,
      y: y + 4.583333333333333,
      hue: 355,
      shadow: true,
      collision: { ox: 10, oy: 18, w: 28, h: 24 },
    },
    {
      id: `${prefix}-sign`,
      sheet: 'Outside_B',
      tx: 9,
      ty: 1,
      tw: 1,
      th: 1,
      x: x + 3.85,
      y: y + 4.2,
      shadow: true,
      objectAction: 'sign',
      description: signText,
      collision: { ox: 10, oy: 20, w: 28, h: 22 },
    },
  ];
}

/**
 * Monta dinamicamente a Área Residencial com todos os lotes reivindicados pelos jogadores,
 * placas nominais nas portas, portais visitáveis (`house:<uid>`) e expansão limpa da rua caso > 4 lotes!
 */
export function buildMultiplayerResidentialMap(
  baseTemplate: QuimeMapData,
  houses: Record<string, QuimeHouseRecord>,
  currentUid?: string | null
): QuimeMapData {
  const houseList = Object.values(houses).sort((a, b) => a.lotIndex - b.lotIndex);
  const maxLotIdx = houseList.reduce((acc, h) => Math.max(acc, h.lotIndex), 3);
  const totalRows = Math.max(2, Math.floor(maxLotIdx / 2) + 1);
  const totalLots = totalRows * 2;
  const mapW = Math.max(32, baseTemplate.width || 32);
  const mapH = Math.max(baseTemplate.height || 24, 8 + totalRows * 8); // Expande se > 4 lotes

  const grass: TileRef = { sheet: 'Outside_A5', tx: 0, ty: 2 };
  const grassAlt: TileRef = { sheet: 'Outside_A5', tx: 4, ty: 2 };
  const cobble: TileRef = { sheet: 'Outside_A5', tx: 0, ty: 4 };
  const stepStone: TileRef = { sheet: 'Outside_B', tx: 12, ty: 1 };
  const flowerPink: TileRef = { sheet: 'Outside_B', tx: 9, ty: 4 };
  const flowerBlue: TileRef = { sheet: 'Outside_B', tx: 10, ty: 4 };
  const flowerGold: TileRef = { sheet: 'Outside_B', tx: 11, ty: 4 };

  // Preserva o terreno editado pelo Admin; preenche apenas linhas novas se o mapa expandir
  const ground: Array<Array<TileRef | null>> = Array.from({ length: mapH }, (_, y) => {
    const existingRow = baseTemplate.ground?.[y];
    if (existingRow && existingRow.length > 0) {
      return Array.from({ length: mapW }, (__, x) =>
        existingRow[x]
          ? { ...existingRow[x]! }
          : (x * 3 + y * 5) % 7 === 0
            ? { ...grassAlt }
            : { ...grass }
      );
    }
    return Array.from({ length: mapW }, (__, x) =>
      (x * 3 + y * 5) % 7 === 0 ? { ...grassAlt } : { ...grass }
    );
  });

  const groundDetails: Array<Array<TileRef | null>> = Array.from({ length: mapH }, (_, y) => {
    const existingRow = baseTemplate.groundDetails?.[y];
    return Array.from({ length: mapW }, (__, x) =>
      existingRow?.[x] ? { ...existingRow[x]! } : null
    );
  });

  // Se o mapa precisou expandir além da altura base, desenha apenas a rua extra
  const baseH = baseTemplate.height || 0;
  if (mapH > baseH) {
    for (let y = baseH; y < mapH; y++) {
      ground[y][15] = { ...cobble };
      ground[y][16] = { ...cobble };
    }
    for (let r = Math.floor(Math.max(0, baseH - 8) / 8); r < totalRows; r++) {
      const streetY = 9 + r * 8;
      if (streetY >= baseH && streetY < mapH) {
        for (let x = 5; x <= 26; x++) {
          ground[streetY][x] = { ...cobble };
        }
      }
      if (streetY - 1 >= baseH && streetY - 1 < mapH) {
        groundDetails[streetY - 1][8] = { ...stepStone };
        groundDetails[streetY - 1][23] = { ...stepStone };
      }
      if (streetY + 1 >= baseH && streetY + 1 < mapH) {
        groundDetails[streetY + 1][12] = r % 2 === 0 ? { ...flowerPink } : { ...flowerGold };
        groundDetails[streetY + 1][19] = r % 2 === 0 ? { ...flowerBlue } : { ...flowerPink };
      }
    }
  }

  const byLot = new Map<number, QuimeHouseRecord>();
  for (const h of houseList) {
    byLot.set(h.lotIndex, h);
  }

  const isDynamicLotPropId = (id: string) =>
    id.startsWith('dyn-lot-') || id.startsWith('for-sale-lot-') || /^lot-[1-4]-/.test(id);
  const isDynamicLotInteractableId = (id: string) =>
    id.startsWith('int-dyn-lot-') || id.startsWith('for-sale-lot-') || /^int-lot[1-4]-sign$/.test(id);
  const isDynamicLotLightId = (id: string) =>
    id.startsWith('res-lot-light-') || /^res-light-lot[1-4]$/.test(id);
  const isDynamicLotPortalId = (id: string) =>
    id.startsWith('enter-house-') || id === 'enter-casa-padrao';

  // Mantém TODOS os props, luzes, interações e portais customizados/editados pelo Admin
  const propsYSort: MapPropInstance[] = (baseTemplate.propsYSort ?? []).filter(
    (p) => !isDynamicLotPropId(p.id)
  );
  const interactables: MapInteractable[] = (baseTemplate.interactables ?? []).filter(
    (it) => !isDynamicLotInteractableId(it.id)
  );
  const lights: MapLightObject[] = (baseTemplate.lights ?? []).filter(
    (l) => !isDynamicLotLightId(l.id)
  );
  const portals: MapPortal[] = (baseTemplate.portals ?? []).filter(
    (p) => !isDynamicLotPortalId(p.id)
  );

  // Garante o portal de retorno ao Sul para a Vila do Quimê caso não exista no template
  if (!portals.some((p) => p.id === 'south-to-vila' || p.targetMapId === 'vila-quime-pracinha')) {
    portals.push({
      id: 'south-to-vila',
      tx: 15,
      ty: mapH - 0.9,
      tw: 2,
      th: 0.85,
      targetMapId: 'vila-quime-pracinha',
      targetTx: 18.5,
      targetTy: 1.65,
      targetDirection: 'down',
      label: 'Voltar para Vila do Quimê',
    });
  }

  for (let idx = 0; idx < totalLots; idx++) {
    const house = byLot.get(idx);
    const { x, y, doorTx, doorTy } = getLotOriginCoords(idx);
    const lotNumber = String(idx + 1).padStart(2, '0');
    const roofHue = house ? house.roofHue : LOT_ROOF_HUES[idx % LOT_ROOF_HUES.length];
    const isMine = Boolean(house && currentUid && house.ownerUid === currentUid);

    if (house) {
      const houseHue = roofHue || 330;
      const wallRows: ReadonlyArray<ReadonlyArray<{ tx: number; ty: number }>> = [
        [{ tx: 5, ty: 0 }, { tx: 6, ty: 0 }, { tx: 6, ty: 0 }, { tx: 7, ty: 0 }], // dy = 2 (parede sup.)
        [{ tx: 5, ty: 0 }, { tx: 6, ty: 0 }, { tx: 6, ty: 0 }, { tx: 7, ty: 0 }], // dy = 3 (parede meio)
        [{ tx: 3, ty: 3 }, { tx: 3, ty: 3 }, { tx: 3, ty: 3 }, { tx: 3, ty: 3 }], // dy = 4 (base parede)
      ];
      wallRows.forEach((rowTiles, rIdx) => {
        const gy = Math.round(y) + 2 + rIdx;
        if (!ground[gy]) return;
        rowTiles.forEach((wt, cIdx) => {
          const gx = Math.round(x) + cIdx;
          if (gx >= 0 && gx < mapW) {
            ground[gy][gx] = { sheet: 'Outside_A5', tx: wt.tx, ty: wt.ty, hue: houseHue };
          }
        });
      });
      // Degrau/tapete da porta exato de `vila-quime-pracinha.json` (dx=2, dy=5)
      const stepY = Math.round(y) + 5;
      const stepX = Math.round(x) + 2;
      if (groundDetails[stepY] && stepX >= 0 && stepX < mapW) {
        groundDetails[stepY][stepX] = { sheet: 'Outside_B', tx: 11, ty: 5 };
      }

      const signText = `LOTE ${lotNumber} — Casa de ${house.ownerName}${isMine ? ' (Sua Casa!)' : ' · Visitas abertas'}`;
      propsYSort.push(...buildDynamicLotProps(idx, roofHue, signText));

      interactables.push({
        id: `int-dyn-lot-${idx + 1}-sign`,
        label: `Placa: Casa de ${house.ownerName}`,
        tx: x + 3.75,
        ty: y + 2.9,
        radiusPx: 68,
        objectAction: 'sign',
        linkedPropId: `dyn-lot-${idx + 1}-sign`,
        lines: [signText],
      });

      lights.push({
        id: `res-lot-light-${idx + 1}`,
        x: x + 1.5,
        y: y + 3.0,
        radius: 96,
        hue: 25,
        intensity: 0.4,
      });

      portals.push({
        id: `enter-house-${house.ownerUid}`,
        tx: doorTx,
        ty: doorTy,
        tw: 1.2,
        th: 0.85,
        targetMapId: makeHouseMapId(house.ownerUid),
        targetTx: 5.5,
        targetTy: 7.4,
        targetDirection: 'up',
        label: isMine ? 'Entrar na Sua Casa' : `Visitar Casa de ${house.ownerName}`,
      });
    } else {
      const signText = `VENDE-SE · LOTE ${lotNumber} — Pressione E para posicionar sua casa aqui!`;
      propsYSort.push(...buildForSaleLotProps(idx, signText));

      interactables.push({
        id: `for-sale-lot-${idx}`,
        label: `VENDE-SE (Lote ${lotNumber})`,
        tx: x + 1.65,
        ty: y + 2.6,
        radiusPx: 76,
        objectAction: 'sign',
        linkedPropId: `for-sale-lot-${idx}-sign`,
        lines: [signText],
      });
    }
  }

  // Apenas se o mapa base estiver totalmente vazio (ex.: sem árvores/lâmpadas), popula decoração inicial
  if (propsYSort.every((p) => isDynamicLotPropId(p.id))) {
    for (let r = 0; r < totalRows; r++) {
      const lampY = 7.6 + r * 8;
      propsYSort.push(
        {
          id: `res-lamp-l-${r}`,
          sheet: 'Outside_B',
          tx: 0,
          ty: 3,
          tw: 1,
          th: 2,
          x: 14,
          y: lampY,
          hue: 330,
          collision: { ox: 14, oy: 64, w: 20, h: 22 },
        },
        {
          id: `res-lamp-r-${r}`,
          sheet: 'Outside_B',
          tx: 0,
          ty: 3,
          tw: 1,
          th: 2,
          x: 17,
          y: lampY,
          hue: 330,
          collision: { ox: 14, oy: 64, w: 20, h: 22 },
        }
      );
      lights.push(
        { id: `res-ave-l-${r}`, x: 14.5, y: lampY + 0.6, radius: 112, hue: 0, intensity: 0.46 },
        { id: `res-ave-r-${r}`, x: 17.5, y: lampY + 0.6, radius: 112, hue: 0, intensity: 0.46 }
      );
    }

    propsYSort.push(
      {
        id: 'res-bench-north',
        sheet: 'Inside_B',
        tx: 0,
        ty: 14,
        tw: 2,
        th: 1,
        x: 14.5,
        y: 3.2,
        shadow: true,
        objectAction: 'seat',
        collision: { ox: 6, oy: 18, w: 84, h: 24 },
      },
      {
        id: 'res-welcome-sign',
        sheet: 'Outside_B',
        tx: 9,
        ty: 1,
        tw: 1,
        th: 1,
        x: 17.3,
        y: mapH - 3.7,
        shadow: true,
        objectAction: 'sign',
        description: 'ÁREA RESIDENCIAL — Casas dos Moradores · Sul: Vila do Quimê.',
        collision: { ox: 10, oy: 20, w: 28, h: 22 },
      }
    );
    interactables.push(
      {
        id: 'int-res-bench-north',
        label: 'Sentar no Banco',
        tx: 15.5,
        ty: 3.7,
        radiusPx: 68,
        objectAction: 'seat',
        linkedPropId: 'res-bench-north',
        lines: [],
      },
      {
        id: 'int-res-welcome',
        label: 'Placa da Vizinhança',
        tx: 17.8,
        ty: mapH - 3.2,
        radiusPx: 68,
        objectAction: 'sign',
        linkedPropId: 'res-welcome-sign',
        lines: ['ÁREA RESIDENCIAL — Casas dos Moradores · Sul: Vila do Quimê.'],
      }
    );

    for (let ty = 1; ty < mapH - 3; ty += 4.4) {
      const idx = Math.round(ty * 10);
      propsYSort.push(
        {
          id: `res-border-tree-l-${idx}`,
          sheet: 'Outside_B',
          tx: 8,
          ty: 6,
          tw: 2,
          th: 2,
          x: 1,
          y: ty,
          hue: idx % 2 === 0 ? 120 : undefined,
          shadow: true,
          collision: { ox: 22, oy: 58, w: 52, h: 28 },
        },
        {
          id: `res-border-tree-r-${idx}`,
          sheet: 'Outside_B',
          tx: 8,
          ty: 6,
          tw: 2,
          th: 2,
          x: 29,
          y: ty,
          hue: idx % 2 === 0 ? 335 : undefined,
          shadow: true,
          collision: { ox: 22, oy: 58, w: 52, h: 28 },
        }
      );
    }
  }

  return normalizeMapLights({
    ...baseTemplate,
    id: AREA_RESIDENCIAL_MAP.id,
    mapId: AREA_RESIDENCIAL_MAP.id,
    ownerUid: null,
    isIndoor: false,
    width: mapW,
    height: mapH,
    ground,
    groundDetails,
    propsYSort,
    lights,
    portals,
    interactables,
    playerSpawn: {
      tx: 15.5,
      ty: mapH - 3.4,
      direction: 'up',
    },
  });
}

/**
 * Assina o estado global do mundo (`weather`, `timeOfDay`) e mapas oficiais publicados pelo Admin.
 */
export function subscribeQuimeGlobalWorld(handlers: {
  onWeatherState: (weather: WeatherKind, timeOfDay: TimeOfDay) => void;
  onPublicMap: (map: QuimeMapData) => void;
}): () => void {
  if (isFirestoreCircuitOpen()) return () => undefined;
  try {
    const q = query(collection(db, 'quime_global'), where('hubId', '==', 'global'));
    return onSnapshot(
      q,
      (snap) => {
        snap.forEach((docSnap) => {
          const data = docSnap.data();
          if (data.kind === 'state' && data.weather) {
            handlers.onWeatherState(
              data.weather as WeatherKind,
              (data.timeOfDay as TimeOfDay) || 'manha'
            );
          } else if (data.kind === 'map' && typeof data.mapJson === 'string' && data.mapJson) {
            try {
              const parsed = JSON.parse(data.mapJson) as QuimeMapData;
              if (parsed && parsed.id && parsed.ground) {
                handlers.onPublicMap(normalizeMapLights(sanitizeMapInteractables(parsed)));
              }
            } catch {
              // Ignora JSON malformado
            }
          }
        });
      },
      () => {
        // Fallback silencioso para preset local se offline ou deslogado
      }
    );
  } catch {
    return () => undefined;
  }
}

export async function publishGlobalWeatherAsAdmin(
  user: User | null,
  weather: WeatherKind,
  timeOfDay: TimeOfDay
): Promise<void> {
  if (!user || !user.emailVerified || !isQuimeAdminUser(user.email) || isFirestoreCircuitOpen()) {
    return;
  }
  await guardFirestoreWrite(
    async () => {
      await setDoc(doc(db, 'quime_global', 'world_state'), {
        hubId: 'global',
        kind: 'state',
        weather,
        timeOfDay,
        mapId: 'global',
        mapJson: '',
        updatedByEmail: QUIME_ADMIN_EMAIL,
        updatedAt: serverTimestamp(),
      });
    },
    () => undefined
  );
}

export async function publishGlobalMapAsAdmin(
  user: User | null,
  map: QuimeMapData,
  weather: WeatherKind,
  timeOfDay: TimeOfDay
): Promise<boolean> {
  if (!user || !user.emailVerified || !isQuimeAdminUser(user.email) || isFirestoreCircuitOpen()) {
    return false;
  }
  if (map.id.startsWith(HOUSE_MAP_PREFIX)) return false;
  const safeDocId = `map_${map.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  const cleanMap = normalizeMapLights(sanitizeMapInteractables(map));
  const mapJson = JSON.stringify(cleanMap);
  if (mapJson.length > 640_000) return false;

  const res = await guardFirestoreWrite(
    async () => {
      await setDoc(doc(db, 'quime_global', safeDocId), {
        hubId: 'global',
        kind: 'map',
        weather,
        timeOfDay,
        mapId: cleanMap.id,
        mapJson,
        updatedByEmail: QUIME_ADMIN_EMAIL,
        updatedAt: serverTimestamp(),
      });
      return true;
    },
    () => undefined
  );
  return Boolean(res);
}

/**
 * Assina em tempo real todas as casas individuais dos moradores na Área Residencial.
 */
export function subscribeResidentialHouses(
  onHouses: (houses: Record<string, QuimeHouseRecord>) => void
): () => void {
  if (isFirestoreCircuitOpen()) return () => undefined;
  try {
    const q = query(collection(db, 'quime_houses'), where('hubId', '==', 'global'));
    return onSnapshot(
      q,
      (snap) => {
        const next: Record<string, QuimeHouseRecord> = {};
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          if (typeof d.ownerUid !== 'string' || typeof d.mapJson !== 'string') return;
          try {
            const parsedMap = JSON.parse(d.mapJson) as QuimeMapData;
            const lotIdx = typeof d.lotIndex === 'number' ? d.lotIndex : 0;
            const ownerName =
              typeof d.ownerName === 'string' && d.ownerName.trim()
                ? d.ownerName.trim()
                : 'Morador';
            parsedMap.id = makeHouseMapId(d.ownerUid);
            parsedMap.mapId = parsedMap.id;
            parsedMap.ownerUid = d.ownerUid;
            parsedMap.isIndoor = true;
            next[d.ownerUid] = {
              ownerUid: d.ownerUid,
              ownerName,
              lotIndex: lotIdx,
              roofHue: typeof d.roofHue === 'number' ? normalizeHue(d.roofHue) : 0,
              map: normalizeMapLights(sanitizeMapInteractables(parsedMap)),
              updatedAtMs: toMillis(d.updatedAt),
            };
          } catch {
            // Ignora documento inválido
          }
        });
        onHouses(next);
      },
      () => undefined
    );
  } catch {
    return () => undefined;
  }
}

/**
 * Posiciona ou move a casa do usuário autenticado para o lote "VENDE-SE" escolhido,
 * preservando integralmente o interior já salvo na nuvem caso a casa já exista.
 */
export async function claimOrMoveUserHouseToLot(
  user: User | null,
  existingHouses: Record<string, QuimeHouseRecord>,
  targetLotIndex: number,
  preferredDisplayName?: string
): Promise<QuimeHouseRecord | null> {
  if (!user || !user.emailVerified || isFirestoreCircuitOpen()) return null;

  const occupant = Object.values(existingHouses).find(
    (h) => h.lotIndex === targetLotIndex && h.ownerUid !== user.uid
  );
  if (occupant) return null;

  const ownerName = resolveDisplayName(preferredDisplayName, user.displayName, user.email);
  const existing = existingHouses[user.uid];
  const roofHue = LOT_ROOF_HUES[targetLotIndex % LOT_ROOF_HUES.length];
  const { doorTx, doorTy } = getLotOriginCoords(targetLotIndex);

  let houseMap: QuimeMapData;
  if (existing) {
    houseMap = cloneData(existing.map);
    houseMap.id = makeHouseMapId(user.uid);
    houseMap.mapId = houseMap.id;
    houseMap.ownerUid = user.uid;
    houseMap.name = `Casa de ${ownerName}`;
    houseMap.portals = [
      {
        id: 'exit-user-house',
        tx: 5,
        ty: 9.729166666666666,
        tw: 2,
        th: 0.6,
        targetMapId: AREA_RESIDENCIAL_MAP.id,
        targetTx: doorTx + 0.5,
        targetTy: doorTy + 1.15,
        targetDirection: 'down',
        label: 'Sair para Área Residencial',
      },
    ];
    houseMap = normalizeMapLights(sanitizeMapInteractables(houseMap));
  } else {
    houseMap = createInitialUserHouseMap(user.uid, ownerName, targetLotIndex);
  }

  const mapJson = JSON.stringify(houseMap);
  if (mapJson.length > 440_000) return null;

  const ok = await guardFirestoreWrite(
    async () => {
      if (existing) {
        await updateDoc(doc(db, 'quime_houses', user.uid), {
          ownerName,
          lotIndex: targetLotIndex,
          roofHue,
          mapJson,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'quime_houses', user.uid), {
          hubId: 'global',
          ownerUid: user.uid,
          ownerName,
          lotIndex: targetLotIndex,
          roofHue,
          mapJson,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return true;
    },
    () => undefined
  );

  if (!ok) return null;
  return {
    ownerUid: user.uid,
    ownerName,
    lotIndex: targetLotIndex,
    roofHue,
    map: houseMap,
    updatedAtMs: Date.now(),
  };
}

/**
 * Compatibilidade: reivindica automaticamente o próximo lote livre caso necessário.
 */
export async function claimUserHouseIfNeeded(
  user: User | null,
  existingHouses: Record<string, QuimeHouseRecord>,
  preferredName?: string
): Promise<QuimeHouseRecord | null> {
  if (!user || !user.emailVerified || isFirestoreCircuitOpen()) return null;
  if (existingHouses[user.uid]) return existingHouses[user.uid];

  const takenLots = new Set(Object.values(existingHouses).map((h) => h.lotIndex));
  let freeLot = 0;
  while (takenLots.has(freeLot)) {
    freeLot += 1;
  }
  return claimOrMoveUserHouseToLot(user, existingHouses, freeLot, preferredName);
}

/**
 * Atualiza apenas o nome de exibição (`ownerName`) da casa do usuário na nuvem.
 */
export async function updateHouseOwnerDisplayName(
  user: User | null,
  existingRecord: QuimeHouseRecord,
  newDisplayName: string
): Promise<boolean> {
  if (!user || !user.emailVerified || user.uid !== existingRecord.ownerUid || isFirestoreCircuitOpen()) {
    return false;
  }
  const cleanName = newDisplayName.trim().slice(0, 60);
  if (!cleanName) return false;
  const updatedMap = cloneData(existingRecord.map);
  updatedMap.name = `Casa de ${cleanName}`;
  const mapJson = JSON.stringify(updatedMap);
  if (mapJson.length > 440_000) return false;
  const ok = await guardFirestoreWrite(
    async () => {
      await updateDoc(doc(db, 'quime_houses', user.uid), {
        ownerName: cleanName,
        lotIndex: existingRecord.lotIndex,
        roofHue: normalizeHue(existingRecord.roofHue),
        mapJson,
        updatedAt: serverTimestamp(),
      });
      return true;
    },
    () => undefined
  );
  return Boolean(ok);
}

export async function saveOwnHouseToCloud(
  user: User | null,
  existingRecord: QuimeHouseRecord,
  updatedMap: QuimeMapData
): Promise<boolean> {
  if (
    !user ||
    !user.emailVerified ||
    user.uid !== existingRecord.ownerUid ||
    isFirestoreCircuitOpen()
  ) {
    return false;
  }

  const clean = normalizeMapLights(sanitizeMapInteractables(cloneData(updatedMap)));
  clean.id = makeHouseMapId(user.uid);
  clean.mapId = clean.id;
  clean.ownerUid = user.uid;
  clean.isIndoor = true;
  const mapJson = JSON.stringify(clean);
  if (mapJson.length > 440_000) return false;

  const ok = await guardFirestoreWrite(
    async () => {
      await updateDoc(doc(db, 'quime_houses', user.uid), {
        ownerName: existingRecord.ownerName.slice(0, 80),
        lotIndex: existingRecord.lotIndex,
        roofHue: normalizeHue(existingRecord.roofHue),
        mapJson,
        updatedAt: serverTimestamp(),
      });
      return true;
    },
    () => undefined
  );
  return Boolean(ok);
}

/**
 * Assina os jogadores online presentes no MESMO `mapId` (economia máxima de leituras Firestore).
 */
export function subscribeMapPresence(
  activeMapId: string,
  selfUid: string | null,
  onRemotePlayers: (players: RemotePlayerSnapshot[]) => void
): () => void {
  if (!selfUid || isFirestoreCircuitOpen()) {
    onRemotePlayers([]);
    return () => undefined;
  }
  try {
    const q = query(
      collection(db, 'quime_presence'),
      where('hubId', '==', 'global'),
      where('mapId', '==', activeMapId)
    );
    return onSnapshot(
      q,
      (snap) => {
        const now = Date.now();
        const list: RemotePlayerSnapshot[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          if (!d || typeof d.uid !== 'string' || d.uid === selfUid) return;
          const updatedAtMs = toMillis(d.updatedAt);
          if (now - updatedAtMs > PRESENCE_TTL_MS) return;

          let recipe: CharacterLayerRecipe | undefined;
          if (typeof d.avatarRecipeJson === 'string' && d.avatarRecipeJson.startsWith('{')) {
            try {
              const parsed = JSON.parse(d.avatarRecipeJson) as CharacterLayerRecipe;
              if (parsed && parsed.enabled) recipe = parsed;
            } catch {
              // Ignora receita inválida
            }
          }

          const rawEmote = typeof d.emote === 'string' ? d.emote : '';
          const validEmote: NpcEmoteKind | null =
            rawEmote === 'heart' ||
            rawEmote === 'music' ||
            rawEmote === 'exclaim' ||
            rawEmote === 'question' ||
            rawEmote === 'sweat' ||
            rawEmote === 'dots'
              ? rawEmote
              : null;

          list.push({
            uid: d.uid,
            displayName: typeof d.displayName === 'string' ? d.displayName : 'Viajante',
            mapId: typeof d.mapId === 'string' ? d.mapId : activeMapId,
            x: typeof d.x === 'number' ? d.x : 0,
            y: typeof d.y === 'number' ? d.y : 0,
            direction:
              d.direction === 'up' ||
              d.direction === 'down' ||
              d.direction === 'left' ||
              d.direction === 'right'
                ? d.direction
                : 'down',
            isMoving: Boolean(d.isMoving),
            isSitting: Boolean(d.isSitting),
            character: {
              path:
                typeof d.characterPath === 'string' && d.characterPath
                  ? d.characterPath
                  : '/assets/quime/characters/Actor1.png',
              index: typeof d.characterIndex === 'number' ? d.characterIndex : 0,
              hue: typeof d.characterHue === 'number' ? d.characterHue : 0,
              recipe,
            },
            emote: validEmote,
            bubbleText: typeof d.bubbleText === 'string' ? d.bubbleText : '',
            bubbleId: typeof d.bubbleId === 'string' ? d.bubbleId : '',
            updatedAtMs,
          });
        });
        onRemotePlayers(list);
      },
      () => onRemotePlayers([])
    );
  } catch {
    onRemotePlayers([]);
    return () => undefined;
  }
}

/**
 * Controlador com throttling (~135ms) + heartbeat (14s) + limpeza automática ao desconectar/fechar aba.
 */
export class QuimePresencePublisher {
  private user: User | null = null;
  private appearance: PlayerAppearance | null = null;
  private pose: LocalPlayerPose | null = null;
  private emote: NpcEmoteKind | null = null;
  private bubbleText = '';
  private bubbleId = '';
  private lastSentAt = 0;
  private lastFingerprint = '';
  private throttleTimer: number | null = null;
  private heartbeatTimer: number | null = null;

  startHeartbeat(): void {
    if (this.heartbeatTimer !== null || typeof window === 'undefined') return;
    this.heartbeatTimer = window.setInterval(() => {
      this.flush(true);
    }, PRESENCE_HEARTBEAT_MS);
  }

  setContext(user: User | null, appearance: PlayerAppearance): void {
    const prevUid = this.user?.uid;
    this.user = user;
    this.appearance = appearance;
    if (prevUid && prevUid !== user?.uid) {
      void this.removePresence(prevUid);
    }
    this.scheduleFlush();
  }

  updatePose(pose: LocalPlayerPose): void {
    this.pose = pose;
    this.scheduleFlush();
  }

  sendSpeechBubble(text: string, emote?: NpcEmoteKind | null): string {
    const clean = text.trim().slice(0, 140);
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    this.bubbleText = clean;
    this.bubbleId = id;
    if (emote !== undefined) {
      this.emote = emote;
    }
    this.flush(true);
    return id;
  }

  sendQuickEmote(emote: NpcEmoteKind): string {
    this.emote = emote;
    this.bubbleId = `em-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    this.bubbleText = '';
    this.flush(true);
    return this.bubbleId;
  }

  clearExpiredVisuals(expectedBubbleId: string): void {
    if (this.bubbleId !== expectedBubbleId) return;
    this.bubbleText = '';
    this.emote = null;
    this.scheduleFlush();
  }

  private scheduleFlush(): void {
    if (!this.user || !this.user.emailVerified || !this.pose || !this.appearance) return;
    const elapsed = Date.now() - this.lastSentAt;
    if (elapsed >= PRESENCE_THROTTLE_MS) {
      this.flush(false);
    } else if (this.throttleTimer === null && typeof window !== 'undefined') {
      this.throttleTimer = window.setTimeout(() => {
        this.throttleTimer = null;
        this.flush(false);
      }, PRESENCE_THROTTLE_MS - elapsed);
    }
  }

  private flush(forceHeartbeat: boolean): void {
    const user = this.user;
    const pose = this.pose;
    const app = this.appearance;
    if (!user || !user.emailVerified || !pose || !app || isFirestoreCircuitOpen()) return;

    const rx = Math.round(pose.x);
    const ry = Math.round(pose.y);
    const recipeJson = app.character.recipe?.enabled
      ? JSON.stringify(app.character.recipe).slice(0, 3900)
      : '';
    const displayName = resolveDisplayName(app.name, user.displayName, user.email);

    const fingerprint = [
      pose.mapId,
      rx,
      ry,
      pose.direction,
      pose.isMoving ? 1 : 0,
      pose.isSitting ? 1 : 0,
      displayName,
      app.character.path,
      app.character.index,
      normalizeHue(app.character.hue),
      recipeJson,
      this.emote ?? '',
      this.bubbleId,
      this.bubbleText,
    ].join('|');

    if (!forceHeartbeat && fingerprint === this.lastFingerprint) return;
    this.lastFingerprint = fingerprint;
    this.lastSentAt = Date.now();

    void guardFirestoreWrite(
      async () => {
        await setDoc(doc(db, 'quime_presence', user.uid), {
          hubId: 'global',
          uid: user.uid,
          displayName,
          mapId: pose.mapId.slice(0, 160),
          x: Math.max(-90, Math.min(9900, rx)),
          y: Math.max(-90, Math.min(9900, ry)),
          direction: pose.direction,
          isMoving: Boolean(pose.isMoving),
          isSitting: Boolean(pose.isSitting),
          characterPath: app.character.path.slice(0, 200),
          characterIndex: Math.max(0, Math.min(15, Math.round(app.character.index))),
          characterHue: normalizeHue(app.character.hue),
          avatarRecipeJson: recipeJson,
          emote: this.emote ?? '',
          bubbleText: this.bubbleText.slice(0, 160),
          bubbleId: this.bubbleId.slice(0, 64),
          updatedAt: serverTimestamp(),
        });
      },
      () => undefined
    );
  }

  async removePresence(explicitUid?: string): Promise<void> {
    const targetUid = explicitUid || this.user?.uid;
    if (!targetUid || isFirestoreCircuitOpen()) return;
    try {
      await deleteDoc(doc(db, 'quime_presence', targetUid));
    } catch {
      // Ignora falha ao fechar aba/offline
    }
  }

  dispose(): void {
    if (this.throttleTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.throttleTimer);
      this.throttleTimer = null;
    }
    if (this.heartbeatTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    void this.removePresence();
  }
}
