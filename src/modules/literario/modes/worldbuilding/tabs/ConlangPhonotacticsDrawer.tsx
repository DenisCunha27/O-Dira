import { useMemo, useState } from 'react';
import { Check, Plus, RefreshCw, SlidersHorizontal, Sparkles, Wand2 } from 'lucide-react';
import type {
  ConlangDictionary,
  ConlangEntry,
  ConlangPhonotacticsConfig,
} from '../../../../../core/types/vault';
import {
  DEFAULT_PHONOTACTICS,
  PHONOTACTIC_PRESETS,
  formatPhonemeList,
  parsePhonemeList,
} from '../../../../../shared/utils/conlangPhonotactics';
import {
  generateRichConlangBatch,
  type RichGeneratedWordCandidate,
} from '../../../../../shared/utils/literaryLogic';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import { AccessibleTooltip } from '../../../../../shared/ui';
import { WbModal } from '../WorldBuildingPrimitives';

interface ConlangPhonotacticsDrawerProps {
  open: boolean;
  onClose: () => void;
  dictionary: ConlangDictionary;
  posOptions?: string[];
  onUpdateDictionary: (updater: (current: ConlangDictionary) => ConlangDictionary) => void;
  onNotify?: (msg: string) => void;
}

const DEFAULT_POS_QUICK_OPTIONS = [
  'Substantivo',
  'Verbo',
  'Adjetivo',
  'Advérbio',
  'Partícula',
  'Expressão',
];

const QUICK_SYLLABLE_PATTERNS = ['CV', 'CVC', 'CCVC', 'V', 'VC', 'OV', 'OVC', 'OVD'];

