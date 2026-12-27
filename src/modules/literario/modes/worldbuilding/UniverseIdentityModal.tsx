import { useEffect, useRef, type ChangeEvent } from 'react';
import { ImagePlus, Palette, RotateCcw, Trash2, X } from 'lucide-react';
import { AccessibleTooltip, IconButton } from '../../../../shared/ui';
import { shouldCloseOnEscape } from '../../literaryStudioHelpers';

export type UniverseCrestId = 'compass' | 'crown' | 'flame' | 'moon' | 'shield' | 'star';

export interface UniverseIdentityConfig {
  crest: UniverseCrestId;
  accentHex?: string;
  coverImage?: string;
  motto?: string;
}

const STORAGE_KEY = 'odira_wb_universe_identity_v1';

export const UNIVERSE_ACCENT_SWATCHES: Array<{ label: string; hex: string }> = [
  { label: 'Âmbar Literário', hex: '#F59E0B' },
  { label: 'Esmeralda Atlas', hex: '#10B981' },
  { label: 'Celeste Náutico', hex: '#38BDF8' },
  { label: 'Ametista Arcana', hex: '#A855F7' },
  { label: 'Carmesim Crônica', hex: '#F43F5E' },
  { label: 'Ouro Antigo', hex: '#D97706' },
];

export const UNIVERSE_CRESTS: Array<{ id: UniverseCrestId; label: string }> = [
  { id: 'compass', label: 'Rosa dos Ventos' },
  { id: 'crown', label: 'Coroa Real' },
  { id: 'flame', label: 'Chama Antiga' },
  { id: 'moon', label: 'Lua Crescente' },
  { id: 'shield', label: 'Escudo de Casa' },
  { id: 'star', label: 'Estrela Guia' },
];

export function loadUniverseIdentity(universeId: string): UniverseIdentityConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { crest: 'compass' };
    const parsed = JSON.parse(raw) as Record<string, UniverseIdentityConfig>;
    return parsed[universeId] ?? { crest: 'compass' };
  } catch {
    return { crest: 'compass' };
  }
}

export function saveUniverseIdentity(universeId: string, config: UniverseIdentityConfig): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, UniverseIdentityConfig>) : {};
    // Avoid storing Base64 coverImage inside localStorage (persisted in IndexedDB via Universe.worldIdentity)
    const { coverImage: _omitCover, ...lightweight } = config;
    parsed[universeId] = lightweight;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function UniverseCrestSvg({
  crest,
  className = 'w-4 h-4',
}: {
  crest: UniverseCrestId;
  className?: string;
}) {
  switch (crest) {
    case 'crown':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18Z" />
          <path d="M5 21h14" />
        </svg>
      );
    case 'flame':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M12 2c1.5 3.5 5 5.5 5 10a5 5 0 1 1-10 0c0-2.5 1.3-4.5 2.5-6 .2 1.5 1 2.2 2 2.5C11 6.2 11.2 4 12 2Z" />
        </svg>
      );
    case 'moon':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M18.5 14.5A7.5 7.5 0 0 1 9.5 5.5a7.5 7.5 0 1 0 9 9Z" />
          <path d="M16 4v3M14.5 5.5h3" />
        </svg>
      );
    case 'shield':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3Z" />
          <path d="M12 7v10M8.5 11h7" />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="m12 2 2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2Z" />
        </svg>
      );
    case 'compass':
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <polygon points="16.2 7.8 14.1 14.1 7.8 16.2 9.9 9.9 16.2 7.8" />
        </svg>
      );
  }
}

interface UniverseIdentityModalProps {
  open: boolean;
  onClose: () => void;
  universeName: string;
  identity: UniverseIdentityConfig;
  onChange: (next: UniverseIdentityConfig) => void;
}

