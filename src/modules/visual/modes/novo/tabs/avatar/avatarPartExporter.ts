import JSZip from 'jszip';
import {
  cloneSvgNode,
  computeSvgNodeBounds,
  parseSvgXml,
  resolveGradientsInSvgTree,
  serializeSvgNode,
  svgSourceToString,
  type SvgBoundsRect,
  type SvgNode,
} from '../../../../shared/svgVectorImporter';

export type ModularPartCategoryId =
  | 'cabeca_rosto'
  | 'cabelo'
  | 'tronco'
  | 'bracos'
  | 'pernas'
  | 'roupas_acessorios';

export type PartExportFraming = 'tight' | 'full';

export interface ModularAvatarPartDef {
  id: string;
  label: string;
  category: ModularPartCategoryId;
  /** Matches an SvgNode belonging to this part */
  matchesNode: (node: SvgNode) => boolean;
  /** Optional child sub-nodes to strip when this part is extracted WITHOUT those child parts */
  excludeChildPartIds?: string[];
}

export interface ExtractedAvatarPartResult {
  partIds: string[];
  svg: string;
  viewBox: string;
  bbox: SvgBoundsRect;
}

export interface AvatarPartsZipManifestEntry {
  id: string;
  label: string;
  category: ModularPartCategoryId;
  fileName: string;
  viewBox: string;
  bbox: { x: number; y: number; width: number; height: number };
}

export interface AvatarPartsZipManifest {
  version: 1;
  characterName: string;
  framing: PartExportFraming;
  fullViewBox: string;
  exportedAt: string;
  parts: AvatarPartsZipManifestEntry[];
}

export const MODULAR_PART_CATEGORY_LABELS: Record<ModularPartCategoryId, string> = {
  cabeca_rosto: 'Cabeça e Rosto',
  cabelo: 'Cabelo',
  tronco: 'Pescoço e Tronco',
  bracos: 'Braços e Mãos',
  pernas: 'Pernas e Pés',
  roupas_acessorios: 'Roupas, Acessórios e Cena',
};

export const MODULAR_PART_CATEGORY_ORDER: readonly ModularPartCategoryId[] = [
  'cabeca_rosto',
  'cabelo',
  'tronco',
  'bracos',
  'pernas',
  'roupas_acessorios',
];

const hasExportPart = (part: string) => {
  const needle = part.toLowerCase();
  return (n: SvgNode) => (n.attrs['data-export-part'] || '').toLowerCase() === needle;
};
const hasRigBone = (bone: string) => {
  const needle = bone.toLowerCase();
  const idNeedle = `rig-${needle.replace(/_/g, '-')}`;
  return (n: SvgNode) =>
    (n.attrs['data-rig-bone'] || '').toLowerCase() === needle ||
    (n.attrs.id || '').toLowerCase() === idNeedle;
};
const hasId = (id: string) => {
  const needle = id.toLowerCase();
  return (n: SvgNode) => (n.attrs.id || '').toLowerCase() === needle;
};

