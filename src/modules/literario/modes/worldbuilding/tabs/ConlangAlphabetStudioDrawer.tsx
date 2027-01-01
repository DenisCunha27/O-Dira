import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eraser,
  Eye,
  EyeOff,
  Globe,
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
  hasDrawnGlyphs,
  registerConlangFontFace,
  syncUniverseConlangFonts,
} from '../../../../../shared/utils/ttfFontBuilder';
import { AccessibleTooltip } from '../../../../../shared/ui';
import { WbModal } from '../WorldBuildingPrimitives';

interface ConlangAlphabetStudioDrawerProps {
  open: boolean;
  onClose: () => void;
  dictionary: ConlangDictionary;
  onUpdateDictionary: (updater: (current: ConlangDictionary) => ConlangDictionary) => void;
  onNotify?: (msg: string) => void;
}

type CharGroupId = 'lower' | 'upper' | 'punct' | 'digits' | 'custom';

const LOWER_CHARS = 'abcdefghijklmnopqrstuvwxyz'.split('');
const UPPER_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const PUNCT_CHARS = `.,!?;:'"-()[]`.split('');
const DIGIT_CHARS = '0123456789'.split('');
const STANDARD_CHAR_SET = new Set<string>([
  ...LOWER_CHARS,
  ...UPPER_CHARS,
  ...PUNCT_CHARS,
  ...DIGIT_CHARS,
]);

const CHAR_GROUPS: Array<{ id: CharGroupId; label: string; shortLabel: string }> = [
  { id: 'lower', label: 'Minúsculas (a-z)', shortLabel: 'a-z' },
  { id: 'upper', label: 'Maiúsculas (A-Z)', shortLabel: 'A-Z' },
  { id: 'punct', label: 'Pontuação', shortLabel: '.,!?' },
  { id: 'digits', label: 'Números (0-9)', shortLabel: '0-9' },
  { id: 'custom', label: 'Extras', shortLabel: 'Extras' },
];

