import { useMemo, useState } from 'react';
import { Check, Plus, RefreshCw, Sparkles, Wand2 } from 'lucide-react';
import type {
  ConlangDictionary,
  ConlangEntry,
  ConlangPhonotacticsConfig,
} from '../../../../../core/types/vault';
import {
  DEFAULT_PHONOTACTICS,
  PHONOTACTIC_PRESETS,
  formatPhonemeList,
  generatePhonotacticBatch,
  parsePhonemeList,
  type GeneratedWordCandidate,
} from '../../../../../shared/utils/conlangPhonotactics';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import { AccessibleTooltip } from '../../../../../shared/ui';
import { WbBottomSheet } from '../WorldBuildingPrimitives';

interface ConlangPhonotacticsDrawerProps {
  open: boolean;
  onClose: () => void;
  dictionary: ConlangDictionary;
  onUpdateDictionary: (updater: (current: ConlangDictionary) => ConlangDictionary) => void;
  onNotify?: (msg: string) => void;
}

const POS_QUICK_OPTIONS = [
  'Substantivo',
  'Verbo',
  'Adjetivo',
  'Advérbio',
  'Partícula',
  'Expressão',
];

export function ConlangPhonotacticsDrawer({
  open,
  onClose,
  dictionary,
  onUpdateDictionary,
  onNotify,
}: ConlangPhonotacticsDrawerProps) {
  const config: ConlangPhonotacticsConfig = dictionary.phonotactics || DEFAULT_PHONOTACTICS;

  const [batchCount, setBatchCount] = useState(12);
  const [defaultPos, setDefaultPos] = useState('Substantivo');
  const [candidates, setCandidates] = useState<GeneratedWordCandidate[]>([]);
  const [savedWords, setSavedWords] = useState<Set<string>>(new Set());

  const existingWords = useMemo(
    () => dictionary.entries.map((e) => e.word),
    [dictionary.entries]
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

  const handleGenerate = () => {
    const batch = generatePhonotacticBatch(config, existingWords, batchCount);
    setCandidates(batch);
    setSavedWords(new Set());
    if (batch.length === 0) {
      onNotify?.('Nenhuma palavra nova pôde ser gerada com as regras atuais.');
    }
  };

  const handleSaveWord = (candidate: GeneratedWordCandidate) => {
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
      root: candidate.syllables[0] || '',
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
      root: c.syllables[0] || '',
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

  return (
    <WbBottomSheet
      open={open}
      onClose={onClose}
      title={`Gerador Fonotático — ${dictionary.name}`}
      subtitle="Defina sons, moldes silábicos e gere palavras inéditas sem duplicar o dicionário."
    >
      <div className="space-y-4">
        {/* Presets */}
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
              {POS_QUICK_OPTIONS.map((p) => (
                <option key={p} value={p} className="bg-[var(--bg-surface)]">
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Inventory & Rules */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1 block">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
              Consoantes (C)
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
              Vogais (V)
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
              Encontros / Grupos (K)
            </span>
            <input
              type="text"
              value={formatPhonemeList(config.clusters)}
              onChange={(e) => patchConfig({ clusters: parsePhonemeList(e.target.value) })}
              placeholder="th, sl, kr, st..."
              className="wb-input-tonal w-full px-3 py-1.5 rounded-xl text-xs text-[var(--text-primary)]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
              Moldes Silábicos (ex: CV, CVC, KV, V)
            </span>
            <input
              type="text"
              value={formatPhonemeList(config.syllablePatterns)}
              onChange={(e) =>
                patchConfig({
                  syllablePatterns: parsePhonemeList(e.target.value.toUpperCase()),
                })
              }
              placeholder="CV, CVC, V, KV"
              className="wb-input-tonal w-full px-3 py-1.5 rounded-xl text-xs font-mono text-[var(--text-primary)]"
            />
          </label>
        </div>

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
                        {c.syllables.join('·')}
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
    </WbBottomSheet>
  );
}