export const AVATAR_MODULAR_PARTS: readonly ModularAvatarPartDef[] = [
  // 1. Cabeça e Rosto
  {
    id: 'head_base',
    label: 'Cabeça',
    category: 'cabeca_rosto',
    matchesNode: (n) =>
      hasExportPart('head_base')(n) || hasExportPart('face')(n),
  },
  { id: 'ears', label: 'Orelhas', category: 'cabeca_rosto', matchesNode: hasExportPart('ears') },
  { id: 'eyes', label: 'Olhos', category: 'cabeca_rosto', matchesNode: hasExportPart('eyes') },
  { id: 'eyebrows', label: 'Sobrancelhas', category: 'cabeca_rosto', matchesNode: hasExportPart('eyebrows') },
  { id: 'nose', label: 'Nariz', category: 'cabeca_rosto', matchesNode: hasExportPart('nose') },
  { id: 'mouth', label: 'Boca', category: 'cabeca_rosto', matchesNode: hasExportPart('mouth') },
  { id: 'facial_hair', label: 'Barba / Bigode', category: 'cabeca_rosto', matchesNode: hasExportPart('facial_hair') },
  { id: 'face_marks', label: 'Maquiagem / Marcas', category: 'cabeca_rosto', matchesNode: hasExportPart('face_marks') },

  // 2. Cabelo
  { id: 'hair_back', label: 'Cabelo Traseiro', category: 'cabelo', matchesNode: hasExportPart('hair_back') },
  { id: 'hair_side', label: 'Mechas Laterais', category: 'cabelo', matchesNode: hasExportPart('hair_side') },
  { id: 'hair_front', label: 'Franja', category: 'cabelo', matchesNode: hasExportPart('hair_front') },
  { id: 'hair_top', label: 'Topo / Ahoge', category: 'cabelo', matchesNode: hasExportPart('hair_top') },

  // 3. Pescoço e Tronco
  { id: 'neck', label: 'Pescoço', category: 'tronco', matchesNode: hasId('rig-neck') },
  {
    id: 'torso',
    label: 'Torso / Peito',
    category: 'tronco',
    matchesNode: hasId('rig-torso'),
    excludeChildPartIds: [
      'neck',
      'head_base',
      'ears',
      'eyes',
      'eyebrows',
      'nose',
      'mouth',
      'facial_hair',
      'face_marks',
      'hair_back',
      'hair_side',
      'hair_front',
      'hair_top',
      'arm_upper_L',
      'arm_upper_R',
      'outfit',
      'collar',
      'necklace',
      'glasses',
      'earrings',
      'headgear',
      'hybrid_horns',
      'back_accessory',
    ],
  },
  {
    id: 'pelvis',
    label: 'Quadril / Pelve',
    category: 'tronco',
    matchesNode: (n) => hasId('rig-pelvis-mesh')(n) || hasId('rig-pelvis')(n),
  },

  // 4. Braços e Mãos (cada segmento isolado!)
  {
    id: 'arm_upper_L',
    label: 'Braço Sup. Esq.',
    category: 'bracos',
    matchesNode: hasRigBone('arm_upper_L'),
    excludeChildPartIds: ['arm_lower_L', 'hand_L'],
  },
  {
    id: 'arm_lower_L',
    label: 'Antebraço Esq.',
    category: 'bracos',
    matchesNode: hasRigBone('arm_lower_L'),
    excludeChildPartIds: ['hand_L'],
  },
  { id: 'hand_L', label: 'Mão Esq.', category: 'bracos', matchesNode: hasRigBone('hand_L') },
  {
    id: 'arm_upper_R',
    label: 'Braço Sup. Dir.',
    category: 'bracos',
    matchesNode: hasRigBone('arm_upper_R'),
    excludeChildPartIds: ['arm_lower_R', 'hand_R'],
  },
  {
    id: 'arm_lower_R',
    label: 'Antebraço Dir.',
    category: 'bracos',
    matchesNode: hasRigBone('arm_lower_R'),
    excludeChildPartIds: ['hand_R'],
  },
  { id: 'hand_R', label: 'Mão Dir.', category: 'bracos', matchesNode: hasRigBone('hand_R') },

  // 5. Pernas e Pés (cada segmento isolado!)
  {
    id: 'thigh_L',
    label: 'Coxa Esq.',
    category: 'pernas',
    matchesNode: hasRigBone('thigh_L'),
    excludeChildPartIds: ['shin_L', 'foot_L'],
  },
  {
    id: 'shin_L',
    label: 'Canela Esq.',
    category: 'pernas',
    matchesNode: hasRigBone('shin_L'),
    excludeChildPartIds: ['foot_L'],
  },
  { id: 'foot_L', label: 'Pé Esq.', category: 'pernas', matchesNode: hasRigBone('foot_L') },
  {
    id: 'thigh_R',
    label: 'Coxa Dir.',
    category: 'pernas',
    matchesNode: hasRigBone('thigh_R'),
    excludeChildPartIds: ['shin_R', 'foot_R'],
  },
  {
    id: 'shin_R',
    label: 'Canela Dir.',
    category: 'pernas',
    matchesNode: hasRigBone('shin_R'),
    excludeChildPartIds: ['foot_R'],
  },
  { id: 'foot_R', label: 'Pé Dir.', category: 'pernas', matchesNode: hasRigBone('foot_R') },
  {
    id: 'prosthetic_leg',
    label: 'Prótese de Perna',
    category: 'pernas',
    matchesNode: hasExportPart('prosthetic_leg'),
  },

  // 6. Roupas, Acessórios e Cena
  { id: 'outfit', label: 'Roupa / Traje', category: 'roupas_acessorios', matchesNode: hasExportPart('outfit') },
  { id: 'collar', label: 'Gola / Cachecol', category: 'roupas_acessorios', matchesNode: hasExportPart('collar') },
  { id: 'glasses', label: 'Óculos / Máscara', category: 'roupas_acessorios', matchesNode: hasExportPart('glasses') },
  { id: 'earrings', label: 'Brincos', category: 'roupas_acessorios', matchesNode: hasExportPart('earrings') },
  { id: 'necklace', label: 'Colar', category: 'roupas_acessorios', matchesNode: hasExportPart('necklace') },
  { id: 'headgear', label: 'Chapéu / Coroa', category: 'roupas_acessorios', matchesNode: hasExportPart('headgear') },
  { id: 'hybrid_horns', label: 'Chifres / Auréola', category: 'roupas_acessorios', matchesNode: hasExportPart('hybrid_horns') },
  { id: 'back_accessory', label: 'Asas / Capa / Costas', category: 'roupas_acessorios', matchesNode: hasExportPart('back_accessory') },
  { id: 'hybrid_tail', label: 'Cauda', category: 'roupas_acessorios', matchesNode: hasExportPart('hybrid_tail') },
  { id: 'hand_prop', label: 'Armas / Escudo', category: 'roupas_acessorios', matchesNode: hasExportPart('hand_prop') },
  {
    id: 'extra_parts',
    label: 'Peças Extras',
    category: 'roupas_acessorios',
    matchesNode: (n) =>
      Boolean(
        n.attrs['data-export-part']?.startsWith('extra_parts_') ||
          n.attrs['data-export-part']?.startsWith('extra_')
      ),
  },
  { id: 'effect', label: 'Efeitos', category: 'roupas_acessorios', matchesNode: hasExportPart('effect') },
  { id: 'frame', label: 'Moldura', category: 'roupas_acessorios', matchesNode: hasExportPart('frame') },
  { id: 'backdrop', label: 'Fundo / Cenário', category: 'roupas_acessorios', matchesNode: hasExportPart('backdrop') },
];

