import type { StudioVectorShape } from '../../../core/types/vault';
import { generateId } from '../../../shared/utils/vaultLogic';

export interface SvgNode {
  tag: string;
  attrs: Record<string, string>;
  children: SvgNode[];
  text: string;
}

export type Matrix2D = [number, number, number, number, number, number];

export interface SvgBoundsRect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface ParsedVectorImportResult {
  width: number;
  height: number;
  bgColor: string;
  shapes: StudioVectorShape[];
}

export const IDENTITY_MATRIX: Matrix2D = [1, 0, 0, 1, 0, 0];

const SKIP_TAGS = new Set([
  'defs',
  'clippath',
  'mask',
  'filter',
  'metadata',
  'title',
  'desc',
  'style',
  'script',
  'lineargradient',
  'radialgradient',
  'pattern',
  'symbol',
  'marker',
]);

const UI_OVERLAY_ATTRS = ['data-sculpt-ui', 'data-pose-handle', 'data-acc-gizmo'];

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function escapeXmlAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeXmlText(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Lightweight, zero-DOM-dependency XML/SVG parser so SVG imports & part extraction
 * work identically in both Browser and Node/Vitest environments.
 */
export function parseSvgXml(rawXml: string): SvgNode | null {
  const cleaned = rawXml
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  const stack: SvgNode[] = [];
  let root: SvgNode | null = null;
  let cursor = 0;
  const len = cleaned.length;

  const parseAttrs = (raw: string): Record<string, string> => {
    const attrs: Record<string, string> = {};
    const re = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(raw)) !== null) {
      attrs[m[1]] = decodeXmlEntities(m[2] ?? m[3] ?? '');
    }
    return attrs;
  };

  while (cursor < len) {
    const lt = cleaned.indexOf('<', cursor);
    if (lt < 0) {
      if (stack.length > 0) {
        stack[stack.length - 1].text += decodeXmlEntities(cleaned.slice(cursor));
      }
      break;
    }

    if (lt > cursor && stack.length > 0) {
      stack[stack.length - 1].text += decodeXmlEntities(cleaned.slice(cursor, lt));
    }

    const gt = cleaned.indexOf('>', lt + 1);
    if (gt < 0) break;

    const rawTag = cleaned.slice(lt + 1, gt).trim();
    cursor = gt + 1;
    if (!rawTag || rawTag.startsWith('!')) continue;

    if (rawTag.startsWith('/')) {
      const closingName = rawTag.slice(1).trim().toLowerCase();
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].tag.toLowerCase() === closingName) {
          stack.length = i;
          break;
        }
      }
      continue;
    }

    const selfClosing = rawTag.endsWith('/');
    const body = selfClosing ? rawTag.slice(0, -1).trim() : rawTag;
    const spaceIdx = body.search(/[\s\t\r\n]/);
    const tag = spaceIdx < 0 ? body : body.slice(0, spaceIdx);
    const attrStr = spaceIdx < 0 ? '' : body.slice(spaceIdx + 1);

    const node: SvgNode = {
      tag,
      attrs: parseAttrs(attrStr),
      children: [],
      text: '',
    };

    if (stack.length > 0) {
      stack[stack.length - 1].children.push(node);
    } else if (tag.toLowerCase() === 'svg') {
      root = node;
    }

    if (!selfClosing) {
      stack.push(node);
    }
  }

  return root;
}

export function cloneSvgNode(node: SvgNode): SvgNode {
  return {
    tag: node.tag,
    attrs: { ...node.attrs },
    text: node.text,
    children: node.children.map(cloneSvgNode),
  };
}

export function serializeSvgNode(node: SvgNode): string {
  const attrParts: string[] = [];
  for (const [k, v] of Object.entries(node.attrs)) {
    attrParts.push(`${k}="${escapeXmlAttr(v)}"`);
  }
  const open = attrParts.length > 0 ? `<${node.tag} ${attrParts.join(' ')}` : `<${node.tag}`;
  if (node.children.length === 0 && !node.text) {
    return `${open} />`;
  }
  const inner =
    (node.text ? escapeXmlText(node.text) : '') +
    node.children.map(serializeSvgNode).join('');
  return `${open}>${inner}</${node.tag}>`;
}

export function svgSourceToString(svgSource: string | SVGSVGElement): string {
  if (typeof svgSource === 'string') return svgSource;
  if (typeof XMLSerializer !== 'undefined') {
    return new XMLSerializer().serializeToString(svgSource);
  }
  return svgSource.outerHTML || '';
}

function isUiOverlayNode(node: SvgNode): boolean {
  for (const attr of UI_OVERLAY_ATTRS) {
    if (attr in node.attrs && node.attrs[attr] !== 'false') return true;
  }
  return false;
}

function stripUiOverlayNodes(node: SvgNode): void {
  node.children = node.children.filter((child) => !isUiOverlayNode(child));
  for (const child of node.children) {
    stripUiOverlayNodes(child);
  }
}

