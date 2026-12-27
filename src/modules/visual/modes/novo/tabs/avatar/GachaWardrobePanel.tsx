import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Layers,
  Palette,
  Plus,
  Scissors,
  Shirt,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { GachaNebulaConfig } from '../../../../../../shared/utils/gachaNebulaTypes';
import {
  applyWardrobeEntry,
  createWardrobeEntry,
  loadWardrobeEntries,
  saveWardrobeEntries,
  type WardrobeEntry,
  type WardrobeItemKind,
} from '../../../../../../shared/utils/gachaWardrobe';
import { AccessibleTooltip } from '../../../../../../shared/ui';

export interface GachaWardrobePanelProps {
  gacha: GachaNebulaConfig;
  onApplyGacha: (next: GachaNebulaConfig, label: string) => void;
  onClose: () => void;
}

interface TabMeta {
  id: WardrobeItemKind;
  label: string;
  singular: string;
  placeholder: string;
  hint: string;
}

const WARDROBE_TABS: ReadonlyArray<TabMeta> = [
  {
    id: 'outfit',
    label: 'Outfits',
    singular: 'Outfit',
    placeholder: 'Ex: Uniforme Escolar, Armadura...',
    hint: 'Troca apenas roupas, acessórios e armas — rosto, cabelo e proporções permanecem intactos.',
  },
  {
    id: 'hair',
    label: 'Penteados',
    singular: 'Penteado',
    placeholder: 'Ex: Coque Duplo, Box Braids...',
    hint: 'Troca apenas cabelo, cor dos fios e estilo afro — rosto, roupas e proporções permanecem intactos.',
  },
  {
    id: 'palette',
    label: 'Paletas',
    singular: 'Paleta',
    placeholder: 'Ex: Pastel Solar, Noite Neon...',
    hint: 'Troca apenas as cores das peças e olhos — formatos, rosto e proporções permanecem intactos.',
  },
];

function renderTabIcon(kind: WardrobeItemKind) {
  if (kind === 'outfit') return <Shirt className="w-3.5 h-3.5 shrink-0" strokeWidth={1.85} />;
  if (kind === 'hair') return <Scissors className="w-3.5 h-3.5 shrink-0" strokeWidth={1.85} />;
  return <Palette className="w-3.5 h-3.5 shrink-0" strokeWidth={1.85} />;
}

