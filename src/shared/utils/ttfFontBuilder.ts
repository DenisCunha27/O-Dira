import type {
  ConlangAlphabetFont,
  ConlangDictionary,
  ConlangGlyph,
  ConlangGlyphStroke,
} from '../../core/types/vault';

const UNITS_PER_EM = 1000;
const ASCENDER = 800;
const DESCENDER = -200;
const DEFAULT_ADVANCE = 720;

class ByteWriter {
  private buf: number[] = [];

  get length(): number {
    return this.buf.length;
  }

  uint8(v: number): void {
    this.buf.push(v & 0xff);
  }

  uint16(v: number): void {
    this.buf.push((v >>> 8) & 0xff, v & 0xff);
  }

  int16(v: number): void {
    this.uint16(v < 0 ? v + 0x10000 : v);
  }

  uint32(v: number): void {
    this.buf.push(
      (v >>> 24) & 0xff,
      (v >>> 16) & 0xff,
      (v >>> 8) & 0xff,
      v & 0xff
    );
  }

  int32(v: number): void {
    this.uint32(v);
  }

  fixed16_16(v: number): void {
    this.int32(Math.round(v * 65536));
  }

  ascii(str: string): void {
    for (let i = 0; i < str.length; i++) {
      this.uint8(str.charCodeAt(i) & 0xff);
    }
  }

  utf16be(str: string): void {
    for (let i = 0; i < str.length; i++) {
      this.uint16(str.charCodeAt(i));
    }
  }

  bytes(arr: Uint8Array): void {
    for (let i = 0; i < arr.length; i++) {
      this.buf.push(arr[i]);
    }
  }

  padTo4(): void {
    while (this.buf.length % 4 !== 0) {
      this.buf.push(0);
    }
  }

  toUint8Array(): Uint8Array {
    return new Uint8Array(this.buf);
  }
}

interface GlyphContourPoint {
  x: number;
  y: number;
  onCurve: boolean;
}

interface BuiltGlyph {
  charCode: number;
  advanceWidth: number;
  lsb: number;
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
  contours: GlyphContourPoint[][];
}

function toTtfY(canvasY: number): number {
  return Math.round(ASCENDER - canvasY);
}

/**
 * Converts a polyline stroke in 0..1000 canvas coordinates into a closed clockwise
 * polygon contour in TrueType coordinates.
 */
function strokeToContour(
  stroke: ConlangGlyphStroke,
  defaultWidth: number
): GlyphContourPoint[] {
  const pts = stroke.points;
  if (!pts || pts.length === 0) return [];

  const halfW = Math.max(12, Math.round((stroke.width ?? defaultWidth) / 2));

  // Single-dot stroke -> octagonal dot
  if (pts.length === 1) {
    const cx = Math.round(pts[0].x);
    const cy = toTtfY(pts[0].y);
    const r = halfW;
    const d = Math.round(r * 0.7071);
    return [
      { x: cx, y: cy + r, onCurve: true },
      { x: cx + d, y: cy + d, onCurve: true },
      { x: cx + r, y: cy, onCurve: true },
      { x: cx + d, y: cy - d, onCurve: true },
      { x: cx, y: cy - r, onCurve: true },
      { x: cx - d, y: cy - d, onCurve: true },
      { x: cx - r, y: cy, onCurve: true },
      { x: cx - d, y: cy + d, onCurve: true },
    ];
  }

  // Filter consecutive duplicate points
  const clean: Array<{ x: number; y: number }> = [];
  for (const p of pts) {
    const ttfP = { x: Math.round(p.x), y: toTtfY(p.y) };
    const prev = clean[clean.length - 1];
    if (!prev || Math.hypot(ttfP.x - prev.x, ttfP.y - prev.y) >= 4) {
      clean.push(ttfP);
    }
  }
  if (clean.length < 2) {
    return strokeToContour({ points: [pts[0]], width: stroke.width }, defaultWidth);
  }

  const leftSide: Array<{ x: number; y: number }> = [];
  const rightSide: Array<{ x: number; y: number }> = [];

  for (let i = 0; i < clean.length; i++) {
    const prev = clean[Math.max(0, i - 1)];
    const next = clean[Math.min(clean.length - 1, i + 1)];
    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    // Normal perpendicular to tangent: (-dy, dx)
    const nx = -dy;
    const ny = dx;
    leftSide.push({
      x: Math.round(clean[i].x + nx * halfW),
      y: Math.round(clean[i].y + ny * halfW),
    });
    rightSide.push({
      x: Math.round(clean[i].x - nx * halfW),
      y: Math.round(clean[i].y - ny * halfW),
    });
  }

  // Clockwise winding in Y-up TrueType coords: leftSide forward, then rightSide reversed
  const contour: GlyphContourPoint[] = [];
  for (const p of leftSide) {
    contour.push({ x: p.x, y: p.y, onCurve: true });
  }
  for (let i = rightSide.length - 1; i >= 0; i--) {
    contour.push({ x: rightSide[i].x, y: rightSide[i].y, onCurve: true });
  }
  return contour;
}