const PART_BY_ID = new Map<string, ModularAvatarPartDef>(
  AVATAR_MODULAR_PARTS.map((p) => [p.id, p])
);

const RENDERABLE_TAGS = new Set(['path', 'rect', 'circle', 'ellipse', 'polygon', 'polyline', 'line', 'text', 'image']);
const UI_OVERLAY_ATTRS = ['data-sculpt-ui', 'data-pose-handle', 'data-acc-gizmo'];

function isUiOverlay(node: SvgNode): boolean {
  return UI_OVERLAY_ATTRS.some((attr) => attr in node.attrs && node.attrs[attr] !== 'false');
}

function hasRenderableDescendant(node: SvgNode): boolean {
  const tag = node.tag.toLowerCase();
  if (tag === 'defs' || isUiOverlay(node)) return false;
  if (RENDERABLE_TAGS.has(tag)) return true;
  return node.children.some(hasRenderableDescendant);
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'parte'
  );
}

/**
 * Discovers all modular anatomical parts & limbs actually present with renderable
 * geometry inside the given Character Studio SVG.
 */
export function discoverAvailableAvatarParts(
  svgSource: string | SVGSVGElement
): ModularAvatarPartDef[] {
  const root = parseSvgXml(svgSourceToString(svgSource));
  if (!root) return [];

  const foundIds = new Set<string>();
  const walk = (node: SvgNode) => {
    if (node.tag.toLowerCase() === 'defs' || isUiOverlay(node)) return;
    for (const def of AVATAR_MODULAR_PARTS) {
      if (!foundIds.has(def.id) && def.matchesNode(node) && hasRenderableDescendant(node)) {
        foundIds.add(def.id);
      }
    }
    for (const ch of node.children) walk(ch);
  };
  walk(root);

  return AVATAR_MODULAR_PARTS.filter((p) => foundIds.has(p.id));
}

function collectReferencedDefIds(node: SvgNode, out: Set<string>): void {
  for (const val of Object.values(node.attrs)) {
    const matches = val.matchAll(/url\(\s*['"]?#([^)'"]+)['"]?\s*\)/gi);
    for (const m of matches) out.add(m[1]);
    if (val.startsWith('#') && val.length > 1) out.add(val.slice(1));
  }
  for (const ch of node.children) {
    if (ch.tag.toLowerCase() !== 'defs') collectReferencedDefIds(ch, out);
  }
}

