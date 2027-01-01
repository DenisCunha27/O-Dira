import type {
  CollisionRect,
  Direction,
  MapLightObject,
  MapPortal,
  MapPropInstance,
  QuimeMapData,
} from './types';

export interface TileCoord {
  tx: number;
  ty: number;
}

/**
 * Infere automaticamente uma caixa de colisão sólida na base de novos props colocados no editor,
 * exceto para elementos planos/atravessáveis (flores, grama baixa, pedrinhas, colheitas baixas).
 */
export function inferDefaultPropCollision(
  sheet: string,
  tx: number,
  ty: number,
  tw: number,
  th: number
): MapPropInstance['collision'] {
  // Elementos planos de Outside_B (graminhas, flores, pedrinhas, cogumelos, vitória-régia)
  if (sheet === 'Outside_B' && tw === 1 && th === 1) {
    const isFlat =
      (ty === 3 && tx >= 8 && tx <= 11) || // graminhas/musgo
      (ty === 4 && tx >= 8 && tx <= 11) || // flores
      (ty === 1 && tx === 12) || // pedras de passo
      (ty === 5 && tx >= 11 && tx <= 15) || // pedrinhas e plantações baixas
      (ty >= 14 && tx >= 10 && tx <= 11) || // cogumelos pequenos
      (ty === 15 && tx >= 10); // folhas/flores aquáticas
    if (isFlat) return undefined;
  }

  // Elementos planos de Inside_B (quadros de parede na linha 0 e banquetas pequenas)
  if (sheet === 'Inside_B' && ty === 0) {
    return undefined;
  }

  // Árvore grande 2x2 de Outside_B
  if (sheet === 'Outside_B' && tx === 8 && ty === 6 && tw === 2 && th === 2) {
    return { ox: 22, oy: 58, w: 52, h: 28 };
  }

  // Árvore fina 1x2 de Outside_B
  if (sheet === 'Outside_B' && tx === 13 && ty === 3 && tw === 1 && th === 2) {
    return { ox: 12, oy: 60, w: 24, h: 24 };
  }

  if (th >= 2) {
    const w = Math.max(22, tw * 48 - 16);
    return {
      ox: Math.round((tw * 48 - w) / 2),
      oy: (th - 1) * 48 + 16,
      w,
      h: 26,
    };
  }

  // Prop 1x1 sólido padrão (arbusto, pedra, barril, caixa, cerca, poste, mesa, buraco)
  const w = Math.max(24, tw * 48 - 14);
  return {
    ox: Math.round((tw * 48 - w) / 2),
    oy: 18,
    w,
    h: 24,
  };
}

/**
 * Garante que `map.lights` exista, migrando `lightSources` legado caso necessário.
 */
export function normalizeMapLights(map: QuimeMapData): QuimeMapData {
  if (map.lights && map.lights.length > 0) return map;
  if (!map.lightSources || map.lightSources.length === 0) {
    return { ...map, lights: map.lights ?? [] };
  }
  const migrated: MapLightObject[] = map.lightSources.map(([x, y], idx) => ({
    id: `light-${idx + 1}`,
    x,
    y,
    radius: map.isIndoor ? 104 : 94,
    hue: 0,
    intensity: map.isIndoor ? 0.36 : 0.44,
  }));
  return { ...map, lights: migrated };
}

export function buildStaticColliderRects(map: QuimeMapData): CollisionRect[] {
  const t = map.tileSize;
  const list: CollisionRect[] = [];

  for (const c of map.collisions) {
    list.push({
      x: c.tx * t,
      y: c.ty * t,
      w: c.tw * t,
      h: c.th * t,
    });
  }

  for (const prop of map.propsYSort) {
    if (!prop.collision) continue;
    list.push({
      x: prop.x * t + prop.collision.ox,
      y: prop.y * t + prop.collision.oy,
      w: prop.collision.w,
      h: prop.collision.h,
    });
  }

  return list;
}

function rectsOverlap(a: CollisionRect, b: CollisionRect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function hasGroundAtTile(map: QuimeMapData, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return false;
  return Boolean(map.ground[ty]?.[tx]);
}

export function isTileWalkable(
  map: QuimeMapData,
  tx: number,
  ty: number,
  staticColliders?: CollisionRect[]
): boolean {
  if (!hasGroundAtTile(map, tx, ty)) return false;

  const t = map.tileSize;
  const footProbe: CollisionRect = {
    x: tx * t + t * 0.5 - 11,
    y: ty * t + t * 0.5 - 6,
    w: 22,
    h: 12,
  };
  const colliders = staticColliders ?? buildStaticColliderRects(map);
  for (let i = 0; i < colliders.length; i++) {
    if (rectsOverlap(footProbe, colliders[i])) return false;
  }
  return true;
}

/**
 * Busca em largura (BFS) pelo quadrado livre mais próximo que:
 * - esteja dentro dos limites do mapa
 * - possua tile válido na camada `ground`
 * - não sobreponha nenhuma colisão ou hitbox sólida
 */
export function findNearestWalkableTile(
  map: QuimeMapData,
  startTileX: number,
  startTileY: number
): TileCoord {
  const staticColliders = buildStaticColliderRects(map);
  const clampedX = Math.max(0, Math.min(map.width - 1, Math.floor(startTileX)));
  const clampedY = Math.max(0, Math.min(map.height - 1, Math.floor(startTileY)));

  if (isTileWalkable(map, clampedX, clampedY, staticColliders)) {
    return { tx: clampedX, ty: clampedY };
  }

  const visited = new Set<string>();
  const queue: TileCoord[] = [{ tx: clampedX, ty: clampedY }];
  visited.add(`${clampedX}:${clampedY}`);

  const dirs: ReadonlyArray<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) break;

    for (const [dx, dy] of dirs) {
      const nx = current.tx + dx;
      const ny = current.ty + dy;
      if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height) continue;
      const key = `${nx}:${ny}`;
      if (visited.has(key)) continue;
      visited.add(key);

      if (isTileWalkable(map, nx, ny, staticColliders)) {
        return { tx: nx, ty: ny };
      }
      queue.push({ tx: nx, ty: ny });
    }
  }

  // Fallback seguro caso o mapa inteiro não tenha chão algum
  return { tx: clampedX, ty: clampedY };
}