function buildGlyphRecord(
  charCode: number,
  glyph: ConlangGlyph | undefined,
  defaultStrokeWidth: number
): BuiltGlyph {
  const advanceWidth = Math.max(250, Math.min(1200, Math.round(glyph?.advanceWidth ?? DEFAULT_ADVANCE)));
  const contours: GlyphContourPoint[][] = [];

  if (glyph?.strokes) {
    for (const stroke of glyph.strokes) {
      const c = strokeToContour(stroke, defaultStrokeWidth);
      if (c.length >= 3) {
        contours.push(c);
      }
    }
  }

  if (contours.length === 0) {
    return {
      charCode,
      advanceWidth,
      lsb: 0,
      xMin: 0,
      yMin: 0,
      xMax: 0,
      yMax: 0,
      contours: [],
    };
  }

  let xMin = Infinity;
  let yMin = Infinity;
  let xMax = -Infinity;
  let yMax = -Infinity;
  for (const c of contours) {
    for (const p of c) {
      if (p.x < xMin) xMin = p.x;
      if (p.y < yMin) yMin = p.y;
      if (p.x > xMax) xMax = p.x;
      if (p.y > yMax) yMax = p.y;
    }
  }

  return {
    charCode,
    advanceWidth,
    lsb: xMin,
    xMin,
    yMin,
    xMax,
    yMax,
    contours,
  };
}

function encodeSimpleGlyph(g: BuiltGlyph): Uint8Array {
  if (g.contours.length === 0) {
    return new Uint8Array(0);
  }
  const w = new ByteWriter();
  w.int16(g.contours.length); // numberOfContours
  w.int16(g.xMin);
  w.int16(g.yMin);
  w.int16(g.xMax);
  w.int16(g.yMax);

  let totalPts = 0;
  for (const c of g.contours) {
    totalPts += c.length;
    w.uint16(totalPts - 1); // endPtsOfContours
  }

  w.uint16(0); // instructionLength

  // flags: bit 0 = onCurve (1). We write 2-byte signed deltas for simplicity & reliability.
  for (let i = 0; i < totalPts; i++) {
    w.uint8(1);
  }

  // xCoordinates
  let prevX = 0;
  for (const c of g.contours) {
    for (const p of c) {
      w.int16(p.x - prevX);
      prevX = p.x;
    }
  }

  // yCoordinates
  let prevY = 0;
  for (const c of g.contours) {
    for (const p of c) {
      w.int16(p.y - prevY);
      prevY = p.y;
    }
  }

  w.padTo4();
  return w.toUint8Array();
}