function pruneUnusedDefs(root: SvgNode): void {
  const usedIds = new Set<string>();
  collectReferencedDefIds(root, usedIds);

  // Also keep chained gradient/clipPath href targets
  const expand = (defsNode: SvgNode) => {
    let added = true;
    while (added) {
      added = false;
      for (const ch of defsNode.children) {
        if (ch.attrs.id && usedIds.has(ch.attrs.id)) {
          const href = ch.attrs.href || ch.attrs['xlink:href'];
          if (href && href.startsWith('#') && !usedIds.has(href.slice(1))) {
            usedIds.add(href.slice(1));
            added = true;
          }
        }
      }
    }
  };

  for (const ch of root.children) {
    if (ch.tag.toLowerCase() === 'defs') {
      expand(ch);
      ch.children = ch.children.filter((d) => !d.attrs.id || usedIds.has(d.attrs.id));
    }
  }
  root.children = root.children.filter(
    (ch) => ch.tag.toLowerCase() !== 'defs' || ch.children.length > 0
  );
}

/**
 * Extracts ONE or MORE anatomical parts/limbs into a clean, self-contained,
 * VectorCraft-compatible SVG preserving all ancestor transforms and referenced `<defs>`.
 */
export function extractAvatarPartsSvg(
  svgSource: string | SVGSVGElement,
  partIds: readonly string[],
  options?: {
    framing?: PartExportFraming;
    size?: number;
    paddingRatio?: number;
    resolveGradients?: boolean;
  }
): ExtractedAvatarPartResult | null {
  const uniqueIds = Array.from(new Set(partIds)).filter((id) => PART_BY_ID.has(id));
  if (uniqueIds.length === 0) return null;

  const parsed = parseSvgXml(svgSourceToString(svgSource));
  if (!parsed) return null;

  const clone = cloneSvgNode(parsed);
  const selectedSet = new Set(uniqueIds);
  const selectedDefs = uniqueIds.map((id) => PART_BY_ID.get(id)!);

  // Build exclusion matchers for nested child bones that were NOT explicitly selected
  const excludedChildMatchers: Array<(n: SvgNode) => boolean> = [];
  for (const def of selectedDefs) {
    if (!def.excludeChildPartIds) continue;
    for (const childId of def.excludeChildPartIds) {
      if (!selectedSet.has(childId)) {
        const childDef = PART_BY_ID.get(childId);
        if (childDef) excludedChildMatchers.push(childDef.matchesNode);
        if (childId === 'head_base') {
          excludedChildMatchers.push(hasId('rig-head'));
        }
      }
    }
  }

  const isSelectedRoot = (n: SvgNode) => selectedDefs.some((d) => d.matchesNode(n));
  const isExcludedChild = (n: SvgNode) => excludedChildMatchers.some((fn) => fn(n));

  // Prune tree: keep `<defs>`, keep ancestors of selected nodes, keep selected nodes minus excluded child bones
  const pruneNode = (node: SvgNode, insideSelected: boolean): boolean => {
    const tag = node.tag.toLowerCase();
    if (isUiOverlay(node)) return false;
    if (tag === 'defs') return true;
    if (node.attrs['data-export-backdrop'] === 'true' && !selectedSet.has('backdrop')) {
      return false;
    }

    const matchedHere = isSelectedRoot(node);
    if (insideSelected) {
      if (!matchedHere && isExcludedChild(node)) {
        // Still check if a deeper descendant IS selected (e.g. torso + hand_L without upper arm)
        const keptChildren: SvgNode[] = [];
        for (const ch of node.children) {
          if (pruneNode(ch, false)) keptChildren.push(ch);
        }
        node.children = keptChildren;
        return keptChildren.length > 0;
      }
      const keptChildren: SvgNode[] = [];
      for (const ch of node.children) {
        if (pruneNode(ch, true)) keptChildren.push(ch);
      }
      node.children = keptChildren;
      return true;
    }

    if (matchedHere) {
      const keptChildren: SvgNode[] = [];
      for (const ch of node.children) {
        if (pruneNode(ch, true)) keptChildren.push(ch);
      }
      node.children = keptChildren;
      return hasRenderableDescendant(node);
    }

    // Not yet inside a selected part: recurse only to preserve wrapper transforms leading to selected targets
    const keptChildren: SvgNode[] = [];
    for (const ch of node.children) {
      if (pruneNode(ch, false)) keptChildren.push(ch);
    }
    node.children = keptChildren;
    return keptChildren.length > 0;
  };

  const keptTop: SvgNode[] = [];
  for (const ch of clone.children) {
    if (pruneNode(ch, false)) keptTop.push(ch);
  }
  clone.children = keptTop;

  if (!hasRenderableDescendant(clone)) return null;

  pruneUnusedDefs(clone);
  if (options?.resolveGradients) {
    resolveGradientsInSvgTree(clone);
  }

  const framing: PartExportFraming = options?.framing ?? 'tight';
  const paddingRatio = options?.paddingRatio ?? 0.14;
  const fullVb = clone.attrs.viewBox || `0 0 ${clone.attrs.width || 320} ${clone.attrs.height || 640}`;
  const fullVbNums = fullVb.split(/[\s,]+/).map(Number);

  const computedBbox = computeSvgNodeBounds(clone);
  const bbox: SvgBoundsRect | null =
    computedBbox && (computedBbox.width > 0.05 || computedBbox.height > 0.05)
      ? computedBbox
      : framing === 'full' && fullVbNums.length === 4 && fullVbNums[2] > 0 && fullVbNums[3] > 0
        ? {
            minX: fullVbNums[0],
            minY: fullVbNums[1],
            maxX: fullVbNums[0] + fullVbNums[2],
            maxY: fullVbNums[1] + fullVbNums[3],
            width: fullVbNums[2],
            height: fullVbNums[3],
          }
        : null;
  if (!bbox) return null;

  let outViewBox = fullVb;
  if (framing === 'tight') {
    const padX = Math.max(6, bbox.width * paddingRatio);
    const padY = Math.max(6, bbox.height * paddingRatio);
    const vx = bbox.minX - padX;
    const vy = bbox.minY - padY;
    const vw = Math.max(24, bbox.width + padX * 2);
    const vh = Math.max(24, bbox.height + padY * 2);
    outViewBox = `${vx.toFixed(2)} ${vy.toFixed(2)} ${vw.toFixed(2)} ${vh.toFixed(2)}`;
  }

  clone.attrs.xmlns = 'http://www.w3.org/2000/svg';
  clone.attrs.viewBox = outViewBox;
  const vbNums = outViewBox.split(/[\s,]+/).map(Number);
  const outSize = options?.size ?? 512;
  if (vbNums.length === 4 && vbNums[2] > 0 && vbNums[3] > 0) {
    const aspect = vbNums[2] / vbNums[3];
    const w = aspect >= 1 ? outSize : Math.max(64, Math.round(outSize * aspect));
    const h = aspect >= 1 ? Math.max(64, Math.round(outSize / aspect)) : outSize;
    clone.attrs.width = String(w);
    clone.attrs.height = String(h);
  } else {
    clone.attrs.width = String(outSize);
    clone.attrs.height = String(outSize);
  }
  delete clone.attrs.class;

  return {
    partIds: uniqueIds,
    svg: serializeSvgNode(clone),
    viewBox: outViewBox,
    bbox,
  };
}