export function multiplyMatrix(m1: Matrix2D, m2: Matrix2D): Matrix2D {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

export function applyMatrix(m: Matrix2D, x: number, y: number): { x: number; y: number } {
  return {
    x: m[0] * x + m[2] * y + m[4],
    y: m[1] * x + m[3] * y + m[5],
  };
}

export function parseTransformAttr(raw?: string): Matrix2D {
  if (!raw || !raw.trim()) return IDENTITY_MATRIX;
  let mat: Matrix2D = IDENTITY_MATRIX;
  const re = /([a-zA-Z]+)\s*\(([^)]*)\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    const fn = m[1].toLowerCase();
    const nums = m[2]
      .trim()
      .split(/[\s,]+/)
      .map(Number)
      .filter((n) => Number.isFinite(n));
    let step: Matrix2D = IDENTITY_MATRIX;
    if (fn === 'translate' && nums.length >= 1) {
      step = [1, 0, 0, 1, nums[0], nums[1] ?? 0];
    } else if (fn === 'scale' && nums.length >= 1) {
      const sx = nums[0];
      const sy = nums.length >= 2 ? nums[1] : sx;
      step = [sx, 0, 0, sy, 0, 0];
    } else if (fn === 'rotate' && nums.length >= 1) {
      const rad = (nums[0] * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      if (nums.length >= 3) {
        const cx = nums[1];
        const cy = nums[2];
        step = multiplyMatrix(
          multiplyMatrix([1, 0, 0, 1, cx, cy], [cos, sin, -sin, cos, 0, 0]),
          [1, 0, 0, 1, -cx, -cy]
        );
      } else {
        step = [cos, sin, -sin, cos, 0, 0];
      }
    } else if (fn === 'skewx' && nums.length >= 1) {
      step = [1, 0, Math.tan((nums[0] * Math.PI) / 180), 1, 0, 0];
    } else if (fn === 'skewy' && nums.length >= 1) {
      step = [1, Math.tan((nums[0] * Math.PI) / 180), 0, 1, 0, 0];
    } else if (fn === 'matrix' && nums.length >= 6) {
      step = [nums[0], nums[1], nums[2], nums[3], nums[4], nums[5]];
    }
    mat = multiplyMatrix(mat, step);
  }
  return mat;
}

function parseStyleMap(style?: string): Record<string, string> {
  const map: Record<string, string> = {};
  if (!style) return map;
  for (const part of style.split(';')) {
    const idx = part.indexOf(':');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim().toLowerCase();
    const v = part.slice(idx + 1).trim();
    if (k && v) map[k] = v;
  }
  return map;
}

function getEffectiveAttr(node: SvgNode, styleMap: Record<string, string>, name: string): string | undefined {
  return styleMap[name.toLowerCase()] ?? node.attrs[name] ?? node.attrs[name.toLowerCase()];
}

/**
 * Extracts `<linearGradient>` / `<radialGradient>` definitions into a map from gradient ID
 * to a representative solid color (for VectorCraft flat shape rendering).
 */
export function buildGradientColorMap(root: SvgNode): Map<string, string> {
  const directColors = new Map<string, string>();
  const hrefLinks = new Map<string, string>();

  const walk = (node: SvgNode) => {
    const tag = node.tag.toLowerCase();
    if ((tag === 'lineargradient' || tag === 'radialgradient') && node.attrs.id) {
      const id = node.attrs.id;
      const href = node.attrs.href || node.attrs['xlink:href'];
      if (href && href.startsWith('#')) {
        hrefLinks.set(id, href.slice(1));
      }
      const stops: Array<{ color: string; opacity: number }> = [];
      for (const ch of node.children) {
        if (ch.tag.toLowerCase() !== 'stop') continue;
        const st = parseStyleMap(ch.attrs.style);
        const col = st['stop-color'] || ch.attrs['stop-color'] || '';
        const opRaw = st['stop-opacity'] ?? ch.attrs['stop-opacity'];
        const op = opRaw !== undefined ? Number(opRaw) : 1;
        if (col && col !== 'none' && col !== 'transparent') {
          stops.push({ color: col, opacity: Number.isFinite(op) ? op : 1 });
        }
      }
      const visibleStops = stops.filter((s) => s.opacity > 0.05);
      const chosen =
        visibleStops[0]?.color || stops[0]?.color || '';
      if (chosen) {
        directColors.set(id, chosen);
      }
    }
    for (const ch of node.children) walk(ch);
  };
  walk(root);

  // Resolve chained href gradients (up to 4 hops)
  for (let pass = 0; pass < 4; pass++) {
    for (const [id, targetId] of hrefLinks.entries()) {
      if (!directColors.has(id) && directColors.has(targetId)) {
        directColors.set(id, directColors.get(targetId)!);
      }
    }
  }
  return directColors;
}

function resolvePaintValue(
  raw: string | undefined,
  gradients: Map<string, string>,
  fallback: string
): string {
  if (raw === undefined) return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (trimmed === 'none' || trimmed === 'transparent') return 'none';
  const urlMatch = trimmed.match(/^url\(\s*['"]?#([^)'"]+)['"]?\s*\)$/i);
  if (urlMatch) {
    return gradients.get(urlMatch[1]) || '#CBD5E1';
  }
  if (trimmed === 'currentColor') return '#E2E8F0';
  return trimmed;
}

/**
 * Replaces `fill="url(#...)"` and `stroke="url(#...)"` in an SvgNode tree with resolved
 * solid colors when producing compatibility-flattened SVGs.
 */
export function resolveGradientsInSvgTree(root: SvgNode): void {
  const gradMap = buildGradientColorMap(root);
  const walk = (node: SvgNode) => {
    if (SKIP_TAGS.has(node.tag.toLowerCase())) return;
    if (node.attrs.fill && /^url\(/i.test(node.attrs.fill.trim())) {
      node.attrs.fill = resolvePaintValue(node.attrs.fill, gradMap, '#CBD5E1');
    }
    if (node.attrs.stroke && /^url\(/i.test(node.attrs.stroke.trim())) {
      node.attrs.stroke = resolvePaintValue(node.attrs.stroke, gradMap, '#1E293B');
    }
    for (const ch of node.children) walk(ch);
  };
  walk(root);
}

/**
 * Produces a clean, valid, standalone SVG XML string from either a live SVGSVGElement
 * or an SVG string — stripping interactive sculpt/pose overlays and ensuring `xmlns`,
 * valid `viewBox`, and numeric `width`/`height`.
 */
export function prepareStandaloneAvatarSvg(
  svgSource: string | SVGSVGElement,
  options?: { resolveGradients?: boolean; stripBackdrop?: boolean }
): string {
  const raw = svgSourceToString(svgSource);
  const parsed = parseSvgXml(raw);
  if (!parsed) return raw;

  stripUiOverlayNodes(parsed);
  if (options?.stripBackdrop) {
    const stripBg = (node: SvgNode) => {
      node.children = node.children.filter(
        (ch) => ch.attrs['data-export-backdrop'] !== 'true' && ch.attrs['data-export-part'] !== 'backdrop'
      );
      for (const ch of node.children) stripBg(ch);
    };
    stripBg(parsed);
  }
  if (options?.resolveGradients) {
    resolveGradientsInSvgTree(parsed);
  }

  parsed.attrs.xmlns = 'http://www.w3.org/2000/svg';
  const vb = (parsed.attrs.viewBox || '').trim().split(/[\s,]+/).map(Number);
  if (vb.length === 4 && vb.every(Number.isFinite) && vb[2] > 0 && vb[3] > 0) {
    if (!parsed.attrs.width || !Number.isFinite(Number(parsed.attrs.width))) {
      parsed.attrs.width = String(Math.round(vb[2]));
    }
    if (!parsed.attrs.height || !Number.isFinite(Number(parsed.attrs.height))) {
      parsed.attrs.height = String(Math.round(vb[3]));
    }
  } else {
    const w = Number(parsed.attrs.width) || 320;
    const h = Number(parsed.attrs.height) || 640;
    parsed.attrs.viewBox = `0 0 ${w} ${h}`;
    parsed.attrs.width = String(w);
    parsed.attrs.height = String(h);
  }

  // Strip React className / transient inline transition styles
  delete parsed.attrs.class;

  return serializeSvgNode(parsed);
}

// --- Full SVG Path `d` Tokenizer & Curve Sampler ---

interface SampledSubpath {
  points: Array<{ x: number; y: number }>;
  closed: boolean;
}

function sampleCubic(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  steps = 8
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const x =
      mt * mt * mt * x0 +
      3 * mt * mt * t * x1 +
      3 * mt * t * t * x2 +
      t * t * t * x3;
    const y =
      mt * mt * mt * y0 +
      3 * mt * mt * t * y1 +
      3 * mt * t * t * y2 +
      t * t * t * y3;
    pts.push({ x, y });
  }
  return pts;
}

function sampleQuad(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  steps = 6
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    pts.push({
      x: mt * mt * x0 + 2 * mt * t * x1 + t * t * x2,
      y: mt * mt * y0 + 2 * mt * t * y1 + t * t * y2,
    });
  }
  return pts;
}

function sampleEllipticalArc(
  x1: number,
  y1: number,
  rxIn: number,
  ryIn: number,
  phiDeg: number,
  largeArcFlag: number,
  sweepFlag: number,
  x2: number,
  y2: number,
  steps = 10
): Array<{ x: number; y: number }> {
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx < 1e-4 || ry < 1e-4 || (Math.abs(x1 - x2) < 1e-4 && Math.abs(y1 - y2) < 1e-4)) {
    return [{ x: x2, y: y2 }];
  }
  const phi = (phiDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);

  const dx2 = (x1 - x2) / 2;
  const dy2 = (y1 - y2) / 2;
  const x1p = cosPhi * dx2 + sinPhi * dy2;
  const y1p = -sinPhi * dx2 + cosPhi * dy2;

  const rxSq = rx * rx;
  const rySq = ry * ry;
  const x1pSq = x1p * x1p;
  const y1pSq = y1p * y1p;

  const lambda = x1pSq / rxSq + y1pSq / rySq;
  if (lambda > 1) {
    const s = Math.sqrt(lambda);
    rx *= s;
    ry *= s;
  }

  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const num = Math.max(0, rx2 * ry2 - rx2 * y1pSq - ry2 * x1pSq);
  const den = Math.max(1e-9, rx2 * y1pSq + ry2 * x1pSq);
  const sign = largeArcFlag === sweepFlag ? -1 : 1;
  const coef = sign * Math.sqrt(num / den);
  const cxp = coef * ((rx * y1p) / ry);
  const cyp = coef * (-(ry * x1p) / rx);

  const cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) / 2;
  const cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) / 2;

  const vecAngle = (ux: number, uy: number, vx: number, vy: number) => {
    const dot = ux * vx + uy * vy;
    const mag = Math.max(1e-9, Math.hypot(ux, uy) * Math.hypot(vx, vy));
    const ang = Math.acos(Math.max(-1, Math.min(1, dot / mag)));
    return ux * vy - uy * vx < 0 ? -ang : ang;
  };

  const theta1 = vecAngle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dTheta = vecAngle(
    (x1p - cxp) / rx,
    (y1p - cyp) / ry,
    (-x1p - cxp) / rx,
    (-y1p - cyp) / ry
  );
  if (!sweepFlag && dTheta > 0) dTheta -= Math.PI * 2;
  if (sweepFlag && dTheta < 0) dTheta += Math.PI * 2;

  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 1; i <= steps; i++) {
    const t = theta1 + (dTheta * i) / steps;
    const cosT = Math.cos(t);
    const sinT = Math.sin(t);
    pts.push({
      x: cosPhi * rx * cosT - sinPhi * ry * sinT + cx,
      y: sinPhi * rx * cosT + cosPhi * ry * sinT + cy,
    });
  }
  return pts;
}