function calcTableChecksum(data: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    const b0 = data[i] ?? 0;
    const b1 = data[i + 1] ?? 0;
    const b2 = data[i + 2] ?? 0;
    const b3 = data[i + 3] ?? 0;
    sum = (sum + ((b0 << 24) | (b1 << 16) | (b2 << 8) | b3)) >>> 0;
  }
  return sum >>> 0;
}

function buildCmapFormat4(mappings: Array<{ charCode: number; glyphIndex: number }>): Uint8Array {
  const sorted = [...mappings].sort((a, b) => a.charCode - b.charCode);
  // Group contiguous charCodes with contiguous glyphIndices into segments
  const segments: Array<{ start: number; end: number; delta: number }> = [];
  for (const m of sorted) {
    if (m.charCode > 0xffff) continue;
    const delta = (m.glyphIndex - m.charCode) & 0xffff;
    const last = segments[segments.length - 1];
    if (last && last.end + 1 === m.charCode && last.delta === delta) {
      last.end = m.charCode;
    } else {
      segments.push({ start: m.charCode, end: m.charCode, delta });
    }
  }
  // Required sentinel segment 0xFFFF
  segments.push({ start: 0xffff, end: 0xffff, delta: 1 });

  const segCount = segments.length;
  const segCountX2 = segCount * 2;
  const searchRange = Math.pow(2, Math.floor(Math.log2(segCount))) * 2;
  const entrySelector = Math.floor(Math.log2(segCount));
  const rangeShift = segCountX2 - searchRange;

  const subtable = new ByteWriter();
  subtable.uint16(4); // format
  const subtableLength = 16 + segCount * 8;
  subtable.uint16(subtableLength);
  subtable.uint16(0); // language
  subtable.uint16(segCountX2);
  subtable.uint16(searchRange);
  subtable.uint16(entrySelector);
  subtable.uint16(rangeShift);

  for (const s of segments) subtable.uint16(s.end);
  subtable.uint16(0); // reservedPad
  for (const s of segments) subtable.uint16(s.start);
  for (const s of segments) subtable.uint16(s.delta);
  for (let i = 0; i < segCount; i++) subtable.uint16(0); // idRangeOffset

  const subBytes = subtable.toUint8Array();
  const w = new ByteWriter();
  w.uint16(0); // version
  w.uint16(1); // numTables
  w.uint16(3); // platformID (Windows)
  w.uint16(1); // encodingID (Unicode BMP)
  w.uint32(12); // offset
  w.bytes(subBytes);
  return w.toUint8Array();
}

function buildNameTable(familyName: string): Uint8Array {
  const cleanName = familyName.slice(0, 60) || 'ConlangFont';
  const records = [
    { nameID: 1, text: cleanName }, // Font Family
    { nameID: 2, text: 'Regular' }, // Subfamily
    { nameID: 3, text: `ODira-${cleanName}` },
    { nameID: 4, text: cleanName }, // Full name
    { nameID: 5, text: 'Version 1.0' },
    { nameID: 6, text: cleanName.replace(/[^A-Za-z0-9_-]/g, '') || 'ConlangFont' },
  ];

  const stringData = new ByteWriter();
  const entries: Array<{ nameID: number; len: number; offset: number }> = [];
  for (const r of records) {
    const offset = stringData.length;
    stringData.utf16be(r.text);
    entries.push({ nameID: r.nameID, len: stringData.length - offset, offset });
  }

  const w = new ByteWriter();
  w.uint16(0); // format
  w.uint16(entries.length);
  w.uint16(6 + entries.length * 12); // stringOffset
  for (const e of entries) {
    w.uint16(3); // platformID Windows
    w.uint16(1); // encodingID Unicode BMP
    w.uint16(0x0409); // en-US
    w.uint16(e.nameID);
    w.uint16(e.len);
    w.uint16(e.offset);
  }
  w.bytes(stringData.toUint8Array());
  return w.toUint8Array();
}

/**
 * Generates a valid TrueType (.ttf) SFNT binary from a ConlangAlphabetFont.
 */
