/**
 * Lazy asset loader & in-memory cache for extracted Gacha Nebula SWF data.
 * Loads `/assets/gacha-nebula/manifest.json`, `poses.json`, and per-category part JSONs on demand.
 */

import { useEffect, useState } from 'react';
import type { GachaColorLayerKey, GachaPartCategoryKey } from './gachaNebulaTypes';

export type Matrix6 = readonly [number, number, number, number, number, number];

export interface GachaGradientSpec {
  t: 'l' | 'r';
  m: Matrix6;
  s: ReadonlyArray<readonly [number, string, number]>;
}

export interface GachaPathPrim {
  k: 'p';
  d: string;
  l?: GachaColorLayerKey;
  f?: string;
  a?: number;
  m?: Matrix6;
  g?: GachaGradientSpec;
}

export interface GachaStrokePrim {
  k: 's';
  d: string;
  w: number;
  l?: GachaColorLayerKey;
  c?: string;
  a?: number;
  m?: Matrix6;
}

export interface GachaBitmapPrim {
  k: 'b';
  i: number;
  w: number;
  h: number;
  m: Matrix6;
  l?: GachaColorLayerKey;
  a?: number;
}

export type GachaPrim = GachaPathPrim | GachaStrokePrim | GachaBitmapPrim;

export interface GachaEyeFrame {
  p: readonly GachaPrim[];
  pm?: Matrix6;
  hm?: Matrix6;
}

export interface GachaHandFrame {
  p: readonly GachaPrim[];
  sm?: Matrix6;
  gm?: Matrix6;
  gs?: number;
}

export type GachaGlovesBank = Record<string, ReadonlyArray<readonly GachaPrim[]>>;

export type GachaPoseEntry = ReadonlyArray<readonly [string, Matrix6]>;

export interface GachaCategoryMeta {
  spriteId: number;
  count: number;
  activeCount: number;
  variants?: number;
}

export interface GachaNebulaManifest {
  version: string;
  source: string;
  poseCount: number;
  baseSkin: {
    body: readonly GachaPrim[];
    shoulder: readonly GachaPrim[];
    thigh: readonly GachaPrim[];
    foot: readonly GachaPrim[];
  };
  categories: Record<string, GachaCategoryMeta>;
}

export const GACHA_ASSET_BASE_URL = '/assets/gacha-nebula';

export function getGachaBitmapUrl(bitmapId: number): string {
  return `${GACHA_ASSET_BASE_URL}/b/${bitmapId}.webp`;
}

// ==================== GLOBAL IN-MEMORY CACHE ====================

let manifestCache: GachaNebulaManifest | null = null;
let manifestPromise: Promise<GachaNebulaManifest> | null = null;

let posesCache: GachaPoseEntry[] | null = null;
let posesPromise: Promise<GachaPoseEntry[]> | null = null;

const partCache = new Map<string, unknown>();
const partPromises = new Map<string, Promise<unknown>>();

const listeners = new Set<() => void>();
let cacheVersion = 0;

function notifyListeners(): void {
  cacheVersion += 1;
  listeners.forEach((fn) => fn());
}

export function getCachedManifest(): GachaNebulaManifest | null {
  return manifestCache;
}

export function getCachedPoses(): GachaPoseEntry[] | null {
  return posesCache;
}

export function getCachedStandardPart(key: GachaPartCategoryKey): ReadonlyArray<readonly GachaPrim[]> | null {
  return (partCache.get(key) as ReadonlyArray<readonly GachaPrim[]> | undefined) ?? null;
}

export function getCachedEyePart(key: 'eyeLeft' | 'eyeRight'): ReadonlyArray<GachaEyeFrame> | null {
  return (partCache.get(key) as ReadonlyArray<GachaEyeFrame> | undefined) ?? null;
}

export function getCachedHandsPart(): ReadonlyArray<GachaHandFrame> | null {
  return (partCache.get('hands') as ReadonlyArray<GachaHandFrame> | undefined) ?? null;
}