/**
 * Generates a `.zip` bundle containing individual standalone VectorCraft-compatible `.svg`
 * files for every selected non-empty limb/part plus a `rig-manifest.json` describing IDs,
 * categories, labels, viewBoxes, and bounding boxes.
 */
export async function buildAvatarPartsZip(
  svgSource: string | SVGSVGElement,
  characterName: string,
  partIds: readonly string[],
  options?: {
    framing?: PartExportFraming;
    size?: number;
    resolveGradients?: boolean;
  }
): Promise<{ blob: Blob; fileName: string; manifest: AvatarPartsZipManifest }> {
  const rawSvg = svgSourceToString(svgSource);
  const parsedRoot = parseSvgXml(rawSvg);
  const fullViewBox =
    parsedRoot?.attrs.viewBox ||
    `0 0 ${parsedRoot?.attrs.width || 320} ${parsedRoot?.attrs.height || 640}`;

  const framing: PartExportFraming = options?.framing ?? 'tight';
  const charSlug = slugify(characterName || 'personagem');
  const zip = new JSZip();
  const entries: AvatarPartsZipManifestEntry[] = [];

  for (const partId of partIds) {
    const def = PART_BY_ID.get(partId);
    if (!def) continue;
    const extracted = extractAvatarPartsSvg(rawSvg, [partId], {
      framing,
      size: options?.size ?? 512,
      resolveGradients: options?.resolveGradients,
    });
    if (!extracted) continue;

    const partSlug = slugify(def.label);
    const fileName = `${charSlug}-${partSlug}.svg`;
    zip.file(fileName, extracted.svg);
    entries.push({
      id: def.id,
      label: def.label,
      category: def.category,
      fileName,
      viewBox: extracted.viewBox,
      bbox: {
        x: Number(extracted.bbox.minX.toFixed(2)),
        y: Number(extracted.bbox.minY.toFixed(2)),
        width: Number(extracted.bbox.width.toFixed(2)),
        height: Number(extracted.bbox.height.toFixed(2)),
      },
    });
  }

  const manifest: AvatarPartsZipManifest = {
    version: 1,
    characterName: characterName.trim() || 'Personagem',
    framing,
    fullViewBox,
    exportedAt: new Date().toISOString(),
    parts: entries,
  };

  zip.file('rig-manifest.json', JSON.stringify(manifest, null, 2));
  const blob = await zip.generateAsync({ type: 'blob' });
  return {
    blob,
    fileName: `${charSlug}-partes-${framing}.zip`,
    manifest,
  };
}