function buildDefaultFont(dict: ConlangDictionary): ConlangAlphabetFont {
  const safeId = dict.id.replace(/[^a-zA-Z0-9_]/g, '');
  return {
    fontFamily: `Conlang_${safeId || 'Custom'}`,
    displayName: `${dict.name} Script`,
    strokeWidth: 68,
    applyGlobally: false,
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

  const [charGroup, setCharGroup] = useState<CharGroupId>('lower');
  const [selectedChar, setSelectedChar] = useState<string>('a');
  const [customCharInput, setCustomCharInput] = useState('');
  const [showGhostGuide, setShowGhostGuide] = useState(true);
  const [previewText, setPreviewText] = useState(() => {
    const sample = dictionary.entries
      .slice(0, 4)
      .map((e) => e.word)
      .join(' ');
    return sample ? `${sample.charAt(0).toUpperCase()}${sample.slice(1)}, 123!` : 'Aeloria, 123! aeloria.';
  });
  const [activeStroke, setActiveStroke] = useState<Array<{ x: number; y: number }> | null>(null);
  const [fontReady, setFontReady] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const drawingRef = useRef(false);

  const customChars = useMemo(() => {
    return Object.keys(alphabet.glyphs || {}).filter(
      (ch) => ch && ch !== ' ' && !STANDARD_CHAR_SET.has(ch)
    );
  }, [alphabet.glyphs]);

  const groupChars = useMemo(() => {
    switch (charGroup) {
      case 'upper':
        return UPPER_CHARS;
      case 'punct':
        return PUNCT_CHARS;
      case 'digits':
        return DIGIT_CHARS;
      case 'custom':
        return customChars;
      case 'lower':
      default:
        return LOWER_CHARS;
    }
  }, [charGroup, customChars]);

  const groupDrawnCounts = useMemo(() => {
    const countDrawn = (chars: string[]) =>
      chars.filter((ch) => (alphabet.glyphs[ch]?.strokes?.length || 0) > 0).length;
    return {
      lower: `${countDrawn(LOWER_CHARS)}/${LOWER_CHARS.length}`,
      upper: `${countDrawn(UPPER_CHARS)}/${UPPER_CHARS.length}`,
      punct: `${countDrawn(PUNCT_CHARS)}/${PUNCT_CHARS.length}`,
      digits: `${countDrawn(DIGIT_CHARS)}/${DIGIT_CHARS.length}`,
      custom: `${countDrawn(customChars)}`,
    };
  }, [alphabet.glyphs, customChars]);

  const currentGlyph: ConlangGlyph = alphabet.glyphs[selectedChar] || {
    char: selectedChar,
    advanceWidth: 720,
    strokes: [],
  };

  const drawnCount = useMemo(
    () => Object.values(alphabet.glyphs || {}).filter((g) => g.strokes.length > 0).length,
    [alphabet.glyphs]
  );

  // Register live FontFace & global style whenever alphabet updates while drawer is open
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
    const updatedFont: ConlangAlphabetFont = {
      ...next,
      updatedAt: new Date().toISOString(),
    };
    const nextDict: ConlangDictionary = {
      ...dictionary,
      alphabetFont: updatedFont,
      updatedAt: updatedFont.updatedAt,
    };
    onUpdateDictionary((cur) => ({
      ...cur,
      alphabetFont: updatedFont,
      updatedAt: updatedFont.updatedAt,
    }));
    if (hasDrawnGlyphs(updatedFont)) {
      syncUniverseConlangFonts([nextDict]);
    }
  };

  const handleSelectGroup = (group: CharGroupId) => {
    setCharGroup(group);
    const list =
      group === 'upper'
        ? UPPER_CHARS
        : group === 'punct'
        ? PUNCT_CHARS
        : group === 'digits'
        ? DIGIT_CHARS
        : group === 'custom'
        ? customChars
        : LOWER_CHARS;
    if (list.length > 0 && !list.includes(selectedChar)) {
      setSelectedChar(list[0]);
    }
  };

  const counterpartChar = useMemo(() => {
    if (selectedChar.length !== 1) return null;
    const lower = selectedChar.toLowerCase();
    const upper = selectedChar.toUpperCase();
    if (lower === upper) return null;
    const other = selectedChar === lower ? upper : lower;
    return (alphabet.glyphs[other]?.strokes?.length || 0) > 0 ? other : null;
  }, [selectedChar, alphabet.glyphs]);

  const handleCopyCounterpart = () => {
    if (!counterpartChar) return;
    const source = alphabet.glyphs[counterpartChar];
    if (!source) return;
    updateGlyph(selectedChar, (g) => ({
      ...g,
      advanceWidth: source.advanceWidth ?? 720,
      strokes: source.strokes.map((s) => ({
        ...s,
        points: s.points.map((p) => ({ ...p })),
      })),
    }));
    onNotify?.(`Traços copiados de "${counterpartChar}" para "${selectedChar}".`);
  };

  const handleSaveAndApply = async () => {
    const updatedFont: ConlangAlphabetFont = {
      ...alphabet,
      updatedAt: new Date().toISOString(),
    };
    commitAlphabet(updatedFont);
    if (drawnCount > 0) {
      const ok = await registerConlangFontFace(updatedFont);
      setFontReady(ok);
      syncUniverseConlangFonts([{ ...dictionary, alphabetFont: updatedFont }]);
      onNotify?.(
        updatedFont.applyGlobally
          ? `Fonte "${updatedFont.displayName}" salva e aplicada no O-Dirã!`
          : `Fonte "${updatedFont.displayName}" salva no estúdio.`
      );
    } else {
      onNotify?.('Configurações da tipografia salvas.');
    }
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
    if (UPPER_CHARS.includes(ch)) setCharGroup('upper');
    else if (LOWER_CHARS.includes(ch)) setCharGroup('lower');
    else if (PUNCT_CHARS.includes(ch)) setCharGroup('punct');
    else if (DIGIT_CHARS.includes(ch)) setCharGroup('digits');
    else setCharGroup('custom');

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

  const charCategoryLabel = useMemo(() => {
    if (UPPER_CHARS.includes(selectedChar)) return 'Maiúscula';
    if (LOWER_CHARS.includes(selectedChar)) return 'Minúscula';
    if (PUNCT_CHARS.includes(selectedChar)) return 'Pontuação';
    if (DIGIT_CHARS.includes(selectedChar)) return 'Número';
    return 'Extra';
  }, [selectedChar]);

  return (
    <WbModal
      open={open}
      onClose={onClose}
      title={`Estúdio de Tipografia (.TTF) — ${dictionary.name}`}
      subtitle="Desenhe maiúsculas, minúsculas e pontuação. Aplique no O-Dirã ao salvar ou exporte em .TTF."
      icon={<Type className="w-4 h-4" />}
      maxWidthClass="max-w-5xl"
    >
      <div className="space-y-4">
        {/* Font Header & Global Apply Controls */}
        <div className="flex flex-col gap-2.5 pb-3 border-b border-[var(--wb-border-hairline)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs">
                <Type className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                <input
                  type="text"
                  value={alphabet.displayName}
                  onChange={(e) =>
                    commitAlphabet({ ...alphabet, displayName: e.target.value })
                  }
                  aria-label="Nome da fonte"
                  className="wb-input-tonal px-2.5 py-1 rounded-lg text-xs font-semibold text-[var(--text-primary)] w-40 sm:w-48"
                />
              </label>
              <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                {drawnCount} glifo(s)
              </span>
              {fontReady && drawnCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[10px] font-semibold">
                  <Check className="w-3 h-3" />
                  Registrada
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleSaveAndApply()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--wb-accent-ring)] bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] text-xs font-semibold hover:brightness-110 transition cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Salvar & Aplicar</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadTtf()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar .TTF</span>
              </button>
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-[var(--bg-app)] border border-[var(--wb-border-hairline)] cursor-pointer">
            <div className="flex items-center gap-2 min-w-0">
              <Globe className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Aplicar no O-Dirã ao salvar
                </div>
                <div className="text-[10px] text-[var(--text-secondary)] truncate">
                  Ativa esta tipografia no dicionário e no editor do universo sem precisar baixar.
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(alphabet.applyGlobally)}
              onChange={(e) =>
                commitAlphabet({ ...alphabet, applyGlobally: e.target.checked })
              }
              aria-label="Aplicar no O-Dirã ao salvar"
              className="w-4 h-4 accent-[var(--accent-primary)] rounded cursor-pointer shrink-0"
            />
          </label>
        </div>

        {/* Main Studio Grid */}
        <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-4">
          {/* Character Picker with Case & Punctuation Tabs */}
          <div className="space-y-2.5">
            <div
              role="tablist"
              aria-label="Categorias de caracteres"
              className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-[var(--bg-app)] border border-[var(--wb-border-hairline)]"
            >
              {CHAR_GROUPS.map((grp) => {
                const isActive = charGroup === grp.id;
                return (
                  <AccessibleTooltip key={grp.id} content={grp.label}>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={grp.label}
                      onClick={() => handleSelectGroup(grp.id)}
                      className={`flex flex-col items-center justify-center py-1 px-1 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[var(--wb-accent-soft)] text-[var(--accent-primary)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="font-mono leading-tight">{grp.shortLabel}</span>
                      <span className="text-[9px] opacity-70 tabular-nums">
                        {groupDrawnCounts[grp.id]}
                      </span>
                    </button>
                  </AccessibleTooltip>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <input
                type="text"
                maxLength={1}
                value={customCharInput}
                onChange={(e) => setCustomCharInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddCustomChar();
                }}
                placeholder="+ Caractere (ex: Á, ñ, —)"
                aria-label="Adicionar caractere customizado"
                className="wb-input-tonal flex-1 px-2.5 py-1.5 rounded-lg text-xs text-[var(--text-primary)]"
              />
              <AccessibleTooltip content="Adicionar caractere">
                <button
                  type="button"
                  onClick={handleAddCustomChar}
                  aria-label="Adicionar caractere"
                  className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
            </div>

            {groupChars.length > 0 ? (
              <div className="grid grid-cols-6 sm:grid-cols-7 md:grid-cols-5 gap-1.5 max-h-60 md:max-h-72 overflow-y-auto pr-1">
                {groupChars.map((ch) => {
                  const glyph = alphabet.glyphs[ch];
                  const hasDrawing = Boolean(glyph && glyph.strokes.length > 0);
                  const isSelected = selectedChar === ch;
                  return (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setSelectedChar(ch)}
                      aria-label={`Selecionar glifo ${ch}`}
                      className={`relative flex flex-col items-center justify-center h-12 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[var(--accent-primary)] bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] shadow-xs'
                          : hasDrawing
                          ? 'border-emerald-500/40 bg-[var(--bg-app)] text-[var(--text-primary)]'
                          : 'border-[var(--wb-border-hairline)] bg-[var(--bg-app)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="text-[11px] font-mono font-bold leading-none">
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
                        <span className="text-[10px] opacity-30 mt-0.5">—</span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--wb-border-hairline)] p-4 text-center text-[11px] text-[var(--text-secondary)]">
                Nenhum caractere extra ainda. Use o campo acima para adicionar acentos ou símbolos especiais.
              </div>
            )}
          </div>

          {/* Drawing Canvas + Live Preview */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] text-xs font-mono font-bold">
                  <span>"{selectedChar}"</span>
                  <span className="font-sans text-[10px] font-medium opacity-80">
                    ({charCategoryLabel})
                  </span>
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
                    aria-label="Espessura do traço"
                    className="w-16 sm:w-20 accent-[var(--accent-primary)]"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                  <span>Avanço</span>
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
                    aria-label="Largura de avanço do glifo"
                    className="w-16 sm:w-20 accent-[var(--accent-primary)]"
                  />
                </label>
              </div>

              <div className="flex items-center gap-1">
                {counterpartChar && (
                  <AccessibleTooltip content={`Copiar traços de "${counterpartChar}"`}>
                    <button
                      type="button"
                      onClick={handleCopyCounterpart}
                      aria-label={`Copiar traços de ${counterpartChar}`}
                      className="h-7 px-2 inline-flex items-center gap-1 rounded-lg border border-[var(--wb-border-hairline)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span className="font-mono">{counterpartChar}</span>
                    </button>
                  </AccessibleTooltip>
                )}
                <AccessibleTooltip content={showGhostGuide ? 'Ocultar guia de fundo' : 'Mostrar guia de fundo'}>
                  <button
                    type="button"
                    onClick={() => setShowGhostGuide((v) => !v)}
                    aria-label={showGhostGuide ? 'Ocultar guia de fundo' : 'Mostrar guia de fundo'}
                    className={`w-7 h-7 inline-flex items-center justify-center rounded-lg border border-[var(--wb-border-hairline)] cursor-pointer ${
                      showGhostGuide
                        ? 'text-[var(--accent-primary)] bg-[var(--wb-accent-soft)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {showGhostGuide ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                </AccessibleTooltip>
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
                {/* Ghost Character Watermark */}
                {showGhostGuide && (
                  <text
                    x="360"
                    y="780"
                    textAnchor="middle"
                    fontSize="640"
                    fontFamily="serif"
                    fill="currentColor"
                    fillOpacity={0.07}
                    style={{ pointerEvents: 'none', userSelect: 'none' }}
                  >
                    {selectedChar}
                  </text>
                )}

                {/* Typographic guides: Cap height (160), x-height (380), Baseline (800), Descender (920) */}
                <line x1={0} y1={160} x2={1000} y2={160} stroke="currentColor" strokeOpacity={0.14} strokeDasharray="16 16" strokeWidth={4} />
                <line x1={0} y1={380} x2={1000} y2={380} stroke="currentColor" strokeOpacity={0.12} strokeDasharray="12 12" strokeWidth={3} />
                <line x1={0} y1={800} x2={1000} y2={800} stroke="var(--accent-primary)" strokeOpacity={0.4} strokeWidth={5} />
                <line x1={0} y1={920} x2={1000} y2={920} stroke="currentColor" strokeOpacity={0.1} strokeDasharray="10 14" strokeWidth={3} />
                <line
                  x1={currentGlyph.advanceWidth ?? 720}
                  y1={0}
                  x2={currentGlyph.advanceWidth ?? 720}
                  y2={1000}
                  stroke="var(--accent-primary)"
                  strokeOpacity={0.28}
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
                  Pré-visualização (Maiúsculas, Minúsculas & Pontuação)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const words = dictionary.entries.slice(0, 4).map((e) => e.word).join(' ');
                    setPreviewText(
                      words
                        ? `${words.charAt(0).toUpperCase()}${words.slice(1)}, 123!`
                        : 'Aeloria, 123! aeloria.'
                    );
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
                placeholder="Digite para testar maiúsculas, minúsculas e pontuação..."
                aria-label="Texto de pré-visualização da fonte"
                className="wb-input-tonal w-full px-2.5 py-1.5 rounded-lg text-xs text-[var(--text-primary)]"
              />
              <div
                className="min-h-[48px] px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--wb-border-hairline)] text-2xl leading-relaxed tracking-wide text-[var(--text-primary)] break-words"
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
    </WbModal>
  );
}