export function UniverseIdentityModal({
  open,
  onClose,
  universeName,
  identity,
  onChange,
}: UniverseIdentityModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (shouldCloseOnEscape(open, e.key, e.defaultPrevented)) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleCoverUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange({ ...identity, coverImage: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Identidade do Universo"
    >
      <div
        className="wb-sheet-enter w-full sm:max-w-lg max-h-[88vh] rounded-t-2xl sm:rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-elevated)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header preview */}
        <div className="relative h-28 sm:h-32 bg-[var(--bg-app)] overflow-hidden shrink-0 border-b border-[var(--wb-border-hairline)]">
          {identity.coverImage ? (
            <img
              src={identity.coverImage}
              alt={universeName}
              className="w-full h-full object-cover"
            />
          ) : (
            <div
              className="w-full h-full opacity-25"
              style={{
                background: `radial-gradient(circle at 30% 25%, ${identity.accentHex || 'var(--accent-primary)'}, transparent 68%)`,
              }}
            />
          )}
          <div className="absolute inset-0" style={{ background: 'var(--wb-scrim)' }} />
          <div className="absolute top-3 right-3 flex items-center gap-1">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleCoverUpload}
            />
            <AccessibleTooltip content="Enviar capa do universo">
              <button
                type="button"
                aria-label="Enviar capa do universo"
                onClick={() => fileRef.current?.click()}
                className="w-8 h-8 rounded-xl bg-[var(--bg-surface)]/85 border border-[var(--wb-border-hairline)] text-[var(--text-primary)] hover:border-[var(--wb-accent-ring)] flex items-center justify-center cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
              </button>
            </AccessibleTooltip>
            {identity.coverImage && (
              <AccessibleTooltip content="Remover capa">
                <button
                  type="button"
                  aria-label="Remover capa"
                  onClick={() => onChange({ ...identity, coverImage: undefined })}
                  className="w-8 h-8 rounded-xl bg-[var(--bg-surface)]/85 border border-[var(--wb-border-hairline)] text-rose-400 hover:bg-rose-500/15 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
            )}
            <IconButton label="Fechar identidade" size="sm" variant="secondary" onClick={onClose}>
              <X className="w-3.5 h-3.5" />
            </IconButton>
          </div>
          <div className="absolute bottom-3 left-4 right-4 flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center border shadow-sm shrink-0"
              style={{
                backgroundColor: `color-mix(in srgb, ${identity.accentHex || 'var(--accent-primary)'} 16%, var(--bg-surface))`,
                borderColor: `color-mix(in srgb, ${identity.accentHex || 'var(--accent-primary)'} 42%, transparent)`,
                color: identity.accentHex || 'var(--accent-primary)',
              }}
            >
              <UniverseCrestSvg crest={identity.crest} className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-editorial text-lg font-semibold text-[var(--text-primary)] truncate">
                {universeName}
              </h2>
              {identity.motto && (
                <p className="text-[11px] italic text-[var(--text-secondary)] truncate">
                  “{identity.motto}”
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 overflow-y-auto">
          <div className="space-y-2">
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
              Brasão do Universo
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {UNIVERSE_CRESTS.map((item) => {
                const active = identity.crest === item.id;
                return (
                  <AccessibleTooltip key={item.id} content={item.label}>
                    <button
                      type="button"
                      aria-label={item.label}
                      onClick={() => onChange({ ...identity, crest: item.id })}
                      className={`h-11 rounded-xl border flex items-center justify-center transition cursor-pointer ${
                        active
                          ? 'bg-[var(--wb-accent-soft)] border-[var(--wb-accent-ring)] text-[var(--accent-primary)]'
                          : 'bg-[var(--bg-app)]/60 border-[var(--wb-border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <UniverseCrestSvg crest={item.id} className="w-5 h-5" />
                    </button>
                  </AccessibleTooltip>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)] flex items-center gap-1.5">
                <Palette className="w-3 h-3" />
                Acento do Universo
              </span>
              {identity.accentHex && (
                <button
                  type="button"
                  onClick={() => onChange({ ...identity, accentHex: undefined })}
                  className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Padrão do tema</span>
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {UNIVERSE_ACCENT_SWATCHES.map((sw) => {
                const selected = identity.accentHex === sw.hex;
                return (
                  <AccessibleTooltip key={sw.hex} content={sw.label}>
                    <button
                      type="button"
                      aria-label={sw.label}
                      onClick={() => onChange({ ...identity, accentHex: sw.hex })}
                      className={`w-8 h-8 rounded-full border-2 transition-transform cursor-pointer ${
                        selected ? 'scale-110 border-[var(--text-primary)]' : 'border-transparent hover:scale-105'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  </AccessibleTooltip>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="wb-universe-motto"
              className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]"
            >
              Epígrafe / Lema do Mundo
            </label>
            <input
              id="wb-universe-motto"
              type="text"
              value={identity.motto || ''}
              onChange={(e) => onChange({ ...identity, motto: e.target.value })}
              placeholder="Ex.: Onde as marés guardam a memória dos deuses..."
              className="wb-input-tonal w-full px-3 py-2 rounded-xl text-xs"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