export function sampleSvgPathSubpaths(d: string): SampledSubpath[] {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens || tokens.length === 0) return [];

  const subpaths: SampledSubpath[] = [];
  let current: SampledSubpath | null = null;
  let i = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let prevC2x = 0;
  let prevC2y = 0;
  let prevQ1x = 0;
  let prevQ1y = 0;
  let prevCmd = '';

  const isCmd = (tok: string) => /^[a-zA-Z]$/.test(tok);
  const nextNum = () => (i < tokens.length && !isCmd(tokens[i]) ? Number(tokens[i++]) : NaN);

  const pushSubpath = () => {
    if (current && current.points.length >= 2) {
      subpaths.push(current);
    }
    current = null;
  };

  while (i < tokens.length) {
    if (isCmd(tokens[i])) {
      cmd = tokens[i++];
    } else if (!cmd) {
      break;
    }

    const upper = cmd.toUpperCase();
    const rel = cmd !== upper;

    if (upper === 'M') {
      const x = nextNum();
      const y = nextNum();
      if (!Number.isFinite(x) || !Number.isFinite(y)) break;
      pushSubpath();
      cx = rel ? cx + x : x;
      cy = rel ? cy + y : y;
      sx = cx;
      sy = cy;
      current = { points: [{ x: cx, y: cy }], closed: false };
      prevCmd = upper;
      cmd = rel ? 'l' : 'L';
    } else if (upper === 'L') {
      const x = nextNum();
      const y = nextNum();
      if (!Number.isFinite(x) || !Number.isFinite(y)) break;
      cx = rel ? cx + x : x;
      cy = rel ? cy + y : y;
      if (!current) current = { points: [{ x: cx, y: cy }], closed: false };
      else current.points.push({ x: cx, y: cy });
      prevCmd = upper;
    } else if (upper === 'H') {
      const x = nextNum();
      if (!Number.isFinite(x)) break;
      cx = rel ? cx + x : x;
      if (!current) current = { points: [{ x: cx, y: cy }], closed: false };
      else current.points.push({ x: cx, y: cy });
      prevCmd = upper;
    } else if (upper === 'V') {
      const y = nextNum();
      if (!Number.isFinite(y)) break;
      cy = rel ? cy + y : y;
      if (!current) current = { points: [{ x: cx, y: cy }], closed: false };
      else current.points.push({ x: cx, y: cy });
      prevCmd = upper;
    } else if (upper === 'C') {
      const x1 = nextNum();
      const y1 = nextNum();
      const x2 = nextNum();
      const y2 = nextNum();
      const x = nextNum();
      const y = nextNum();
      if (!Number.isFinite(y)) break;
      const ax1 = rel ? cx + x1 : x1;
      const ay1 = rel ? cy + y1 : y1;
      const ax2 = rel ? cx + x2 : x2;
      const ay2 = rel ? cy + y2 : y2;
      const ax = rel ? cx + x : x;
      const ay = rel ? cy + y : y;
      if (!current) current = { points: [{ x: cx, y: cy }], closed: false };
      current.points.push(...sampleCubic(cx, cy, ax1, ay1, ax2, ay2, ax, ay));
      prevC2x = ax2;
      prevC2y = ay2;
      cx = ax;
      cy = ay;
      prevCmd = upper;
    } else if (upper === 'S') {
      const x2 = nextNum();
      const y2 = nextNum();
      const x = nextNum();
      const y = nextNum();
      if (!Number.isFinite(y)) break;
      const ax1 = prevCmd === 'C' || prevCmd === 'S' ? 2 * cx - prevC2x : cx;
      const ay1 = prevCmd === 'C' || prevCmd === 'S' ? 2 * cy - prevC2y : cy;
      const ax2 = rel ? cx + x2 : x2;
      const ay2 = rel ? cy + y2 : y2;
      const ax = rel ? cx + x : x;
      const ay = rel ? cy + y : y;
      if (!current) current = { points: [{ x: cx, y: cy }], closed: false };
      current.points.push(...sampleCubic(cx, cy, ax1, ay1, ax2, ay2, ax, ay));
      prevC2x = ax2;
      prevC2y = ay2;
      cx = ax;
      cy = ay;
      prevCmd = upper;
    } else if (upper === 'Q') {
      const x1 = nextNum();
      const y1 = nextNum();
      const x = nextNum();
      const y = nextNum();
      if (!Number.isFinite(y)) break;
      const ax1 = rel ? cx + x1 : x1;
      const ay1 = rel ? cy + y1 : y1;
      const ax = rel ? cx + x : x;
      const ay = rel ? cy + y : y;
      if (!current) current = { points: [{ x: cx, y: cy }], closed: false };
      current.points.push(...sampleQuad(cx, cy, ax1, ay1, ax, ay));
      prevQ1x = ax1;
      prevQ1y = ay1;
      cx = ax;
      cy = ay;
      prevCmd = upper;
    } else if (upper === 'T') {
      const x = nextNum();
      const y = nextNum();
      if (!Number.isFinite(y)) break;
      const ax1 = prevCmd === 'Q' || prevCmd === 'T' ? 2 * cx - prevQ1x : cx;
      const ay1 = prevCmd === 'Q' || prevCmd === 'T' ? 2 * cy - prevQ1y : cy;
      const ax = rel ? cx + x : x;
      const ay = rel ? cy + y : y;
      if (!current) current = { points: [{ x: cx, y: cy }], closed: false };
      current.points.push(...sampleQuad(cx, cy, ax1, ay1, ax, ay));
      prevQ1x = ax1;
      prevQ1y = ay1;
      cx = ax;
      cy = ay;
      prevCmd = upper;
    } else if (upper === 'A') {
      const rx = nextNum();
      const ry = nextNum();
      const rot = nextNum();
      const largeArc = nextNum();
      const sweep = nextNum();
      const x = nextNum();
      const y = nextNum();
      if (!Number.isFinite(y)) break;
      const ax = rel ? cx + x : x;
      const ay = rel ? cy + y : y;
      if (!current) current = { points: [{ x: cx, y: cy }], closed: false };
      current.points.push(...sampleEllipticalArc(cx, cy, rx, ry, rot, largeArc, sweep, ax, ay));
      cx = ax;
      cy = ay;
      prevCmd = upper;
    } else if (upper === 'Z') {
      if (current) {
        current.closed = true;
        pushSubpath();
      }
      cx = sx;
      cy = sy;
      prevCmd = upper;
      cmd = '';
    } else {
      break;
    }
  }

  pushSubpath();
  return subpaths;
}