export function GachaWardrobePanel({
  gacha,
  onApplyGacha,
  onClose,
}: GachaWardrobePanelProps) {
  const [activeTab, setActiveTab] = useState<WardrobeItemKind>('outfit');
  const [entries, setEntries] = useState<WardrobeEntry[]>(() => loadWardrobeEntries());
  const [draftName, setDraftName] = useState('');
  const [justAppliedId, setJustAppliedId] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const tabMeta = useMemo(
    () => WARDROBE_TABS.find((tab) => tab.id === activeTab) ?? WARDROBE_TABS[0],
    [activeTab]
  );

  const filteredEntries = useMemo(
    () => entries.filter((entry) => entry.kind === activeTab),
    [entries, activeTab]
  );

  const userCountForTab = useMemo(
    () => filteredEntries.filter((entry) => !entry.builtIn).length,
    [filteredEntries]
  );

  const handleSaveCurrent = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fallbackName = `${tabMeta.singular} #${userCountForTab + 1}`;
    const entry = createWardrobeEntry(activeTab, draftName.trim() || fallbackName, gacha);
    const nextEntries = [entry, ...entries];
    setEntries(nextEntries);
    saveWardrobeEntries(nextEntries);
    setDraftName('');
  };

  const handleApply = (entry: WardrobeEntry) => {
    const nextConfig = applyWardrobeEntry(gacha, entry);
    onApplyGacha(nextConfig, `${tabMeta.singular}: ${entry.name}`);
    setJustAppliedId(entry.id);
    window.setTimeout(() => {
      setJustAppliedId((curr) => (curr === entry.id ? null : curr));
    }, 1100);
  };

  const handleDelete = (entry: WardrobeEntry) => {
    if (entry.builtIn) return;
    const nextEntries = entries.filter((item) => item.id !== entry.id);
    setEntries(nextEntries);
    saveWardrobeEntries(nextEntries);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Guarda-Roupa Modular"
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md max-h-[86vh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink)] shadow-2xl overflow-hidden odira-popover-enter">
        {/* Compact Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[var(--cg-border)] bg-[var(--cg-surface-soft)]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-[var(--cg-accent-soft)] border border-[var(--cg-accent)]/35 text-[var(--cg-accent-text)] flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" strokeWidth={1.9} />
            </span>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-[13px] font-semibold text-[var(--cg-ink)] truncate leading-tight">
                Guarda-Roupa Modular
              </h2>
              <p className="text-[11px] text-[var(--cg-ink-muted)] truncate leading-tight">
                Combine camadas sem perder rosto ou proporções
              </p>
            </div>
          </div>

          <AccessibleTooltip content="Fechar guarda-roupa" shortcut="Esc" side="bottom">
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar guarda-roupa modular"
              className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-transparent text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface)] cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
            >
              <X className="w-4 h-4" strokeWidth={1.9} />
            </button>
          </AccessibleTooltip>
        </div>

        {/* 3 Filter Tabs */}
        <div className="shrink-0 px-3.5 pt-2.5 pb-2 border-b border-[var(--cg-border)] space-y-2">
          <div
            role="tablist"
            aria-label="Camadas do guarda-roupa"
            className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--cg-bg)] border border-[var(--cg-border)]"
          >
            {WARDROBE_TABS.map((tab) => {
              const active = tab.id === activeTab;
              const count = entries.filter((item) => item.kind === tab.id).length;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center justify-center gap-1.5 h-8 px-2 rounded-lg text-[11px] font-semibold cursor-pointer transition-[transform,opacity] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)] ${
                    active
                      ? 'bg-[var(--cg-accent)] text-white shadow-sm'
                      : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)]'
                  }`}
                >
                  {renderTabIcon(tab.id)}
                  <span className="truncate">{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono tabular-nums ${
                      active
                        ? 'bg-black/20 text-white'
                        : 'bg-[var(--cg-surface)] text-[var(--cg-ink-muted)]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Quick Save Form */}
          <form onSubmit={handleSaveCurrent} className="flex items-center gap-1.5">
            <input
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              maxLength={60}
              placeholder={tabMeta.placeholder}
              aria-label={`Nome para salvar ${tabMeta.singular.toLowerCase()} atual`}
              className="flex-1 min-w-0 h-8 px-2.5 rounded-lg text-xs bg-[var(--cg-bg)] text-[var(--cg-ink)] placeholder:text-[var(--cg-ink-muted)]/70 border border-[var(--cg-border)] focus:outline-none focus-visible:border-[var(--cg-accent)] focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]/35"
            />
            <AccessibleTooltip
              content={`Salvar apenas a camada "${tabMeta.singular}" do personagem atual`}
              side="top"
            >
              <button
                type="submit"
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-semibold bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-white shrink-0 cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={2.2} />
                <span>Salvar atual</span>
              </button>
            </AccessibleTooltip>
          </form>

          {/* Non-destructive layer reminder */}
          <div className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--cg-accent-soft)]/70 border border-[var(--cg-accent)]/25 text-[11px] text-[var(--cg-accent-text)] leading-snug">
            <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5" strokeWidth={1.85} />
            <span>{tabMeta.hint}</span>
          </div>
        </div>

        {/* Entries Grid / List */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-2 odira-scroll">
          {filteredEntries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--cg-border)] bg-[var(--cg-surface-soft)]/50 px-4 py-8 text-center text-xs text-[var(--cg-ink-muted)]">
              Nenhum item salvo nesta camada ainda.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2">
              {filteredEntries.map((entry) => {
                const applied = justAppliedId === entry.id;
                return (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[var(--cg-accent)]/50 transition-colors"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs font-semibold text-[var(--cg-ink)] truncate">
                          {entry.name}
                        </span>
                        {entry.builtIn && (
                          <span className="inline-flex items-center h-[18px] px-1.5 rounded-full text-[10px] font-semibold bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] border border-[var(--cg-accent)]/35 shrink-0">
                            Base
                          </span>
                        )}
                      </div>

                      {/* Color swatch dots */}
                      <div
                        className="flex items-center gap-1"
                        aria-label={`Cores de ${entry.name}`}
                      >
                        {entry.previewColors.map((hex, idx) => (
                          <span
                            key={`${entry.id}-swatch-${idx}`}
                            style={{ backgroundColor: hex }}
                            className="w-3.5 h-3.5 rounded-full border border-[var(--cg-border)] shadow-xs shrink-0"
                          />
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <AccessibleTooltip
                        content={`Aplicar ${entry.name} — troca apenas esta camada sem alterar rosto/proporções`}
                        side="top"
                      >
                        <button
                          type="button"
                          onClick={() => handleApply(entry)}
                          className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)] ${
                            applied
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[var(--cg-surface)] text-[var(--cg-ink)] border border-[var(--cg-border)] hover:border-[var(--cg-accent)] hover:text-[var(--cg-accent-text)]'
                          }`}
                        >
                          {applied ? (
                            <>
                              <Check className="w-3 h-3" strokeWidth={2.4} />
                              <span>Aplicado</span>
                            </>
                          ) : (
                            <span>Aplicar</span>
                          )}
                        </button>
                      </AccessibleTooltip>

                      {!entry.builtIn && (
                        <AccessibleTooltip content={`Excluir "${entry.name}"`} side="top">
                          <button
                            type="button"
                            onClick={() => handleDelete(entry)}
                            aria-label={`Excluir ${entry.name}`}
                            className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-rose-400 hover:border-rose-500/45 cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.85} />
                          </button>
                        </AccessibleTooltip>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
