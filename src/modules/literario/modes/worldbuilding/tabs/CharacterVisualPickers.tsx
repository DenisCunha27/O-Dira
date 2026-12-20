import { useMemo, useState } from 'react';
import { BookOpen, Check, ChevronDown, Plus, Sparkles, Star, X } from 'lucide-react';
import type { WorldBibleEntry } from '../../../../../core/types/vault';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import { AccessibleTooltip } from '../../../../../shared/ui';

interface MbtiTypeInfo {
  code: string;
  name: string;
  group: 'Analistas' | 'Diplomatas' | 'Sentinelas' | 'Exploradores';
  color: string;
  tagline: string;
}

const MBTI_TYPES: MbtiTypeInfo[] = [
  { code: 'INTJ', name: 'Arquiteto', group: 'Analistas', color: '#A855F7', tagline: 'Estratégico e visionário' },
  { code: 'INTP', name: 'Lógico', group: 'Analistas', color: '#A855F7', tagline: 'Analítico e curioso' },
  { code: 'ENTJ', name: 'Comandante', group: 'Analistas', color: '#A855F7', tagline: 'Líder audacioso' },
  { code: 'ENTP', name: 'Inovador', group: 'Analistas', color: '#A855F7', tagline: 'Inventivo e provocador' },
  { code: 'INFJ', name: 'Apoiador', group: 'Diplomatas', color: '#10B981', tagline: 'Idealista reservado' },
  { code: 'INFP', name: 'Mediador', group: 'Diplomatas', color: '#10B981', tagline: 'Poético e empático' },
  { code: 'ENFJ', name: 'Protagonista', group: 'Diplomatas', color: '#10B981', tagline: 'Carismático e inspirador' },
  { code: 'ENFP', name: 'Ativista', group: 'Diplomatas', color: '#10B981', tagline: 'Entusiasta e livre' },
  { code: 'ISTJ', name: 'Logístico', group: 'Sentinelas', color: '#3B82F6', tagline: 'Confiável e metódico' },
  { code: 'ISFJ', name: 'Defensor', group: 'Sentinelas', color: '#3B82F6', tagline: 'Protetor e dedicado' },
  { code: 'ESTJ', name: 'Executivo', group: 'Sentinelas', color: '#3B82F6', tagline: 'Organizador firme' },
  { code: 'ESFJ', name: 'Cônsul', group: 'Sentinelas', color: '#3B82F6', tagline: 'Atencioso e social' },
  { code: 'ISTP', name: 'Virtuoso', group: 'Exploradores', color: '#F59E0B', tagline: 'Prático e destemido' },
  { code: 'ISFP', name: 'Aventureiro', group: 'Exploradores', color: '#F59E0B', tagline: 'Artístico e flexível' },
  { code: 'ESTP', name: 'Empreendedor', group: 'Exploradores', color: '#F59E0B', tagline: 'Astuto e energético' },
  { code: 'ESFP', name: 'Animador', group: 'Exploradores', color: '#F59E0B', tagline: 'Espontâneo e vibrante' },
];

const MBTI_AXES: Array<{ index: number; left: [string, string]; right: [string, string] }> = [
  { index: 0, left: ['E', 'Extrovertido'], right: ['I', 'Introvertido'] },
  { index: 1, left: ['S', 'Sensorial'], right: ['N', 'Intuitivo'] },
  { index: 2, left: ['T', 'Racional'], right: ['F', 'Emocional'] },
  { index: 3, left: ['J', 'Julgador'], right: ['P', 'Perceptivo'] },
];