export interface LayeredAvatarExportPart {
  id: string;
  label: string;
  category: ModularPartCategoryId;
  svg: string;
  viewBox: string;
}

export interface LayeredAvatarExportBundle {
  groupName: string;
  groupedSvg: string;
  viewBox: string;
  parts: LayeredAvatarExportPart[];
}

/**
 * Extracts selected parts in their exact full-canvas coordinates and packs them
 * both as individual aligned SVGs (for Pixel/Vector multi-layer creation) and as
 * a single grouped SVG whose top-level `<g>` layer group is named after the character.
 */
export function buildLayeredCharacterExport(
  svgSource: string | SVGSVGElement,
  characterName: string,
  partIds: readonly string[],
  options?: { size?: number; resolveGradients?: boolean }
): LayeredAvatarExportBundle {
  const rawSvg = svgSourceToString(svgSource);
  const parsedRoot = parseSvgXml(rawSvg);
  const fullViewBox =
    parsedRoot?.attrs.viewBox ||
    `0 0 ${parsedRoot?.attrs.width || 320} ${parsedRoot?.attrs.height || 640}`;
  const groupName = characterName.trim() || 'Personagem';
  const charSlug = slugify(groupName);
  const parts: LayeredAvatarExportPart[] = [];
  const innerGroups: string[] = [];

  for (const partId of partIds) {
    const def = PART_BY_ID.get(partId);
    if (!def) continue;
    const extracted = extractAvatarPartsSvg(rawSvg, [partId], {
      framing: 'full',
      size: options?.size ?? 1024,
      resolveGradients: options?.resolveGradients,
    });
    if (!extracted) continue;
    parts.push({
      id: def.id,
      label: def.label,
      category: def.category,
      svg: extracted.svg,
      viewBox: extracted.viewBox,
    });
    const innerMatch = extracted.svg.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
    if (innerMatch?.[1]) {
      const safeLabel = def.label.replace(/"/g, '&quot;');
      innerGroups.push(
        `<g id="${charSlug}-${def.id}" data-layer-group="${groupName.replace(/"/g, '&quot;')}" data-layer-name="${safeLabel}" data-export-part="${def.id}">${innerMatch[1]}</g>`
      );
    }
  }

  const safeGroupName = groupName.replace(/"/g, '&quot;');
  const groupedSvg =
    innerGroups.length > 0
      ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fullViewBox}" width="640" height="1280"><g id="group-${charSlug}" data-layer-group-root="true" data-layer-name="${safeGroupName}">${innerGroups.join('')}</g></svg>`
      : rawSvg;

  return {
    groupName,
    groupedSvg,
    viewBox: fullViewBox,
    parts,
  };
}
