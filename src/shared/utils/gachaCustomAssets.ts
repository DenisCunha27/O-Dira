/**
 * Shared Custom Vector Asset Bridge between VectorCraft and Character Studio.
 * Allows importing custom SVG pieces from VectorCraft into Character Studio and
 * exporting Character Studio pieces / layered groups into VectorCraft.
 * Strict TypeScript, zero `any`.
 */

import type { GachaPartCategoryKey } from './gachaNebulaTypes';

export interface CustomGachaVectorAsset {
  id: string;
  name: string;
  category: GachaPartCategoryKey;
  svgInner: string;
  viewBox: string;
  createdAt: string;
}

const STORAGE_KEY = 'odira_gacha_custom_assets_v1';

export function loadCustomGachaAssets(): CustomGachaVectorAsset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomGachaVectorAsset =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as CustomGachaVectorAsset).id === 'string' &&
        typeof (item as CustomGachaVectorAsset).svgInner === 'string'
    );
  } catch {
    return [];
  }
}

export function saveCustomGachaAssets(assets: ReadonlyArray<CustomGachaVectorAsset>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(assets));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Extracts clean inner SVG markup and viewBox from a standalone SVG string
 * (stripping scripts/event handlers for safe rendering).
 */
export function parseSvgForCustomAsset(
  svgText: string,
  fallbackName = 'Peça Vetorial',
  category: GachaPartCategoryKey = 'headAcc'
): CustomGachaVectorAsset | null {
  const trimmed = svgText.trim();
  if (!trimmed) return null;

  // Strip potentially unsafe tags/handlers
  const sanitized = trimmed
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  const vbMatch = sanitized.match(/viewBox\s*=\s*["']([^"']+)["']/i);
  const viewBox = vbMatch?.[1]?.trim() || '0 0 120 120';

  const innerMatch = sanitized.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
  const svgInner = (innerMatch ? innerMatch[1] : sanitized).trim();
  if (!svgInner) return null;

  return {
    id: `casset_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: fallbackName.trim() || 'Peça Vetorial',
    category,
    svgInner,
    viewBox,
    createdAt: new Date().toISOString(),
  };
}