export function MbtiVisualSelector({
  value,
  onChange,
}: {
  value?: string;
  onChange: (next: string | undefined) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const current = useMemo(
    () => MBTI_TYPES.find((t) => t.code === (value || '').toUpperCase()),
    [value]
  );

  const letters = (current?.code || 'INFJ').split('');

  const toggleAxis = (axisIndex: number, letter: string) => {
    const next = [...letters];
    next[axisIndex] = letter;
    onChange(next.join(''));
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-[var(--cg-ink-muted)]">Personalidade MBTI</span>
        {current && (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="text-[10px] text-[var(--cg-ink-muted)] hover:text-rose-400"
          >
            Limpar
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="w-full px-3 py-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-bg)] hover:border-[var(--cg-accent)]/60 flex items-center justify-between gap-2 text-left transition-colors"
      >
        {current ? (
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="px-2 py-0.5 rounded-md font-mono text-xs font-bold text-white shrink-0"
              style={{ backgroundColor: current.color }}
            >
              {current.code}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--cg-ink)] truncate">
                {current.name} · <span className="opacity-70">{current.group}</span>
              </div>
              <div className="text-[10px] text-[var(--cg-ink-muted)] truncate">
                {current.tagline}
              </div>
            </div>
          </div>
        ) : (
          <span className="text-xs text-[var(--cg-ink-muted)]">
            Selecionar arquétipo MBTI visualmente...
          </span>
        )}
        <ChevronDown
          className={`w-4 h-4 text-[var(--cg-ink-muted)] shrink-0 transition-transform ${
            expanded ? 'rotate-180' : ''
          }`}
        />
      </button>

      {expanded && (
        <div className="p-3 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-bg)] space-y-3">
          {/* 4-Axis Visual Builder */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {MBTI_AXES.map((axis) => {
              const activeLetter = value ? letters[axis.index] : '';
              return (
                <div
                  key={axis.index}
                  className="grid grid-cols-2 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] p-0.5 gap-0.5"
                >
                  {[axis.left, axis.right].map(([ltr, lbl]) => {
                    const isActive = activeLetter === ltr;
                    return (
                      <AccessibleTooltip key={ltr} content={lbl}>
                        <button
                          type="button"
                          aria-label={lbl}
                          onClick={() => toggleAxis(axis.index, ltr)}
                          className={`py-1 rounded text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {ltr}
                        </button>
                      </AccessibleTooltip>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {/* 16 Archetype Cards Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {MBTI_TYPES.map((t) => {
              const isSelected = current?.code === t.code;
              return (
                <button
                  key={t.code}
                  type="button"
                  onClick={() => {
                    onChange(t.code);
                    setExpanded(false);
                  }}
                  className={`p-2 rounded-lg border text-left transition-all ${
                    isSelected
                      ? 'bg-white/[0.08] border-[var(--cg-accent)] ring-1 ring-[var(--cg-accent)]/40'
                      : 'border-[var(--cg-border)] bg-[var(--cg-surface)]/70 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-xs font-bold" style={{ color: t.color }}>
                      {t.code}
                    </span>
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: t.color }}
                    />
                  </div>
                  <div className="text-[11px] font-medium text-[var(--cg-ink)] truncate mt-0.5">
                    {t.name}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

interface ZodiacSignOption {
  id: string;
  name: string;
  symbol: string;
  element: string;
  cycle: string;
  color: string;
  isCustom?: boolean;
  bibleEntryId?: string;
}

const CLASSIC_ZODIAC: ZodiacSignOption[] = [
  { id: 'aries', name: 'Áries', symbol: '♈', element: 'Fogo', cycle: '21 mar – 19 abr', color: '#EF4444' },
  { id: 'touro', name: 'Touro', symbol: '♉', element: 'Terra', cycle: '20 abr – 20 mai', color: '#10B981' },
  { id: 'gemeos', name: 'Gêmeos', symbol: '♊', element: 'Ar', cycle: '21 mai – 20 jun', color: '#F59E0B' },
  { id: 'cancer', name: 'Câncer', symbol: '♋', element: 'Água', cycle: '21 jun – 22 jul', color: '#38BDF8' },
  { id: 'leao', name: 'Leão', symbol: '♌', element: 'Fogo', cycle: '23 jul – 22 ago', color: '#F97316' },
  { id: 'virgem', name: 'Virgem', symbol: '♍', element: 'Terra', cycle: '23 ago – 22 set', color: '#22C55E' },
  { id: 'libra', name: 'Libra', symbol: '♎', element: 'Ar', cycle: '23 set – 22 out', color: '#EC4899' },
  { id: 'escorpiao', name: 'Escorpião', symbol: '♏', element: 'Água', cycle: '23 out – 21 nov', color: '#8B5CF6' },
  { id: 'sagitario', name: 'Sagitário', symbol: '♐', element: 'Fogo', cycle: '22 nov – 21 dez', color: '#E11D48' },
  { id: 'capricornio', name: 'Capricórnio', symbol: '♑', element: 'Terra', cycle: '22 dez – 19 jan', color: '#64748B' },
  { id: 'aquario', name: 'Aquário', symbol: '♒', element: 'Ar', cycle: '20 jan – 18 fev', color: '#06B6D4' },
  { id: 'peixes', name: 'Peixes', symbol: '♓', element: 'Água', cycle: '19 fev – 20 mar', color: '#6366F1' },
];

export function ZodiacVisualSelector({
  universeId,
  value,
  bibleEntryId,
  bibleEntries = [],
  onChange,
  onSaveBibleEntry,
  onNotify,
}: {
  universeId: string;
  value?: string;
  bibleEntryId?: string;
  bibleEntries?: WorldBibleEntry[];
  onChange: (zodiacName: string | undefined, linkedBibleEntryId?: string) => void;
  onSaveBibleEntry?: (entry: WorldBibleEntry) => void;
  onNotify?: (msg: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [creatingCustom, setCreatingCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customSymbol, setCustomSymbol] = useState('✦');
  const [customElement, setCustomElement] = useState('Éter');
  const [customCycle, setCustomCycle] = useState('');
  const [customLore, setCustomLore] = useState('');

  const customBibleSigns = useMemo<ZodiacSignOption[]>(() => {
    return bibleEntries
      .filter((entry) => {
        if (bibleEntryId && entry.id === bibleEntryId) return true;
        return entry.tags.some((t) =>
          ['zodiaco', 'zodíaco', 'signo', 'astro', 'constelacao', 'constelação'].includes(
            t.trim().toLowerCase()
          )
        );
      })
      .map((entry) => {
        const findField = (k: string) =>
          entry.fields.find((f) => f.label.toLowerCase().includes(k))?.value || '';
        return {
          id: `bible_${entry.id}`,
          name: entry.title,
          symbol: findField('símbolo') || findField('simbolo') || '✦',
          element: findField('elemento') || entry.subtitle || 'Bíblia',
          cycle: findField('ciclo') || findField('estação') || 'Customizado',
          color: '#A855F7',
          isCustom: true,
          bibleEntryId: entry.id,
        };
      });
  }, [bibleEntries, bibleEntryId]);

  const allSigns = useMemo(
    () => [...customBibleSigns, ...CLASSIC_ZODIAC],
    [customBibleSigns]
  );

  const selectedSign = useMemo(() => {
    if (bibleEntryId) {
      const byBible = customBibleSigns.find((s) => s.bibleEntryId === bibleEntryId);
      if (byBible) return byBible;
    }
    if (!value) return undefined;
    return allSigns.find((s) => s.name.toLowerCase() === value.trim().toLowerCase());
  }, [allSigns, customBibleSigns, bibleEntryId, value]);

  const handleCreateCustomBibleSign = () => {
    const cleanName = customName.trim();
    if (!cleanName || !onSaveBibleEntry) return;
    const now = new Date().toISOString();
    const newEntryId = generateId('bible');
    const newEntry: WorldBibleEntry = {
      id: newEntryId,
      universeId,
      category: 'cosmologia',
      title: cleanName,
      subtitle: 'Signo / Constelação do Universo',
      summary: `${customSymbol || '✦'} · Elemento: ${customElement || 'Arcano'}${customCycle ? ` · ${customCycle}` : ''}`,
      lore: customLore.trim() || `Signo celestial "${cleanName}" registrado na Bíblia do Mundo.`,
      tags: ['zodiaco', 'signo', 'custom'],
      fields: [
        { id: generateId('bf'), label: 'Símbolo', value: customSymbol.trim() || '✦' },
        { id: generateId('bf'), label: 'Elemento', value: customElement.trim() || 'Arcano' },
        ...(customCycle.trim()
          ? [{ id: generateId('bf'), label: 'Ciclo / Mês', value: customCycle.trim() }]
          : []),
      ],
      createdAt: now,
      updatedAt: now,
    };
    onSaveBibleEntry(newEntry);
    onChange(cleanName, newEntryId);
    setCustomName('');
    setCustomCycle('');
    setCustomLore('');
    setCreatingCustom(false);
    setExpanded(false);
    onNotify?.(`Signo "${cleanName}" salvo na Bíblia e vinculado à ficha.`);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-[var(--cg-ink-muted)] flex items-center gap-1">
          <span>Zodíaco / Signo</span>
          {selectedSign?.isCustom && (
            <span className="inline-flex items-center gap-0.5 text-[10px] text-[var(--cg-accent-text)]">
              <BookOpen className="w-2.5 h-2.5" /> Bíblia
            </span>
          )}
        </span>
        {value && (
          <button
            type="button"
            onClick={() => onChange(undefined, undefined)}
            className="text-[10px] text-[var(--cg-ink-muted)] hover:text-rose-400"
          >
            Limpar
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="w-full px-3 py-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-bg)] hover:border-[var(--cg-accent)]/60 flex items-center justify-between gap-2 text-left transition-colors"
      >
        {selectedSign ? (
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-7 h-7 rounded-lg flex items-center justify-center text-sm font-bold text-white shrink-0"
              style={{ backgroundColor: selectedSign.color }}
            >
              {selectedSign.symbol}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--cg-ink)] truncate">
                {selectedSign.name}
              </div>
              <div className="text-[10px] text-[var(--cg-ink-muted)] truncate">
                {selectedSign.element} · {selectedSign.cycle}
              </div>
            </div>
          </div>
        ) : value ? (
          <span className="text-xs font-medium text-[var(--cg-ink)] truncate">{value}</span>
        ) : (
          <span className="text-xs text-[var(--cg-ink-muted)]">
            Escolher signo ou criar na Bíblia...
          </span>
        )}
        <ChevronDown
          className={`w-4 h-4 text-[var(--cg-ink-muted)] shrink-0 transition-transform ${
            expanded ? 'rotate-180' : ''
          }`}
        />
      </button>

      {expanded && (
        <div className="p-3 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-bg)] space-y-3">
          {customBibleSigns.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-accent-text)] flex items-center gap-1">
                <BookOpen className="w-3 h-3" /> Signos do Universo (Bíblia)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {customBibleSigns.map((sign) => {
                  const isSel =
                    bibleEntryId === sign.bibleEntryId ||
                    selectedSign?.id === sign.id;
                  return (
                    <button
                      key={sign.id}
                      type="button"
                      onClick={() => {
                        onChange(sign.name, sign.bibleEntryId);
                        setExpanded(false);
                      }}
                      className={`p-2 rounded-lg border text-left flex items-center gap-2 transition-colors ${
                        isSel
                          ? 'bg-[var(--cg-accent-soft)] border-[var(--cg-accent)] text-[var(--cg-ink)]'
                          : 'border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[var(--cg-accent)]/60'
                      }`}
                    >
                      <span className="text-base leading-none shrink-0">{sign.symbol}</span>
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-[var(--cg-ink)] truncate">
                          {sign.name}
                        </div>
                        <div className="text-[9px] text-[var(--cg-ink-muted)] truncate">
                          {sign.element}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                Zodíaco Clássico
              </span>
              {onSaveBibleEntry && (
                <button
                  type="button"
                  onClick={() => setCreatingCustom((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--cg-accent-text)] hover:underline"
                >
                  <Plus className="w-3 h-3" />
                  <span>Novo signo na Bíblia</span>
                </button>
              )}
            </div>

            {creatingCustom && onSaveBibleEntry && (
              <div className="p-2.5 rounded-lg border border-[var(--cg-accent)]/40 bg-[var(--cg-surface)] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[var(--cg-ink)] flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-[var(--cg-accent-text)]" />
                    Criar Signo na Bíblia do Mundo
                  </span>
                  <button
                    type="button"
                    onClick={() => setCreatingCustom(false)}
                    className="text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-12 gap-1.5">
                  <input
                    type="text"
                    value={customSymbol}
                    onChange={(e) => setCustomSymbol(e.target.value)}
                    placeholder="✦"
                    aria-label="Símbolo do signo"
                    className="col-span-2 px-2 py-1 text-center text-xs rounded bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
                  />
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Nome (ex: Serpente Astral)"
                    className="col-span-6 px-2 py-1 text-xs rounded bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
                  />
                  <input
                    type="text"
                    value={customElement}
                    onChange={(e) => setCustomElement(e.target.value)}
                    placeholder="Elemento"
                    className="col-span-4 px-2 py-1 text-xs rounded bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={customCycle}
                    onChange={(e) => setCustomCycle(e.target.value)}
                    placeholder="Estação / Ciclo (opcional)"
                    className="px-2 py-1 text-xs rounded bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
                  />
                  <input
                    type="text"
                    value={customLore}
                    onChange={(e) => setCustomLore(e.target.value)}
                    placeholder="Significado ou presságio..."
                    className="px-2 py-1 text-xs rounded bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!customName.trim()}
                    onClick={handleCreateCustomBibleSign}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[var(--cg-accent)] disabled:opacity-40 text-white text-[11px] font-medium"
                  >
                    <Check className="w-3 h-3" />
                    <span>Salvar na Bíblia e Vincular</span>
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
              {CLASSIC_ZODIAC.map((sign) => {
                const isSel = selectedSign?.id === sign.id;
                return (
                  <button
                    key={sign.id}
                    type="button"
                    onClick={() => {
                      onChange(sign.name, undefined);
                      setExpanded(false);
                    }}
                    className={`p-2 rounded-lg border text-left transition-all flex items-center gap-2 ${
                      isSel
                        ? 'bg-white/[0.08] border-[var(--cg-accent)] ring-1 ring-[var(--cg-accent)]/40'
                        : 'border-[var(--cg-border)] bg-[var(--cg-surface)]/70 hover:border-white/25'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded-md flex items-center justify-center text-xs text-white shrink-0"
                      style={{ backgroundColor: sign.color }}
                    >
                      {sign.symbol}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-[var(--cg-ink)] truncate">
                        {sign.name}
                      </div>
                      <div className="text-[9px] text-[var(--cg-ink-muted)] truncate">
                        {sign.element}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const LIFE_STATUS_PRESETS: Array<{ label: string; color: string }> = [
  { label: 'Ativa', color: '#10B981' },
  { label: 'Desaparecida', color: '#F59E0B' },
  { label: 'Ferida', color: '#F97316' },
  { label: 'Falecida', color: '#EF4444' },
  { label: 'Desconhecida', color: '#64748B' },
];

export function StatusImportanceVisualControls({
  status,
  importance = 3,
  onChangeStatus,
  onChangeImportance,
}: {
  status?: string;
  importance?: number;
  onChangeStatus: (val: string) => void;
  onChangeImportance: (val: number) => void;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
      <div className="space-y-1.5">
        <span className="text-[11px] text-[var(--cg-ink-muted)]">Estado Atual</span>
        <div className="flex flex-wrap items-center gap-1">
          {LIFE_STATUS_PRESETS.map((preset) => {
            const active = (status || '').toLowerCase() === preset.label.toLowerCase();
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => onChangeStatus(preset.label)}
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] transition-colors ${
                  active
                    ? 'bg-white/[0.09] border-[var(--cg-accent)] text-[var(--cg-ink)] font-medium'
                    : 'border-[var(--cg-border)] bg-[var(--cg-bg)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                }`}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: preset.color }} />
                <span>{preset.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="text-[11px] text-[var(--cg-ink-muted)]">
          Relevância na Trama ({importance}/5)
        </span>
        <div className="flex items-center gap-1 h-[28px]">
          {[1, 2, 3, 4, 5].map((star) => {
            const filled = star <= importance;
            return (
              <button
                key={star}
                type="button"
                onClick={() => onChangeImportance(star)}
                aria-label={`Importância ${star} de 5`}
                className="p-1 rounded hover:bg-white/[0.06] transition-transform hover:scale-110"
              >
                <Star
                  className={`w-4 h-4 ${
                    filled ? 'fill-amber-400 text-amber-400' : 'text-[var(--cg-ink-muted)]/40'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