export function buildTtfFromConlangAlphabet(alphabet: ConlangAlphabetFont): Uint8Array {
  const strokeWidth = alphabet.strokeWidth || 68;

  // Glyph 0: .notdef (empty box)
  const notdefGlyph = buildGlyphRecord(0, {
    char: '',
    advanceWidth: 500,
    strokes: [
      {
        points: [
          { x: 100, y: 120 },
          { x: 400, y: 120 },
          { x: 400, y: 780 },
          { x: 100, y: 780 },
          { x: 100, y: 120 },
        ],
        width: 34,
      },
    ],
  }, strokeWidth);

  // Glyph 1: space (0x20)
  const spaceGlyph = buildGlyphRecord(0x20, { char: ' ', advanceWidth: 360, strokes: [] }, strokeWidth);

  const builtGlyphs: BuiltGlyph[] = [notdefGlyph, spaceGlyph];
  const mappings: Array<{ charCode: number; glyphIndex: number }> = [
    { charCode: 0x20, glyphIndex: 1 },
  ];

  const sortedChars = Object.keys(alphabet.glyphs || {}).sort(
    (a, b) => a.charCodeAt(0) - b.charCodeAt(0)
  );

  for (const ch of sortedChars) {
    if (!ch) continue;
    const code = ch.charCodeAt(0);
    if (code === 0x20 || code <= 0) continue;
    const glyphDef = alphabet.glyphs[ch];
    const built = buildGlyphRecord(code, glyphDef, strokeWidth);
    const glyphIndex = builtGlyphs.length;
    builtGlyphs.push(built);
    mappings.push({ charCode: code, glyphIndex });
  }

  let globalXMin = 0;
  let globalYMin = DESCENDER;
  let globalXMax = DEFAULT_ADVANCE;
  let globalYMax = ASCENDER;
  let maxPts = 0;
  let maxContours = 0;

  const glyfWriter = new ByteWriter();
  const locaOffsets: number[] = [];

  for (const g of builtGlyphs) {
    locaOffsets.push(glyfWriter.length);
    const encoded = encodeSimpleGlyph(g);
    glyfWriter.bytes(encoded);
    if (g.contours.length > 0) {
      globalXMin = Math.min(globalXMin, g.xMin);
      globalYMin = Math.min(globalYMin, g.yMin);
      globalXMax = Math.max(globalXMax, g.xMax);
      globalYMax = Math.max(globalYMax, g.yMax);
      const ptsCount = g.contours.reduce((acc, c) => acc + c.length, 0);
      maxPts = Math.max(maxPts, ptsCount);
      maxContours = Math.max(maxContours, g.contours.length);
    }
  }
  locaOffsets.push(glyfWriter.length);

  // loca (format 1: uint32)
  const locaWriter = new ByteWriter();
  for (const off of locaOffsets) locaWriter.uint32(off);

  // hmtx
  const hmtxWriter = new ByteWriter();
  let maxAdvance = 0;
  for (const g of builtGlyphs) {
    hmtxWriter.uint16(g.advanceWidth);
    hmtxWriter.int16(g.lsb);
    maxAdvance = Math.max(maxAdvance, g.advanceWidth);
  }

  // head (54 bytes) - checkSumAdjustment patched later
  const headWriter = new ByteWriter();
  headWriter.fixed16_16(1.0); // major.minor
  headWriter.fixed16_16(1.0); // fontRevision
  headWriter.uint32(0); // checkSumAdjustment placeholder
  headWriter.uint32(0x5f0f3cf5); // magicNumber
  headWriter.uint16(0x000b); // flags
  headWriter.uint16(UNITS_PER_EM);
  headWriter.uint32(0); // created hi
  headWriter.uint32(0); // created lo
  headWriter.uint32(0); // modified hi
  headWriter.uint32(0); // modified lo
  headWriter.int16(globalXMin);
  headWriter.int16(globalYMin);
  headWriter.int16(globalXMax);
  headWriter.int16(globalYMax);
  headWriter.uint16(0); // macStyle
  headWriter.uint16(8); // lowestRecPPEM
  headWriter.int16(2); // fontDirectionHint
  headWriter.int16(1); // indexToLocFormat = 1 (long)
  headWriter.int16(0); // glyphDataFormat

  // hhea (36 bytes)
  const hheaWriter = new ByteWriter();
  hheaWriter.fixed16_16(1.0);
  hheaWriter.int16(ASCENDER);
  hheaWriter.int16(DESCENDER);
  hheaWriter.int16(0); // lineGap
  hheaWriter.uint16(maxAdvance);
  hheaWriter.int16(globalXMin);
  hheaWriter.int16(0);
  hheaWriter.int16(globalXMax);
  hheaWriter.int16(1); // caretSlopeRise
  hheaWriter.int16(0); // caretSlopeRun
  hheaWriter.int16(0); // caretOffset
  hheaWriter.int16(0);
  hheaWriter.int16(0);
  hheaWriter.int16(0);
  hheaWriter.int16(0);
  hheaWriter.int16(0); // metricDataFormat
  hheaWriter.uint16(builtGlyphs.length);

  // maxp (32 bytes, version 1.0)
  const maxpWriter = new ByteWriter();
  maxpWriter.fixed16_16(1.0);
  maxpWriter.uint16(builtGlyphs.length);
  maxpWriter.uint16(maxPts);
  maxpWriter.uint16(maxContours);
  maxpWriter.uint16(0);
  maxpWriter.uint16(0);
  maxpWriter.uint16(1);
  maxpWriter.uint16(0);
  maxpWriter.uint16(0);
  maxpWriter.uint16(0);
  maxpWriter.uint16(0);
  maxpWriter.uint16(0);
  maxpWriter.uint16(0);
  maxpWriter.uint16(0);
  maxpWriter.uint16(0);

  const firstCharCode = mappings.reduce(
    (min, m) => (m.charCode < min ? m.charCode : min),
    0x0020
  );
  const lastCharCode = mappings.reduce(
    (max, m) => (m.charCode > max && m.charCode <= 0xffff ? m.charCode : max),
    0x00ff
  );

  // OS/2 (78 bytes, version 1)
  const os2Writer = new ByteWriter();
  os2Writer.uint16(1); // version
  os2Writer.int16(Math.round(DEFAULT_ADVANCE * 0.75)); // xAvgCharWidth
  os2Writer.uint16(400); // usWeightClass
  os2Writer.uint16(5); // usWidthClass
  os2Writer.uint16(0); // fsType (installable)
  os2Writer.int16(650);
  os2Writer.int16(600);
  os2Writer.int16(0);
  os2Writer.int16(140);
  os2Writer.int16(650);
  os2Writer.int16(600);
  os2Writer.int16(0);
  os2Writer.int16(480);
  os2Writer.int16(50);
  os2Writer.int16(250);
  os2Writer.int16(0); // sFamilyClass
  for (let i = 0; i < 10; i++) os2Writer.uint8(0); // panose
  os2Writer.uint32(1); // ulUnicodeRange1 (Basic Latin)
  os2Writer.uint32(0);
  os2Writer.uint32(0);
  os2Writer.uint32(0);
  os2Writer.ascii('ODIR');
  os2Writer.uint16(0x0040); // fsSelection (REGULAR)
  os2Writer.uint16(Math.max(0, Math.min(0xffff, firstCharCode))); // usFirstCharIndex
  os2Writer.uint16(Math.max(0, Math.min(0xffff, lastCharCode))); // usLastCharIndex
  os2Writer.int16(ASCENDER);
  os2Writer.int16(DESCENDER);
  os2Writer.int16(0);
  os2Writer.uint16(ASCENDER);
  os2Writer.uint16(Math.abs(DESCENDER));
  os2Writer.uint32(1);
  os2Writer.uint32(0);

  // post (32 bytes, format 3.0)
  const postWriter = new ByteWriter();
  postWriter.fixed16_16(3.0);
  postWriter.fixed16_16(0);
  postWriter.int16(-100);
  postWriter.int16(50);
  postWriter.uint32(0);
  postWriter.uint32(0);
  postWriter.uint32(0);
  postWriter.uint32(0);
  postWriter.uint32(0);

  const tables: Array<{ tag: string; data: Uint8Array }> = [
    { tag: 'OS/2', data: os2Writer.toUint8Array() },
    { tag: 'cmap', data: buildCmapFormat4(mappings) },
    { tag: 'glyf', data: glyfWriter.toUint8Array() },
    { tag: 'head', data: headWriter.toUint8Array() },
    { tag: 'hhea', data: hheaWriter.toUint8Array() },
    { tag: 'hmtx', data: hmtxWriter.toUint8Array() },
    { tag: 'loca', data: locaWriter.toUint8Array() },
    { tag: 'maxp', data: maxpWriter.toUint8Array() },
    { tag: 'name', data: buildNameTable(alphabet.displayName || alphabet.fontFamily) },
    { tag: 'post', data: postWriter.toUint8Array() },
  ].sort((a, b) => (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0));

  const numTables = tables.length;
  const maxPow2 = Math.pow(2, Math.floor(Math.log2(numTables)));
  const searchRange = maxPow2 * 16;
  const entrySelector = Math.floor(Math.log2(numTables));
  const rangeShift = numTables * 16 - searchRange;

  const headerSize = 12 + numTables * 16;
  let offset = headerSize;
  const directory: Array<{ tag: string; checksum: number; offset: number; length: number; padded: Uint8Array }> = [];

  for (const t of tables) {
    const padLen = (4 - (t.data.length % 4)) % 4;
    const padded = new Uint8Array(t.data.length + padLen);
    padded.set(t.data);
    directory.push({
      tag: t.tag,
      checksum: calcTableChecksum(padded),
      offset,
      length: t.data.length,
      padded,
    });
    offset += padded.length;
  }

  const out = new ByteWriter();
  out.uint32(0x00010000); // sfntVersion (TrueType)
  out.uint16(numTables);
  out.uint16(searchRange);
  out.uint16(entrySelector);
  out.uint16(rangeShift);

  let headOffset = -1;
  for (const d of directory) {
    out.ascii(d.tag);
    out.uint32(d.checksum);
    out.uint32(d.offset);
    out.uint32(d.length);
    if (d.tag === 'head') headOffset = d.offset;
  }

  for (const d of directory) {
    out.bytes(d.padded);
  }

  const finalBytes = out.toUint8Array();
  if (headOffset >= 0) {
    const totalChecksum = calcTableChecksum(finalBytes);
    const adj = (0xb1b0afba - totalChecksum) >>> 0;
    finalBytes[headOffset + 8] = (adj >>> 24) & 0xff;
    finalBytes[headOffset + 9] = (adj >>> 16) & 0xff;
    finalBytes[headOffset + 10] = (adj >>> 8) & 0xff;
    finalBytes[headOffset + 11] = adj & 0xff;
  }

  return finalBytes;
}