interface InheritedStyle {
  fill: string;
  stroke: string;
  strokeWidth: number;
  opacity: number;
  dash: StudioVectorShape['dash'];
}

function parseDash(raw?: string): StudioVectorShape['dash'] {
  if (!raw || raw === 'none') return 'solid';
  const nums = raw.split(/[\s,]+/).map(Number).filter(Number.isFinite);
  if (nums.length === 0) return 'solid';
  return nums[0] <= 3 ? 'dotted' : 'dashed';
}

function makePathShape(
  pts: Array<{ x: number; y: number }>,
  opts: {
    name: string;
    fill: string;
    stroke: string;
    strokeWidth: number;
    opacity: number;
    closed: boolean;
    dash: StudioVectorShape['dash'];
  }
): StudioVectorShape | null {
  if (pts.length < 2) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const rounded = pts.map((p) => {
    const rx = Number(p.x.toFixed(1));
    const ry = Number(p.y.toFixed(1));
    if (rx < minX) minX = rx;
    if (ry < minY) minY = ry;
    if (rx > maxX) maxX = rx;
    if (ry > maxY) maxY = ry;
    return { x: rx, y: ry };
  });
  return {
    id: generateId('vec'),
    name: opts.name,
    kind: 'path',
    x: minX,
    y: minY,
    width: Math.max(2, Number((maxX - minX).toFixed(1))),
    height: Math.max(2, Number((maxY - minY).toFixed(1))),
    fill: opts.fill,
    stroke: opts.stroke === 'none' ? '#FFFFFF' : opts.stroke,
    strokeWidth: opts.stroke === 'none' ? 0 : opts.strokeWidth,
    opacity: opts.opacity,
    rotation: 0,
    visible: true,
    locked: false,
    smooth: false,
    closed: opts.closed,
    dash: opts.dash,
    points: rounded,
  };
}

