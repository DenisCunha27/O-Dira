import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  Eraser,
  Plus,
  RotateCcw,
  Sparkles,
  Type,
  Undo2,
} from 'lucide-react';
import type {
  ConlangAlphabetFont,
  ConlangDictionary,
  ConlangGlyph,
  ConlangGlyphStroke,
} from '../../../../../core/types/vault';
import {
  buildTtfFromConlangAlphabet,
  registerConlangFontFace,
} from '../../../../../shared/utils/ttfFontBuilder';
import { AccessibleTooltip } from '../../../../../shared/ui';
import { WbBottomSheet } from '../WorldBuildingPrimitives';

interface ConlangAlphabetStudioDrawerProps {
  open: boolean;
  onClose: () => void;
  dictionary: ConlangDictionary;
  onUpdateDictionary: (updater: (current: ConlangDictionary) => ConlangDictionary) => void;
  onNotify?: (msg: string) => void;
}

const DEFAULT_CHARSET = 'abcdefghijklmnopqrstuvwxyz'.split('');

function buildDefaultFont(dict: ConlangDictionary): ConlangAlphabetFont {
  const safeId = dict.id.replace(/[^a-zA-Z0-9_]/g, '');
  return {
    fontFamily: `Conlang_${safeId || 'Custom'}`,
    displayName: `${dict.name} Script`,
    strokeWidth: 68,
    glyphs: {},
    updatedAt: new Date().toISOString(),
  };
}