export function getCachedGlovesPart(): GachaGlovesBank | null {
  return (partCache.get('gloves') as GachaGlovesBank | undefined) ?? null;
}

export async function loadGachaManifest(): Promise<GachaNebulaManifest> {
  if (manifestCache) return manifestCache;
  if (!manifestPromise) {
    manifestPromise = fetch(`${GACHA_ASSET_BASE_URL}/manifest.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`Manifest HTTP ${res.status}`);
        return res.json() as Promise<GachaNebulaManifest>;
      })
      .then((data) => {
        manifestCache = data;
        notifyListeners();
        return data;
      })
      .catch((err) => {
        manifestPromise = null;
        throw err;
      });
  }
  return manifestPromise;
}

export async function loadGachaPoses(): Promise<GachaPoseEntry[]> {
  if (posesCache) return posesCache;
  if (!posesPromise) {
    posesPromise = fetch(`${GACHA_ASSET_BASE_URL}/poses.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`Poses HTTP ${res.status}`);
        return res.json() as Promise<GachaPoseEntry[]>;
      })
      .then((data) => {
        posesCache = data;
        notifyListeners();
        return data;
      })
      .catch((err) => {
        posesPromise = null;
        throw err;
      });
  }
  return posesPromise;
}

export async function loadGachaPart(key: GachaPartCategoryKey): Promise<unknown> {
  if (partCache.has(key)) return partCache.get(key);
  const existing = partPromises.get(key);
  if (existing) return existing;

  const p = fetch(`${GACHA_ASSET_BASE_URL}/parts/${key}.json`)
    .then((res) => {
      if (!res.ok) throw new Error(`Part ${key} HTTP ${res.status}`);
      return res.json() as Promise<unknown>;
    })
    .then((data) => {
      partCache.set(key, data);
      partPromises.delete(key);
      notifyListeners();
      return data;
    })
    .catch((err) => {
      partPromises.delete(key);
      throw err;
    });

  partPromises.set(key, p);
  return p;
}

/**
 * Subscribe a React component to the Gacha Nebula asset cache and request loading of
 * the manifest, poses, and the specified part keys.
 */
export function useGachaNebulaAssets(requiredParts: readonly GachaPartCategoryKey[]): {
  manifest: GachaNebulaManifest | null;
  poses: GachaPoseEntry[] | null;
  ready: boolean;
  version: number;
} {
  const [version, setVersion] = useState(cacheVersion);
  const partsSignature = requiredParts.join(',');

  useEffect(() => {
    const onUpdate = () => setVersion(cacheVersion);
    listeners.add(onUpdate);
    // Sync immediately in case cache updated before effect mounted
    if (cacheVersion !== version) {
      setVersion(cacheVersion);
    }

    void loadGachaManifest().catch(() => {});
    void loadGachaPoses().catch(() => {});
    for (const part of requiredParts) {
      if (!partCache.has(part)) {
        void loadGachaPart(part).catch(() => {});
      }
    }

    return () => {
      listeners.delete(onUpdate);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partsSignature]);

  const ready = Boolean(manifestCache && posesCache);
  return {
    manifest: manifestCache,
    poses: posesCache,
    ready,
    version,
  };
}

/**
 * Inject test/SSR fixtures directly into the cache (useful for unit tests without fetch).
 */
export function __seedGachaCacheForTests(seed: {
  manifest?: GachaNebulaManifest;
  poses?: GachaPoseEntry[];
  parts?: Partial<Record<GachaPartCategoryKey, unknown>>;
}): void {
  if (seed.manifest) manifestCache = seed.manifest;
  if (seed.poses) posesCache = seed.poses;
  if (seed.parts) {
    for (const [k, v] of Object.entries(seed.parts)) {
      if (v !== undefined) partCache.set(k, v);
    }
  }
  notifyListeners();
}
