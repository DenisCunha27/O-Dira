import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  DEFAULT_SPACE_ICON,
  nextDefaultSpaceName,
  SPACE_ICON_PRESETS,
} from '../../core/registry/workspaceFormats';
import type { Universe } from '../../core/types/vault';
import { DynamicIcon } from '../../core/registry/IconRegistry';
import { AccessibleTooltip } from '../ui';

interface NewNoteModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (title: string) => void;
}

export function NewNoteModal({
  open,
  onClose,
  onCreate,
}: NewNoteModalProps) {
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Informe um título para criar o documento.');
      return;
    }
    setError('');
    onCreate(title.trim());
    setTitle('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label="Criar novo documento"
        className="w-full max-w-md odira-surface-elevated odira-popover-enter border border-[var(--border-subtle)] rounded-2xl shadow-2xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            Novo documento
          </h2>
          <AccessibleTooltip content="Fechar janela" shortcut="Esc" side="left">
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar janela"
              className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="new-note-title"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            Título
          </label>
          <input
            id="new-note-title"
            type="text"
            autoFocus
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError('');
            }}
            placeholder="Título do documento"
            className="w-full px-3 py-2 text-sm rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
          {error && <p className="text-xs text-rose-500 dark:text-rose-400">{error}</p>}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] rounded-lg whitespace-nowrap transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium text-[var(--accent-contrast)] bg-[var(--accent-primary)] hover:bg-[var(--cg-accent-hover)] rounded-lg whitespace-nowrap transition-colors cursor-pointer"
          >
            Criar documento
          </button>
        </div>
      </form>
    </div>
  );
}

interface QuickCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onCaptureInbox: (text: string) => void;
  onCaptureJournal: (text: string) => void;
}

export function QuickCaptureModal({
  open,
  onClose,
  onCaptureInbox,
  onCaptureJournal,
}: QuickCaptureModalProps) {
  const [text, setText] = useState('');
  const [target, setTarget] = useState<'inbox' | 'journal'>('inbox');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) {
      setError('Digite uma ideia ou anotação antes de salvar.');
      return;
    }
    if (target === 'inbox') {
      onCaptureInbox(text.trim());
    } else {
      onCaptureJournal(text.trim());
    }
    setText('');
    setError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[16vh] px-4 bg-black/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label="Captura rápida"
        className="w-full max-w-md odira-surface-elevated odira-popover-enter border border-[var(--border-subtle)] rounded-2xl shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            Captura rápida
          </h2>
          <AccessibleTooltip content="Fechar captura rápida" shortcut="Esc" side="left">
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar captura rápida"
              className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
        </div>

        <textarea
          autoFocus
          rows={4}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (error) setError('');
          }}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              (e.currentTarget.form as HTMLFormElement | null)?.requestSubmit();
            }
          }}
          aria-label="Texto da captura rápida"
          placeholder="Registre uma cena, nome, regra de mundo ou diálogo súbito... Use [[Nota]] se quiser vincular."
          className="w-full px-3 py-2 text-sm rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none resize-none"
        />
        {error && <p className="text-xs text-rose-500 dark:text-rose-400">{error}</p>}

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-1 bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] rounded-lg">
            <AccessibleTooltip content="Salvar anotação na caixa de entrada do espaço" side="top">
              <button
                type="button"
                onClick={() => setTarget('inbox')}
                aria-pressed={target === 'inbox'}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                  target === 'inbox'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Caixa de entrada
              </button>
            </AccessibleTooltip>
            <AccessibleTooltip content="Adicionar anotação ao diário de hoje" side="top">
              <button
                type="button"
                onClick={() => setTarget('journal')}
                aria-pressed={target === 'journal'}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                  target === 'journal'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Diário de hoje
              </button>
            </AccessibleTooltip>
          </div>

          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium text-[var(--accent-contrast)] bg-[var(--accent-primary)] hover:bg-[var(--cg-accent-hover)] rounded-lg whitespace-nowrap transition-colors cursor-pointer"
          >
            Salvar
          </button>
        </div>
      </form>
    </div>
  );
}

interface NewUniverseModalProps {
  open: boolean;
  existingUniverses: Universe[];
  onClose: () => void;
  onCreate: (data: {
    name: string;
    tagline?: string;
    autoIcon?: string;
  }) => void;
}

export function NewUniverseModal({
  open,
  existingUniverses,
  onClose,
  onCreate,
}: NewUniverseModalProps) {
  const [name, setName] = useState(() => nextDefaultSpaceName(existingUniverses));
  const [tagline, setTagline] = useState('');
  const [selectedIcon, setSelectedIcon] = useState<string>(DEFAULT_SPACE_ICON);

  // Reset form fields ONLY on the false -> true transition of `open` so parent re-renders
  // (e.g. cloud sync / auto-save updating `existingUniverses` or `onClose`) never wipe typed text.
  const prevOpenRef = useState(() => ({ open: false }))[0];
  useEffect(() => {
    if (open && !prevOpenRef.open) {
      setName(nextDefaultSpaceName(existingUniverses));
      setTagline('');
      setSelectedIcon(DEFAULT_SPACE_ICON);
    }
    prevOpenRef.open = open;
  }, [open, existingUniverses, prevOpenRef]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim() || nextDefaultSpaceName(existingUniverses);
    onCreate({
      name: cleanName,
      tagline: tagline.trim(),
      autoIcon: selectedIcon,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/55 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label="Criar novo espaço"
        className="w-full max-w-md odira-surface-elevated odira-popover-enter border border-[var(--border-subtle)] rounded-2xl shadow-2xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] flex items-center justify-center">
              <DynamicIcon name={selectedIcon} className="w-4 h-4" />
            </div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Novo espaço</h2>
          </div>
          <AccessibleTooltip content="Fechar janela" shortcut="Esc" side="left">
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar janela"
              className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-[var(--text-secondary)]">Ícone</span>
          <div
            role="radiogroup"
            aria-label="Ícone do espaço"
            className="grid grid-cols-8 gap-1.5 p-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]"
          >
            {SPACE_ICON_PRESETS.map((preset) => {
              const active = selectedIcon === preset.id;
              return (
                <AccessibleTooltip key={preset.id} content={preset.label} side="top">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={preset.label}
                    onClick={() => setSelectedIcon(preset.id)}
                    className={`h-8 rounded-lg flex items-center justify-center transition-[transform,background-color,color] cursor-pointer active:scale-[0.95] ${
                      active
                        ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
                    }`}
                  >
                    <DynamicIcon name={preset.id} className="w-4 h-4" />
                  </button>
                </AccessibleTooltip>
              );
            })}
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="univ-name" className="block text-xs font-medium text-[var(--text-secondary)]">
            Nome do espaço
          </label>
          <input
            id="univ-name"
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={nextDefaultSpaceName(existingUniverses)}
            aria-label="Nome do espaço"
            className="w-full px-3 py-2 text-sm rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--accent-primary)]"
          />
        </div>

        <input
          id="univ-tag"
          type="text"
          value={tagline}
          onChange={(e) => setTagline(e.target.value)}
          placeholder="Premissa ou foco criativo (opcional)"
          aria-label="Descrição do espaço"
          className="w-full px-3 py-2 text-xs rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--accent-primary)]"
        />

        <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] rounded-lg transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium text-[var(--accent-contrast)] bg-[var(--accent-primary)] hover:bg-[var(--cg-accent-hover)] rounded-lg transition-colors cursor-pointer"
          >
            Criar espaço
          </button>
        </div>
      </form>
    </div>
  );
}