export function ConlangPhonotacticsDrawer({
  open,
  onClose,
  dictionary,
  posOptions,
  onUpdateDictionary,
  onNotify,
}: ConlangPhonotacticsDrawerProps) {
  const config: ConlangPhonotacticsConfig = dictionary.phonotactics || DEFAULT_PHONOTACTICS;
  const availablePos = posOptions && posOptions.length > 0 ? posOptions : DEFAULT_POS_QUICK_OPTIONS;

  const [batchCount, setBatchCount] = useState(12);
  const [defaultPos, setDefaultPos] = useState(availablePos[0] || 'Substantivo');
  const [candidates, setCandidates] = useState<RichGeneratedWordCandidate[]>([]);
  const [savedWords, setSavedWords] = useState<Set<string>>(new Set());

  const existingWords = useMemo(
    () => dictionary.entries.map((e) => e.word),
    [dictionary.entries]
  );

  const affixCount = useMemo(
    () => (dictionary.affixes || []).filter((a) => a.kind === 'prefix' || a.kind === 'suffix').length,
    [dictionary.affixes]
  );

  const patchConfig = (patch: Partial<ConlangPhonotacticsConfig>) => {
    onUpdateDictionary((cur) => ({
      ...cur,
      phonotactics: {
        ...(cur.phonotactics || DEFAULT_PHONOTACTICS),
        ...patch,
      },
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleTogglePatternChip = (pattern: string) => {
    const current = config.syllablePatterns || [];
    if (current.includes(pattern)) {
      if (current.length <= 1) return;
      patchConfig({ syllablePatterns: current.filter((p) => p !== pattern) });
    } else {
      patchConfig({ syllablePatterns: [...current, pattern] });
    }
  };

  const handleGenerate = () => {
    const batch = generateRichConlangBatch(
      config,
      existingWords,
      batchCount,
      dictionary.affixes || []
    );
    setCandidates(batch);
    setSavedWords(new Set());
    if (batch.length === 0) {
      onNotify?.('Nenhuma palavra nova pôde ser gerada com as regras atuais.');
    }
  };

  const handleSaveWord = (candidate: RichGeneratedWordCandidate) => {
    const lower = candidate.word.trim().toLowerCase();
    if (!lower) return;
    if (existingWords.some((w) => w.trim().toLowerCase() === lower)) {
      setSavedWords((prev) => new Set(prev).add(lower));
      return;
    }
    const now = new Date().toISOString();
    const newEntry: ConlangEntry = {
      id: generateId('word'),
      word: candidate.word,
      ipa: `/${candidate.syllables.join('.')}/`,
      pos: defaultPos,
      root: candidate.etymology || candidate.syllables[0] || '',
      translation: '',
      example: '',
      notes: `Gerado via fonotática (${config.syllablePatterns.join(', ')})`,
      customValues: {},
      createdAt: now,
    };
    onUpdateDictionary((cur) => ({
      ...cur,
      entries: [newEntry, ...cur.entries],
      updatedAt: now,
    }));
    setSavedWords((prev) => new Set(prev).add(lower));
    onNotify?.(`"${candidate.word}" adicionada ao léxico.`);
  };

  const handleSaveAll = () => {
    const unsaved = candidates.filter(
      (c) =>
        !savedWords.has(c.word.toLowerCase()) &&
        !existingWords.some((w) => w.toLowerCase() === c.word.toLowerCase())
    );
    if (unsaved.length === 0) return;
    const now = new Date().toISOString();
    const newEntries: ConlangEntry[] = unsaved.map((c) => ({
      id: generateId('word'),
      word: c.word,
      ipa: `/${c.syllables.join('.')}/`,
      pos: defaultPos,
      root: c.etymology || c.syllables[0] || '',
      translation: '',
      example: '',
      notes: `Gerado via fonotática`,
      customValues: {},
      createdAt: now,
    }));
    onUpdateDictionary((cur) => ({
      ...cur,
      entries: [...newEntries, ...cur.entries],
      updatedAt: now,
    }));
    setSavedWords((prev) => {
      const next = new Set(prev);
      unsaved.forEach((u) => next.add(u.word.toLowerCase()));
      return next;
    });
    onNotify?.(`${newEntries.length} palavras adicionadas ao léxico.`);
  };

  const variationValue = config.variationStrength ?? 0.5;
  const variationLabel =
    variationValue < 0.35 ? 'Regular' : variationValue > 0.65 ? 'Exótica' : 'Equilibrada';
  const affixProb = config.affixProbability ?? 0.25;

  return (
    <WbModal
      open={open}
      onClose={onClose}
      title={`Gerador Fonotático — ${dictionary.name}`}
      subtitle="Configure ataques, núcleos, codas, afixos e entropia para gerar léxico inédito."
      icon={<Wand2 className="w-4 h-4" />}
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-4">
        {/* Presets & POS */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mr-1">
              Perfis:
            </span>
            {PHONOTACTIC_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  patchConfig(preset.config);
                  onNotify?.(`Perfil "${preset.label}" aplicado.`);
                }}
                className="px-2.5 py-1 rounded-lg text-xs font-medium border border-[var(--wb-border-hairline)] bg-[var(--bg-app)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]/60 hover:text-[var(--accent-primary)] transition-colors cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Classe gramatical padrão"
              value={defaultPos}
              onChange={(e) => setDefaultPos(e.target.value)}
              className="wb-input-tonal px-2.5 py-1 rounded-lg text-xs text-[var(--text-primary)]"
            >
              {availablePos.map((p) => (
                <option key={p} value={p} className="bg-[var(--bg-surface)]">
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Inventory: Consonants, Vowels, Onset Clusters, Coda Clusters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1 block">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
              Consoantes Simples (C)
            </span>
            <input
              type="text"
              value={formatPhonemeList(config.consonants)}
              onChange={(e) => patchConfig({ consonants: parsePhonemeList(e.target.value) })}
              placeholder="l, r, n, s, v, th, m..."
              className="wb-input-tonal w-full px-3 py-1.5 rounded-xl text-xs text-[var(--text-primary)]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
              Núcleo Vocálico (V)
            </span>
            <input
              type="text"
              value={formatPhonemeList(config.vowels)}
              onChange={(e) => patchConfig({ vowels: parsePhonemeList(e.target.value) })}
              placeholder="a, e, i, o, u, ae..."
              className="wb-input-tonal w-full px-3 py-1.5 rounded-xl text-xs text-[var(--text-primary)]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
              Ataque / Onset Clusters (O / K)
            </span>
            <input
              type="text"
              value={formatPhonemeList(
                config.onsetClusters && config.onsetClusters.length > 0
                  ? config.onsetClusters
                  : config.clusters
              )}
              onChange={(e) => {
                const list = parsePhonemeList(e.target.value);
                patchConfig({ onsetClusters: list, clusters: list });
              }}
              placeholder="th, sl, kr, st, vr..."
              className="wb-input-tonal w-full px-3 py-1.5 rounded-xl text-xs text-[var(--text-primary)]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
              Coda Clusters (D)
            </span>
            <input
              type="text"
              value={formatPhonemeList(config.codaClusters)}
              onChange={(e) => patchConfig({ codaClusters: parsePhonemeList(e.target.value) })}
              placeholder="n, r, l, s, st, nd, rk..."
              className="wb-input-tonal w-full px-3 py-1.5 rounded-xl text-xs text-[var(--text-primary)]"
            />
          </label>
        </div>

        {/* Syllable Patterns + Quick Chips */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
              Moldes Silábicos (C=consoante, V=vogal, O=onset, D=coda)
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {QUICK_SYLLABLE_PATTERNS.map((pat) => {
                const activePat = config.syllablePatterns.includes(pat);
                return (
                  <button
                    key={pat}
                    type="button"
                    onClick={() => handleTogglePatternChip(pat)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold border transition-colors cursor-pointer ${
                      activePat
                        ? 'border-[var(--accent-primary)] bg-[var(--wb-accent-soft)] text-[var(--accent-primary)]'
                        : 'border-[var(--wb-border-hairline)] bg-[var(--bg-app)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {pat}
                  </button>
                );
              })}
            </div>
          </div>
          <input
            type="text"
            aria-label="Moldes silábicos"
            value={formatPhonemeList(config.syllablePatterns)}
            onChange={(e) =>
              patchConfig({
                syllablePatterns: parsePhonemeList(e.target.value.toUpperCase()),
              })
            }
            placeholder="CV, CVC, CCVC, V, OVC"
            className="wb-input-tonal w-full px-3 py-1.5 rounded-xl text-xs font-mono text-[var(--text-primary)]"
          />
        </div>

        {/* Entropy & Affixes Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-[var(--bg-app)] border border-[var(--wb-border-hairline)]">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[var(--text-secondary)] flex items-center gap-1">
                <SlidersHorizontal className="w-3 h-3 text-[var(--accent-primary)]" />
                Variação / Entropia
              </span>
              <span className="font-semibold text-[var(--accent-primary)] tabular-nums">
                {variationLabel} ({Math.round(variationValue * 100)}%)
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(variationValue * 100)}
              onChange={(e) =>
                patchConfig({ variationStrength: Number(e.target.value) / 100 })
              }
              aria-label="Nível de variação e entropia"
              className="w-full accent-[var(--accent-primary)]"
            />
            <div className="flex justify-between text-[10px] text-[var(--text-secondary)]">
              <span>Mais regular</span>
              <span>Mais exótica</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="flex items-center justify-between gap-2 text-[11px] cursor-pointer">
              <span className="font-semibold text-[var(--text-secondary)]">
                Usar prefixos/sufixos ({affixCount} disponíveis)
              </span>
              <input
                type="checkbox"
                checked={Boolean(config.allowAffixesInGenerator)}
                onChange={(e) =>
                  patchConfig({ allowAffixesInGenerator: e.target.checked })
                }
                aria-label="Usar prefixos e sufixos do dicionário"
                className="w-3.5 h-3.5 accent-[var(--accent-primary)] rounded cursor-pointer"
              />
            </label>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={100}
                disabled={!config.allowAffixesInGenerator || affixCount === 0}
                value={Math.round(affixProb * 100)}
                onChange={(e) =>
                  patchConfig({ affixProbability: Number(e.target.value) / 100 })
                }
                aria-label="Probabilidade de usar afixos"
                className="flex-1 accent-[var(--accent-primary)] disabled:opacity-40"
              />
              <span className="text-[11px] font-mono text-[var(--text-secondary)] w-10 text-right tabular-nums">
                {Math.round(affixProb * 100)}%
              </span>
            </div>
          </div>
        </div>

        {/* Forbidden, Syllables, Count & Generate */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <label className="space-y-1 block">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
              Sequências proibidas
            </span>
            <input
              type="text"
              value={formatPhonemeList(config.forbiddenSequences)}
              onChange={(e) =>
                patchConfig({ forbiddenSequences: parsePhonemeList(e.target.value) })
              }
              placeholder="hh, aa, kk..."
              className="wb-input-tonal w-full px-3 py-1.5 rounded-xl text-xs text-[var(--text-primary)]"
            />
          </label>

          <div className="flex items-center gap-2">
            <label className="space-y-1 flex-1">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Mín. sílabas
              </span>
              <input
                type="number"
                min={1}
                max={5}
                value={config.minSyllables}
                onChange={(e) =>
                  patchConfig({
                    minSyllables: Math.max(1, Math.min(5, Number(e.target.value) || 1)),
                  })
                }
                className="wb-input-tonal w-full px-2.5 py-1.5 rounded-xl text-xs text-[var(--text-primary)]"
              />
            </label>
            <label className="space-y-1 flex-1">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Máx. sílabas
              </span>
              <input
                type="number"
                min={1}
                max={6}
                value={config.maxSyllables}
                onChange={(e) =>
                  patchConfig({
                    maxSyllables: Math.max(
                      config.minSyllables,
                      Math.min(6, Number(e.target.value) || 3)
                    ),
                  })
                }
                className="wb-input-tonal w-full px-2.5 py-1.5 rounded-xl text-xs text-[var(--text-primary)]"
              />
            </label>
          </div>

          <div className="flex items-center gap-2">
            <label className="space-y-1 w-20">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Qtd.
              </span>
              <input
                type="number"
                min={5}
                max={30}
                value={batchCount}
                onChange={(e) =>
                  setBatchCount(Math.max(5, Math.min(30, Number(e.target.value) || 12)))
                }
                className="wb-input-tonal w-full px-2.5 py-1.5 rounded-xl text-xs text-[var(--text-primary)]"
              />
            </label>
            <button
              type="button"
              onClick={handleGenerate}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Gerar Lote</span>
            </button>
          </div>
        </div>

        {/* Results */}
        {candidates.length > 0 ? (
          <div className="space-y-2.5 pt-2 border-t border-[var(--wb-border-hairline)]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Sugestões inéditas ({candidates.length})
              </span>
              <div className="flex items-center gap-1.5">
                <AccessibleTooltip content="Gerar novo lote">
                  <button
                    type="button"
                    onClick={handleGenerate}
                    aria-label="Gerar novo lote"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--wb-border-hairline)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Regerar</span>
                  </button>
                </AccessibleTooltip>
                <button
                  type="button"
                  onClick={handleSaveAll}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] text-xs font-semibold hover:opacity-90 cursor-pointer"
                >
                  <Wand2 className="w-3 h-3" />
                  <span>Salvar todas</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-56 overflow-y-auto pr-1">
              {candidates.map((c) => {
                const isSaved = savedWords.has(c.word.toLowerCase());
                return (
                  <button
                    key={c.word}
                    type="button"
                    disabled={isSaved}
                    onClick={() => handleSaveWord(c)}
                    className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-all ${
                      isSaved
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 cursor-default'
                        : 'border-[var(--wb-border-hairline)] bg-[var(--bg-app)] hover:border-[var(--accent-primary)]/60 text-[var(--text-primary)] cursor-pointer'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{c.word}</div>
                      <div className="text-[10px] text-[var(--text-secondary)] font-mono truncate">
                        {c.etymology || c.syllables.join('·')}
                      </div>
                    </div>
                    <span className="shrink-0">
                      {isSaved ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Plus className="w-3.5 h-3.5 text-[var(--text-secondary)] group-hover:text-[var(--accent-primary)]" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[var(--wb-border-hairline)] p-4 text-center text-xs text-[var(--text-secondary)]">
            Clique em <strong>Gerar Lote</strong> para criar palavras respeitando as regras fonotáticas.
          </div>
        )}
      </div>
    </WbModal>
  );
}