export function isPointInPortal(px: number, py: number, portal: MapPortal, tileSize: number): boolean {
  return (
    px >= portal.tx * tileSize &&
    px <= (portal.tx + portal.tw) * tileSize &&
    py >= portal.ty * tileSize &&
    py <= (portal.ty + portal.th) * tileSize
  );
}

export function isPortalTargetValid(
  portal: MapPortal,
  allMaps: Record<string, QuimeMapData>
): { valid: boolean; reason?: string } {
  const target = allMaps[portal.targetMapId];
  if (!target) {
    return { valid: false, reason: 'Mapa destino não existe.' };
  }
  if (
    portal.targetTx < 0 ||
    portal.targetTy < 0 ||
    portal.targetTx >= target.width ||
    portal.targetTy >= target.height
  ) {
    return { valid: false, reason: 'Coordenada fora dos limites do mapa destino.' };
  }
  return { valid: true };
}

export function resolveArrivalTile(
  targetMap: QuimeMapData,
  targetTx: number,
  targetTy: number,
  direction: Direction
): TileCoord {
  let tx = Math.floor(targetTx);
  let ty = Math.floor(targetTy);

  // Se o destino cair em cima de outro portal, desloca 1 tile à frente na direção de chegada
  const landsOnPortal = (targetMap.portals ?? []).some(
    (p) => tx >= Math.floor(p.tx) && tx < Math.ceil(p.tx + p.tw) && ty >= Math.floor(p.ty) && ty < Math.ceil(p.ty + p.th)
  );
  if (landsOnPortal) {
    if (direction === 'down') ty += 1;
    else if (direction === 'up') ty -= 1;
    else if (direction === 'right') tx += 1;
    else if (direction === 'left') tx -= 1;
  }

  return findNearestWalkableTile(targetMap, tx, ty);
}

/**
 * Remove descrições/interações órfãs presas em tiles sem prop e sem groundDetails
 * (preservando gatilhos invisíveis explicitamente marcados).
 */
export function sanitizeMapInteractables(map: QuimeMapData): QuimeMapData {
  if (!map.interactables || map.interactables.length === 0) return map;

  const hasContentAtTile = (tx: number, ty: number): boolean => {
    const gx = Math.floor(tx);
    const gy = Math.floor(ty);
    if (map.groundDetails[gy]?.[gx]) return true;
    return map.propsYSort.some(
      (p) =>
        gx >= Math.floor(p.x) &&
        gx < Math.ceil(p.x + p.tw) &&
        gy >= Math.floor(p.y) &&
        gy < Math.ceil(p.y + p.th)
    );
  };

  const next = map.interactables.filter(
    (obj) => obj.isInvisibleTrigger || hasContentAtTile(obj.tx, obj.ty)
  );
  if (next.length === map.interactables.length) return map;
  return { ...map, interactables: next };
}

/**
 * Remove descrições não-invisíveis vinculadas à área de um tile apagado/substituído.
 */
export function removeInteractablesInTileRect(
  map: QuimeMapData,
  tx: number,
  ty: number,
  tw = 1,
  th = 1
): QuimeMapData {
  if (!map.interactables || map.interactables.length === 0) return map;
  const next = map.interactables.filter((obj) => {
    if (obj.isInvisibleTrigger) return true;
    const ox = Math.floor(obj.tx);
    const oy = Math.floor(obj.ty);
    const inside = ox >= tx && ox < tx + tw && oy >= ty && oy < ty + th;
    return !inside;
  });
  if (next.length === map.interactables.length) return map;
  return { ...map, interactables: next };
}

/**
 * Remove portais órfãos apontando para um mapa deletado.
 */
export function removeOrphanedPortals(
  maps: Record<string, QuimeMapData>
): Record<string, QuimeMapData> {
  const next: Record<string, QuimeMapData> = {};
  for (const [id, map] of Object.entries(maps)) {
    const validPortals = (map.portals ?? []).filter((p) => Boolean(maps[p.targetMapId]));
    next[id] =
      validPortals.length === (map.portals ?? []).length
        ? map
        : { ...map, portals: validPortals };
  }
  return next;
}