function sampleEllipsePoints(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  mat: Matrix2D,
  steps = 20
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    pts.push(applyMatrix(mat, cx + Math.cos(a) * rx, cy + Math.sin(a) * ry));
  }
  return pts;
}

function isAxisAlignedMatrix(m: Matrix2D): boolean {
  return Math.abs(m[1]) < 1e-3 && Math.abs(m[2]) < 1e-3;
}

/**
 * Computes exact root-SVG bounding box for any SvgNode tree (applying nested transforms).
 */
export function computeSvgNodeBounds(root: SvgNode): SvgBoundsRect | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let hasAny = false;

  const includePt = (p: { x: number; y: number }) => {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    hasAny = true;
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  };

  const walk = (node: SvgNode, parentMat: Matrix2D) => {
    const tag = node.tag.toLowerCase();
    if (SKIP_TAGS.has(tag) || isUiOverlayNode(node)) return;
    const style = parseStyleMap(node.attrs.style);
    if (style.display === 'none' || node.attrs.display === 'none') return;
    if (style.visibility === 'hidden' || node.attrs.visibility === 'hidden') return;

    const mat = multiplyMatrix(parentMat, parseTransformAttr(node.attrs.transform));

    if (tag === 'path' && node.attrs.d) {
      for (const sp of sampleSvgPathSubpaths(node.attrs.d)) {
        for (const p of sp.points) includePt(applyMatrix(mat, p.x, p.y));
      }
    } else if (tag === 'rect' || tag === 'image') {
      const x = Number(node.attrs.x || 0);
      const y = Number(node.attrs.y || 0);
      const w = Number(node.attrs.width || 0);
      const h = Number(node.attrs.height || 0);
      if (w > 0 && h > 0) {
        includePt(applyMatrix(mat, x, y));
        includePt(applyMatrix(mat, x + w, y));
        includePt(applyMatrix(mat, x + w, y + h));
        includePt(applyMatrix(mat, x, y + h));
      }
    } else if (tag === 'circle' || tag === 'ellipse') {
      const cx = Number(node.attrs.cx || 0);
      const cy = Number(node.attrs.cy || 0);
      const rx = tag === 'circle' ? Number(node.attrs.r || 0) : Number(node.attrs.rx || 0);
      const ry = tag === 'circle' ? rx : Number(node.attrs.ry || 0);
      if (rx > 0 && ry > 0) {
        for (const p of sampleEllipsePoints(cx, cy, rx, ry, mat, 16)) includePt(p);
      }
    } else if (tag === 'line') {
      includePt(applyMatrix(mat, Number(node.attrs.x1 || 0), Number(node.attrs.y1 || 0)));
      includePt(applyMatrix(mat, Number(node.attrs.x2 || 0), Number(node.attrs.y2 || 0)));
    } else if (tag === 'polygon' || tag === 'polyline') {
      const nums = (node.attrs.points || '').trim().split(/[\s,]+/).map(Number);
      for (let i = 0; i + 1 < nums.length; i += 2) {
        if (Number.isFinite(nums[i]) && Number.isFinite(nums[i + 1])) {
          includePt(applyMatrix(mat, nums[i], nums[i + 1]));
        }
      }
    } else if (tag === 'text' && node.text.trim()) {
      const x = Number(node.attrs.x || 0);
      const y = Number(node.attrs.y || 0);
      const fs = Number(node.attrs['font-size'] || 16);
      const estW = node.text.trim().length * fs * 0.6;
      includePt(applyMatrix(mat, x, y - fs));
      includePt(applyMatrix(mat, x + estW, y));
    }

    for (const ch of node.children) walk(ch, mat);
  };

  walk(root, IDENTITY_MATRIX);
  if (!hasAny) return null;

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(0, maxX - minX),
    height: Math.max(0, maxY - minY),
  };
}