const registeredFontCache = new Map<string, string>();
const fontDataUrlCache = new Map<string, { updatedAt: string; dataUrl: string }>();

const CONLANG_GLOBAL_STYLE_ID = 'odira-conlang-global-fonts';

export function hasDrawnGlyphs(alphabet: ConlangAlphabetFont | undefined): boolean {
  if (!alphabet?.glyphs) return false;
  return Object.values(alphabet.glyphs).some((g) => g && g.strokes && g.strokes.length > 0);
}

export function getConlangFontClassName(fontFamily: string): string {
  const safe = fontFamily.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `conlang-font-${safe}`;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function getOrBuildFontDataUrl(alphabet: ConlangAlphabetFont): string {
  const cached = fontDataUrlCache.get(alphabet.fontFamily);
  if (cached && cached.updatedAt === alphabet.updatedAt) {
    return cached.dataUrl;
  }
  const bytes = buildTtfFromConlangAlphabet(alphabet);
  const dataUrl = `data:font/ttf;base64,${uint8ArrayToBase64(bytes)}`;
  fontDataUrlCache.set(alphabet.fontFamily, {
    updatedAt: alphabet.updatedAt,
    dataUrl,
  });
  return dataUrl;
}

/**
 * Registers or updates a Conlang custom font in document.fonts via the Browser FontFace API.
 */
export async function registerConlangFontFace(alphabet: ConlangAlphabetFont): Promise<boolean> {
  if (typeof window === 'undefined' || typeof FontFace === 'undefined' || !document.fonts) {
    return false;
  }
  const cacheKey = alphabet.fontFamily;
  if (registeredFontCache.get(cacheKey) === alphabet.updatedAt) {
    return true;
  }
  try {
    const bytes = buildTtfFromConlangAlphabet(alphabet);
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const face = new FontFace(alphabet.fontFamily, buffer);
    const loaded = await face.load();

    // Remove previous instance of same family if any
    document.fonts.forEach((existing) => {
      if (existing.family === alphabet.fontFamily || existing.family === `"${alphabet.fontFamily}"`) {
        document.fonts.delete(existing);
      }
    });
    document.fonts.add(loaded);
    registeredFontCache.set(cacheKey, alphabet.updatedAt);
    return true;
  } catch {
    return false;
  }
}

export function buildConlangFontStyleCss(dictionaries: ConlangDictionary[]): string {
  const rules: string[] = [];
  let globalActiveFamily: string | null = null;

  for (const dict of dictionaries) {
    const font = dict.alphabetFont;
    if (!font || !hasDrawnGlyphs(font)) continue;
    const safeFamily = font.fontFamily.replace(/['"\\]/g, '');
    const className = getConlangFontClassName(safeFamily);
    const dataUrl = getOrBuildFontDataUrl(font);

    rules.push(
      `@font-face { font-family: '${safeFamily}'; src: url('${dataUrl}') format('truetype'); font-display: swap; }`
    );
    rules.push(
      `.${className} { font-family: '${safeFamily}', var(--font-editorial, serif); }`
    );

    if (font.applyGlobally && !globalActiveFamily) {
      globalActiveFamily = safeFamily;
    }
  }

  if (globalActiveFamily) {
    rules.push(
      `:root { --odira-conlang-font: '${globalActiveFamily}', var(--font-editorial, serif); }`
    );
    rules.push(
      `.conlang-global-text, [data-odira-conlang-active="true"], .ProseMirror, .tiptap { font-family: '${globalActiveFamily}', var(--font-editorial, serif); }`
    );
  }

  return rules.join('\n');
}

export function syncUniverseConlangFonts(dictionaries: ConlangDictionary[]): void {
  for (const dict of dictionaries) {
    if (dict.alphabetFont && hasDrawnGlyphs(dict.alphabetFont)) {
      void registerConlangFontFace(dict.alphabetFont);
    }
  }

  if (typeof document === 'undefined' || !document.head) return;

  const cssText = buildConlangFontStyleCss(dictionaries);
  let styleEl = document.getElementById(CONLANG_GLOBAL_STYLE_ID) as HTMLStyleElement | null;

  if (!cssText) {
    if (styleEl) styleEl.remove();
    return;
  }

  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = CONLANG_GLOBAL_STYLE_ID;
    document.head.appendChild(styleEl);
  }
  if (styleEl.textContent !== cssText) {
    styleEl.textContent = cssText;
  }
}