function strokesToSvgPath(strokes: ConlangGlyphStroke[]): string {
  return strokes
    .map((s) => {
      if (!s.points.length) return '';
      if (s.points.length === 1) {
        const p = s.points[0];
        return `M ${p.x} ${p.y} L ${p.x + 1} ${p.y + 1}`;
      }
      return s.points
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${Math.round(p.x)} ${Math.round(p.y)}`)
        .join(' ');
    })
    .filter(Boolean)
    .join(' ');
}

export function ConlangAlphabetStudioDrawer({
  open,
  onClose,
  dictionary,
  onUpdateDictionary,
  onNotify,
}: ConlangAlphabetStudioDrawerProps) {
  const alphabet: ConlangAlphabetFont = useMemo(
    () => dictionary.alphabetFont || buildDefaultFont(dictionary),
    [dictionary]
  );

  const [selectedChar, setSelectedChar] = useState<string>('a');
  const [customCharInput, setCustomCharInput] = useState('');
  const [previewText, setPreviewText] = useState(() => {
    const sample = dictionary.entries
      .slice(0, 4)
      .map((e) => e.word)
      .join(' ');
    return sample || 'aeloria thalindor';
  });
  const [activeStroke, setActiveStroke] = useState<Array<{ x: number; y: number }> | null>(null);
  const [fontReady, setFontReady] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const drawingRef = useRef(false);

  const allChars = useMemo(() => {
    const set = new Set<string>(DEFAULT_CHARSET);
    Object.keys(alphabet.glyphs || {}).forEach((ch) => {
      if (ch && ch !== ' ') set.add(ch);
    });
    return Array.from(set);
  }, [alphabet.glyphs]);

  const currentGlyph: ConlangGlyph = alphabet.glyphs[selectedChar] || {
    char: selectedChar,
    advanceWidth: 720,
    strokes: [],
  };

  const drawnCount = useMemo(
    () => Object.values(alphabet.glyphs || {}).filter((g) => g.strokes.length > 0).length,
    [alphabet.glyphs]
  );

  // Register live FontFace whenever alphabet updates while drawer is open
  useEffect(() => {
    if (!open || drawnCount === 0) return;
    let cancelled = false;
    void registerConlangFontFace(alphabet).then((ok) => {
      if (!cancelled) setFontReady(ok);
    });
    return () => {
      cancelled = true;
    };
  }, [open, alphabet, drawnCount]);

  const commitAlphabet = (next: ConlangAlphabetFont) => {
    onUpdateDictionary((cur) => ({
      ...cur,
      alphabetFont: {
        ...next,
        updatedAt: new Date().toISOString(),
      },
      updatedAt: new Date().toISOString(),
    }));
  };

  const updateGlyph = (char: string, updater: (g: ConlangGlyph) => ConlangGlyph) => {
    const existing = alphabet.glyphs[char] || {
      char,
      advanceWidth: 720,
      strokes: [],
    };
    const nextGlyph = updater(existing);
    commitAlphabet({
      ...alphabet,
      glyphs: {
        ...alphabet.glyphs,
        [char]: nextGlyph,
      },
    });
  };

  const getSvgCoords = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = Math.max(20, Math.min(980, ((clientX - rect.left) / rect.width) * 1000));
    const y = Math.max(20, Math.min(980, ((clientY - rect.top) / rect.height) * 1000));
    return { x: Math.round(x), y: Math.round(y) };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getSvgCoords(e.clientX, e.clientY);
    if (!pt) return;
    drawingRef.current = true;
    setActiveStroke([pt]);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drawingRef.current) return;
    const pt = getSvgCoords(e.clientX, e.clientY);
    if (!pt) return;
    setActiveStroke((prev) => {
      if (!prev || prev.length === 0) return [pt];
      const last = prev[prev.length - 1];
      if (Math.hypot(pt.x - last.x, pt.y - last.y) < 14) return prev;
      return [...prev, pt];
    });
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (activeStroke && activeStroke.length > 0) {
      updateGlyph(selectedChar, (g) => ({
        ...g,
        strokes: [
          ...g.strokes,
          { points: activeStroke, width: alphabet.strokeWidth || 68 },
        ],
      }));
    }
    setActiveStroke(null);
  };

  const handleUndoStroke = () => {
    updateGlyph(selectedChar, (g) => ({
      ...g,
      strokes: g.strokes.slice(0, -1),
    }));
  };

  const handleClearGlyph = () => {
    updateGlyph(selectedChar, (g) => ({
      ...g,
      strokes: [],
    }));
  };

  const handleAddCustomChar = () => {
    const ch = customCharInput.trim().slice(0, 1);
    if (!ch) return;
    setSelectedChar(ch);
    setCustomCharInput('');
    if (!alphabet.glyphs[ch]) {
      updateGlyph(ch, (g) => g);
    }
  };

  const handleDownloadTtf = async () => {
    if (drawnCount === 0) {
      onNotify?.('Desenhe pelo menos um glifo antes de exportar a fonte .TTF.');
      return;
    }
    const bytes = buildTtfFromConlangAlphabet(alphabet);
    const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
      type: 'font/ttf',
    });
    const safeName = (alphabet.displayName || dictionary.name || 'conlang')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.ttf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    await registerConlangFontFace(alphabet);
    setFontReady(true);
    onNotify?.(`Fonte "${safeName}.ttf" gerada e registrada no editor!`);
  };

  return (
    <WbBottomSheet
      open={open}
      onClose={onClose}
      title={`Alfabeto & Fonte (.TTF) — ${dictionary.name}`}
      subtitle="Desenhe os glifos do idioma e gere um arquivo .TTF real utilizável no dicionário e no manuscrito."
    >
      <div className="space-y-4">
        {/* Font Header & Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--wb-border-hairline)]">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs">
              <Type className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <input
                type="text"
                value={alphabet.displayName}
                onChange={(e) =>
                  commitAlphabet({ ...alphabet, displayName: e.target.value })
                }
                aria-label="Nome da fonte"
                className="wb-input-tonal px-2.5 py-1 rounded-lg text-xs font-semibold text-[var(--text-primary)] w-44"
              />
            </label>
            <span className="text-[11px] text-[var(--text-secondary)]">
              {drawnCount} glifo(s) desenhado(s)
            </span>
            {fontReady && drawnCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold">
                <Check className="w-3 h-3" />
                Ativa no Editor
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleDownloadTtf()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Baixar .TTF</span>
          </button>
        </div>

        {/* Main Studio Grid */}
        <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-4">
          {/* Character Picker */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                maxLength={1}
                value={customCharInput}
                onChange={(e) => setCustomCharInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddCustomChar();
                }}
                placeholder="+ Caractere (ex: á, ñ)"
                aria-label="Adicionar caractere customizado"
                className="wb-input-tonal flex-1 px-2.5 py-1 rounded-lg text-xs text-[var(--text-primary)]"
              />
              <AccessibleTooltip content="Adicionar caractere">
                <button
                  type="button"
                  onClick={handleAddCustomChar}
                  aria-label="Adicionar caractere"
                  className="w-7 h-7 inline-flex items-center justify-center rounded-lg bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
            </div>

            <div className="grid grid-cols-5 gap-1.5 max-h-64 overflow-y-auto pr-1">
              {allChars.map((ch) => {
                const glyph = alphabet.glyphs[ch];
                const hasDrawing = Boolean(glyph && glyph.strokes.length > 0);
                const isSelected = selectedChar === ch;
                return (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setSelectedChar(ch)}
                    className={`relative flex flex-col items-center justify-center h-11 rounded-lg border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[var(--accent-primary)] bg-[var(--wb-accent-soft)] text-[var(--accent-primary)]'
                        : hasDrawing
                        ? 'border-emerald-500/40 bg-[var(--bg-app)] text-[var(--text-primary)]'
                        : 'border-[var(--wb-border-hairline)] bg-[var(--bg-app)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="text-[10px] font-mono leading-none opacity-75">
                      {ch}
                    </span>
                    {hasDrawing && glyph ? (
                      <svg viewBox="0 0 1000 1000" className="w-5 h-5 mt-0.5">
                        <path
                          d={strokesToSvgPath(glyph.strokes)}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={70}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    ) : (
                      <span className="text-[11px] opacity-30 mt-0.5">—</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Drawing Canvas + Live Preview */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] text-xs font-mono font-bold">
                  Glifo: "{selectedChar}"
                </span>
                <label className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                  <span>Traço</span>
                  <input
                    type="range"
                    min={28}
                    max={120}
                    value={alphabet.strokeWidth || 68}
                    onChange={(e) =>
                      commitAlphabet({
                        ...alphabet,
                        strokeWidth: Number(e.target.value),
                      })
                    }
                    className="w-20 accent-[var(--accent-primary)]"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                  <span>Largura</span>
                  <input
                    type="range"
                    min={350}
                    max={1000}
                    step={20}
                    value={currentGlyph.advanceWidth ?? 720}
                    onChange={(e) =>
                      updateGlyph(selectedChar, (g) => ({
                        ...g,
                        advanceWidth: Number(e.target.value),
                      }))
                    }
                    className="w-20 accent-[var(--accent-primary)]"
                  />
                </label>
              </div>

              <div className="flex items-center gap-1">
                <AccessibleTooltip content="Desfazer último traço">
                  <button
                    type="button"
                    disabled={currentGlyph.strokes.length === 0}
                    onClick={handleUndoStroke}
                    aria-label="Desfazer último traço"
                    className="w-7 h-7 inline-flex items-center justify-center rounded-lg border border-[var(--wb-border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Limpar glifo">
                  <button
                    type="button"
                    disabled={currentGlyph.strokes.length === 0}
                    onClick={handleClearGlyph}
                    aria-label="Limpar glifo"
                    className="w-7 h-7 inline-flex items-center justify-center rounded-lg border border-[var(--wb-border-hairline)] text-[var(--text-secondary)] hover:text-rose-400 disabled:opacity-40 cursor-pointer"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
              </div>
            </div>

            {/* Vector Drawing Pad */}
            <div className="flex justify-center">
              <svg
                ref={svgRef}
                viewBox="0 0 1000 1000"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="w-60 h-60 sm:w-64 sm:h-64 rounded-2xl border border-[var(--wb-border-hairline)] bg-[var(--bg-app)] touch-none select-none cursor-crosshair shadow-inner"
              >
                {/* Typographic guides */}
                <line x1={0} y1={120} x2={1000} y2={120} stroke="currentColor" strokeOpacity={0.12} strokeDasharray="16 16" strokeWidth={4} />
                <line x1={0} y1={360} x2={1000} y2={360} stroke="currentColor" strokeOpacity={0.12} strokeDasharray="12 12" strokeWidth={3} />
                <line x1={0} y1={800} x2={1000} y2={800} stroke="var(--accent-primary)" strokeOpacity={0.35} strokeWidth={5} />
                <line
                  x1={currentGlyph.advanceWidth ?? 720}
                  y1={0}
                  x2={currentGlyph.advanceWidth ?? 720}
                  y2={1000}
                  stroke="var(--accent-primary)"
                  strokeOpacity={0.25}
                  strokeDasharray="12 12"
                  strokeWidth={4}
                />

                {/* Committed strokes */}
                {currentGlyph.strokes.map((s, idx) => (
                  <path
                    key={idx}
                    d={strokesToSvgPath([s])}
                    fill="none"
                    stroke="var(--text-primary)"
                    strokeWidth={s.width ?? alphabet.strokeWidth ?? 68}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}

                {/* Active stroke */}
                {activeStroke && activeStroke.length > 0 && (
                  <path
                    d={strokesToSvgPath([{ points: activeStroke }])}
                    fill="none"
                    stroke="var(--accent-primary)"
                    strokeWidth={alphabet.strokeWidth || 68}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
              </svg>
            </div>

            {/* Live Font Preview */}
            <div className="rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-app)] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-[var(--accent-primary)]" />
                  Pré-visualização da Fonte
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const words = dictionary.entries.slice(0, 5).map((e) => e.word).join(' ');
                    setPreviewText(words || 'aeloria thalindor');
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Usar léxico</span>
                </button>
              </div>
              <input
                type="text"
                value={previewText}
                onChange={(e) => setPreviewText(e.target.value)}
                placeholder="Digite para testar sua escrita..."
                className="wb-input-tonal w-full px-2.5 py-1 rounded-lg text-xs text-[var(--text-primary)]"
              />
              <div
                className="min-h-[44px] px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--wb-border-hairline)] text-2xl leading-relaxed tracking-wide text-[var(--text-primary)] break-words"
                style={{
                  fontFamily: fontReady
                    ? `"${alphabet.fontFamily}", sans-serif`
                    : 'inherit',
                }}
              >
                {previewText || '—'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </WbBottomSheet>
  );
}