/**
 * Full-fidelity SVG -> StudioVectorShape[] importer supporting:
 * - `<path>` (all commands M/L/H/V/C/S/Q/T/A/Z + multi-subpath splitting)
 * - `<rect>`, `<circle>`, `<ellipse>`, `<line>`, `<polygon>`, `<polyline>`, `<text>`
 * - Nested `<g transform="...">` affine transform matrices
 * - `<defs>` `<linearGradient>` / `<radialGradient>` resolution (`url(#id)` -> hex)
 * - Inherited `fill`, `stroke`, `stroke-width`, `opacity`, `style="..."`
 * - Automatic viewBox -> target canvas centering & scaling
 */
export function parseSvgToVectorShapes(
  svgSource: string | SVGSVGElement,
  targetCanvas?: { width: number; height: number; fitRatio?: number }
): ParsedVectorImportResult {
  const raw = svgSourceToString(svgSource);
  const root = parseSvgXml(raw);
  if (!root) {
    return {
      width: targetCanvas?.width || 1080,
      height: targetCanvas?.height || 1080,
      bgColor: '#121720',
      shapes: [],
    };
  }

  const vbParts = (root.attrs.viewBox || '').trim().split(/[\s,]+/).map(Number);
  const hasVb =
    vbParts.length === 4 &&
    vbParts.every(Number.isFinite) &&
    vbParts[2] > 0 &&
    vbParts[3] > 0;
  const vbX = hasVb ? vbParts[0] : 0;
  const vbY = hasVb ? vbParts[1] : 0;
  const srcW = hasVb ? vbParts[2] : Number(root.attrs.width) || 1080;
  const srcH = hasVb ? vbParts[3] : Number(root.attrs.height) || 1080;

  const outW = targetCanvas?.width || Math.max(64, Math.round(srcW));
  const outH = targetCanvas?.height || Math.max(64, Math.round(srcH));
  const fitRatio = targetCanvas ? (targetCanvas.fitRatio ?? 0.88) : 1;
  const scale = targetCanvas
    ? Math.min((outW * fitRatio) / Math.max(1, srcW), (outH * fitRatio) / Math.max(1, srcH))
    : 1;
  const offX = targetCanvas ? (outW - srcW * scale) / 2 : 0;
  const offY = targetCanvas ? (outH - srcH * scale) / 2 : 0;

  const rootFitMatrix: Matrix2D = [
    scale,
    0,
    0,
    scale,
    offX - vbX * scale,
    offY - vbY * scale,
  ];

  const gradients = buildGradientColorMap(root);
  const shapes: StudioVectorShape[] = [];
  let seq = 0;

  const walk = (node: SvgNode, parentMat: Matrix2D, inherited: InheritedStyle, partHint: string) => {
    const tag = node.tag.toLowerCase();
    if (SKIP_TAGS.has(tag) || isUiOverlayNode(node)) return;

    const styleMap = parseStyleMap(node.attrs.style);
    if (getEffectiveAttr(node, styleMap, 'display') === 'none') return;
    if (getEffectiveAttr(node, styleMap, 'visibility') === 'hidden') return;

    const localMat = parseTransformAttr(node.attrs.transform);
    const mat = multiplyMatrix(parentMat, localMat);

    const fillRaw = getEffectiveAttr(node, styleMap, 'fill');
    const strokeRaw = getEffectiveAttr(node, styleMap, 'stroke');
    const swRaw = getEffectiveAttr(node, styleMap, 'stroke-width') ?? getEffectiveAttr(node, styleMap, 'strokeWidth');
    const opRaw = getEffectiveAttr(node, styleMap, 'opacity');
    const fillOpRaw = getEffectiveAttr(node, styleMap, 'fill-opacity');
    const dashRaw = getEffectiveAttr(node, styleMap, 'stroke-dasharray');

    const nextOpacity = Math.max(
      0,
      Math.min(1, inherited.opacity * (opRaw !== undefined && Number.isFinite(Number(opRaw)) ? Number(opRaw) : 1))
    );
    const fillOpacity =
      fillOpRaw !== undefined && Number.isFinite(Number(fillOpRaw)) ? Number(fillOpRaw) : 1;
    const effectiveOpacity = Math.max(0, Math.min(1, Number((nextOpacity * fillOpacity).toFixed(3))));

    const nextStyle: InheritedStyle = {
      fill: fillRaw !== undefined ? resolvePaintValue(fillRaw, gradients, inherited.fill) : inherited.fill,
      stroke:
        strokeRaw !== undefined ? resolvePaintValue(strokeRaw, gradients, inherited.stroke) : inherited.stroke,
      strokeWidth:
        swRaw !== undefined && Number.isFinite(Number(swRaw))
          ? Number(swRaw)
          : inherited.strokeWidth,
      opacity: nextOpacity,
      dash: dashRaw !== undefined ? parseDash(dashRaw) : inherited.dash,
    };

    const nextPartHint = node.attrs['data-export-part'] || node.attrs['data-rig-bone'] || partHint;
    const labelPrefix = nextPartHint ? `${nextPartHint} ` : '';
    const avgScale = (Math.hypot(mat[0], mat[1]) + Math.hypot(mat[2], mat[3])) / 2;
    const scaledStrokeW =
      nextStyle.stroke === 'none'
        ? 0
        : Math.max(0.5, Number((nextStyle.strokeWidth * avgScale).toFixed(1)));

    const isInvisible =
      effectiveOpacity <= 0.005 || (nextStyle.fill === 'none' && (nextStyle.stroke === 'none' || scaledStrokeW <= 0));

    if (!isInvisible) {
      if (tag === 'path' && node.attrs.d) {
        const subpaths = sampleSvgPathSubpaths(node.attrs.d);
        for (const sp of subpaths) {
          seq += 1;
          const transformed = sp.points.map((p) => applyMatrix(mat, p.x, p.y));
          const shape = makePathShape(transformed, {
            name: `${labelPrefix}Traço ${seq}`.trim(),
            fill: nextStyle.fill,
            stroke: nextStyle.stroke,
            strokeWidth: scaledStrokeW,
            opacity: effectiveOpacity,
            closed: sp.closed,
            dash: nextStyle.dash,
          });
          if (shape) shapes.push(shape);
        }
      } else if (tag === 'rect') {
        const x = Number(node.attrs.x || 0);
        const y = Number(node.attrs.y || 0);
        const w = Number(node.attrs.width || 0);
        const h = Number(node.attrs.height || 0);
        if (w > 0 && h > 0) {
          seq += 1;
          if (isAxisAlignedMatrix(mat)) {
            const p0 = applyMatrix(mat, x, y);
            const p1 = applyMatrix(mat, x + w, y + h);
            const rx = Number(node.attrs.rx || 0) * Math.abs(mat[0]);
            shapes.push({
              id: generateId('vec'),
              name: `${labelPrefix}Retângulo ${seq}`.trim(),
              kind: 'rect',
              x: Number(Math.min(p0.x, p1.x).toFixed(1)),
              y: Number(Math.min(p0.y, p1.y).toFixed(1)),
              width: Math.max(2, Number(Math.abs(p1.x - p0.x).toFixed(1))),
              height: Math.max(2, Number(Math.abs(p1.y - p0.y).toFixed(1))),
              radius: Math.max(0, Math.round(rx)),
              fill: nextStyle.fill,
              stroke: nextStyle.stroke === 'none' ? '#FFFFFF' : nextStyle.stroke,
              strokeWidth: scaledStrokeW,
              opacity: effectiveOpacity,
              rotation: 0,
              visible: true,
              locked: false,
              dash: nextStyle.dash,
            });
          } else {
            const corners = [
              applyMatrix(mat, x, y),
              applyMatrix(mat, x + w, y),
              applyMatrix(mat, x + w, y + h),
              applyMatrix(mat, x, y + h),
            ];
            const shape = makePathShape(corners, {
              name: `${labelPrefix}Retângulo ${seq}`.trim(),
              fill: nextStyle.fill,
              stroke: nextStyle.stroke,
              strokeWidth: scaledStrokeW,
              opacity: effectiveOpacity,
              closed: true,
              dash: nextStyle.dash,
            });
            if (shape) shapes.push(shape);
          }
        }
      } else if (tag === 'circle' || tag === 'ellipse') {
        const cx = Number(node.attrs.cx || 0);
        const cy = Number(node.attrs.cy || 0);
        const rx = tag === 'circle' ? Number(node.attrs.r || 0) : Number(node.attrs.rx || 0);
        const ry = tag === 'circle' ? rx : Number(node.attrs.ry || 0);
        if (rx > 0 && ry > 0) {
          seq += 1;
          if (isAxisAlignedMatrix(mat)) {
            const p0 = applyMatrix(mat, cx - rx, cy - ry);
            const p1 = applyMatrix(mat, cx + rx, cy + ry);
            shapes.push({
              id: generateId('vec'),
              name: `${labelPrefix}Elipse ${seq}`.trim(),
              kind: 'ellipse',
              x: Number(Math.min(p0.x, p1.x).toFixed(1)),
              y: Number(Math.min(p0.y, p1.y).toFixed(1)),
              width: Math.max(2, Number(Math.abs(p1.x - p0.x).toFixed(1))),
              height: Math.max(2, Number(Math.abs(p1.y - p0.y).toFixed(1))),
              fill: nextStyle.fill,
              stroke: nextStyle.stroke === 'none' ? '#FFFFFF' : nextStyle.stroke,
              strokeWidth: scaledStrokeW,
              opacity: effectiveOpacity,
              rotation: 0,
              visible: true,
              locked: false,
              dash: nextStyle.dash,
            });
          } else {
            const pts = sampleEllipsePoints(cx, cy, rx, ry, mat, 20);
            const shape = makePathShape(pts, {
              name: `${labelPrefix}Elipse ${seq}`.trim(),
              fill: nextStyle.fill,
              stroke: nextStyle.stroke,
              strokeWidth: scaledStrokeW,
              opacity: effectiveOpacity,
              closed: true,
              dash: nextStyle.dash,
            });
            if (shape) shapes.push(shape);
          }
        }
      } else if (tag === 'line') {
        const p1 = applyMatrix(mat, Number(node.attrs.x1 || 0), Number(node.attrs.y1 || 0));
        const p2 = applyMatrix(mat, Number(node.attrs.x2 || 0), Number(node.attrs.y2 || 0));
        seq += 1;
        shapes.push({
          id: generateId('vec'),
          name: `${labelPrefix}Linha ${seq}`.trim(),
          kind: 'line',
          x: Number(p1.x.toFixed(1)),
          y: Number(p1.y.toFixed(1)),
          width: Number((p2.x - p1.x).toFixed(1)),
          height: Number((p2.y - p1.y).toFixed(1)),
          fill: 'none',
          stroke: nextStyle.stroke === 'none' ? '#FFFFFF' : nextStyle.stroke,
          strokeWidth: Math.max(1, scaledStrokeW || 2),
          opacity: effectiveOpacity,
          rotation: 0,
          visible: true,
          locked: false,
          dash: nextStyle.dash,
        });
      } else if (tag === 'polygon' || tag === 'polyline') {
        const rawNums = (node.attrs.points || '').trim().split(/[\s,]+/).map(Number);
        const pts: Array<{ x: number; y: number }> = [];
        for (let i = 0; i + 1 < rawNums.length; i += 2) {
          if (Number.isFinite(rawNums[i]) && Number.isFinite(rawNums[i + 1])) {
            pts.push(applyMatrix(mat, rawNums[i], rawNums[i + 1]));
          }
        }
        if (pts.length >= 2) {
          seq += 1;
          const shape = makePathShape(pts, {
            name: `${labelPrefix}Polígono ${seq}`.trim(),
            fill: tag === 'polygon' ? nextStyle.fill : 'none',
            stroke: nextStyle.stroke,
            strokeWidth: scaledStrokeW,
            opacity: effectiveOpacity,
            closed: tag === 'polygon',
            dash: nextStyle.dash,
          });
          if (shape) shapes.push(shape);
        }
      } else if (tag === 'text') {
        const content = node.text.trim();
        if (content) {
          seq += 1;
          const p = applyMatrix(mat, Number(node.attrs.x || 0), Number(node.attrs.y || 0));
          const rawFs = Number(getEffectiveAttr(node, styleMap, 'font-size') || 24);
          const fs = Math.max(10, Math.round(rawFs * avgScale));
          shapes.push({
            id: generateId('vec'),
            name: content.slice(0, 18),
            kind: 'text',
            text: content,
            fontSize: fs,
            fontWeight: 700,
            x: Number(p.x.toFixed(1)),
            y: Math.max(0, Number((p.y - fs).toFixed(1))),
            width: Math.max(40, Math.round(content.length * fs * 0.6)),
            height: Math.round(fs * 1.25),
            fill: nextStyle.fill === 'none' ? '#FFFFFF' : nextStyle.fill,
            stroke: 'none',
            strokeWidth: 0,
            opacity: effectiveOpacity,
            rotation: 0,
            visible: true,
            locked: false,
            dash: 'solid',
          });
        }
      }
    }

    for (const ch of node.children) {
      walk(ch, mat, nextStyle, nextPartHint);
    }
  };

  walk(
    root,
    rootFitMatrix,
    { fill: '#000000', stroke: 'none', strokeWidth: 1, opacity: 1, dash: 'solid' },
    ''
  );

  return {
    width: outW,
    height: outH,
    bgColor: 'transparent',
    shapes,
  };
}
