import { useState } from 'react';
import { Check, Copy, KeyRound, Layers, Pencil, Plus, Share2, Trash2, X } from 'lucide-react';
import type { Universe } from '../../core/types/vault';
import { IconPickerButton } from '../../core/registry/IconRegistry';
import { resolveSpaceIcon } from '../../core/registry/workspaceFormats';
import { AccessibleTooltip } from '../../shared/ui';
import { SETTINGS_FIELD_CLS, SettingsSectionCard } from './SettingsUiPrimitives';

interface CreatedSpacesSectionProps {
  universes: Universe[];
  activeUniverseId: string;
  onOpenNewUniverse: () => void;
  onRenameUniverse: (id: string, name: string) => void;
  onChangeUniverseIcon: (id: string, icon: string) => void;
  onDeleteUniverse: (id: string) => void;
  onGenerateShareCode?: (spaceId: string) => Promise<string | null>;
  onJoinShareCode?: (rawCode: string) => Promise<boolean>;
}

export function CreatedSpacesSection({
  universes,
  activeUniverseId,
  onOpenNewUniverse,
  onRenameUniverse,
  onChangeUniverseIcon,
  onDeleteUniverse,
  onGenerateShareCode,
  onJoinShareCode,
}: CreatedSpacesSectionProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joining, setJoining] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyShareCode = async (spaceId: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(spaceId);
      window.setTimeout(() => setCopiedId((cur) => (cur === spaceId ? null : cur)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleJoinSubmit = async () => {
    if (!onJoinShareCode || !joinCodeInput.trim() || joining) return;
    setJoining(true);
    try {
      const ok = await onJoinShareCode(joinCodeInput.trim());
      if (ok) setJoinCodeInput('');
    } finally {
      setJoining(false);
    }
  };

  const startEditing = (u: Universe) => {
    setConfirmDeleteId(null);
    setEditingId(u.id);
    setDraftName(u.name);
  };

  const commitRename = (u: Universe) => {
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== u.name) {
      onRenameUniverse(u.id, trimmed);
    }
    setEditingId(null);
  };

  return (
    <SettingsSectionCard
      title="Espaços criados"
      description="Renomeie, compartilhe por código Co-op em tempo real (cada pessoa em sua aba) ou apague espaços."
      icon={<Layers className="w-4 h-4" />}
    >
      {onJoinShareCode && (
        <div className="mb-3 flex items-center gap-1.5">
          <input
            type="text"
            value={joinCodeInput}
            onChange={(e) => setJoinCodeInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleJoinSubmit();
              }
            }}
            placeholder="Entrar por código Co-op (ex.: ODIRA-AB12CD)"
            aria-label="Código de espaço compartilhado"
            className={`${SETTINGS_FIELD_CLS} flex-1 min-w-0 uppercase`}
          />
          <AccessibleTooltip title="Entrar no espaço por código" side="left">
            <button
              type="button"
              disabled={!joinCodeInput.trim() || joining}
              aria-label="Entrar no espaço compartilhado por código"
              onClick={() => void handleJoinSubmit()}
              className="w-8 h-8 inline-flex items-center justify-center shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--cg-accent-text)] hover:border-[var(--accent-primary)] hover:bg-[var(--cg-accent-soft)] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <KeyRound width={15} height={15} strokeWidth={1.75} />
            </button>
          </AccessibleTooltip>
        </div>
      )}
      {universes.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2.5 py-6 text-center">
          <Layers className="w-5 h-5 text-[var(--text-secondary)] opacity-70" />
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Nenhum espaço criado
          </p>
          <AccessibleTooltip
            title="Criar espaço"
            content="Criar um novo espaço de trabalho"
            side="top"
          >
            <button
              type="button"
              aria-label="Criar novo espaço"
              onClick={onOpenNewUniverse}
              className="w-8 h-8 inline-flex items-center justify-center shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]/60 hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
            >
              <Plus width={15} height={15} strokeWidth={1.75} />
            </button>
          </AccessibleTooltip>
        </div>
      ) : (
        <div className="space-y-1.5">
          {universes.map((u) => {
            const iconName = resolveSpaceIcon(u);
            const isActive = u.id === activeUniverseId;
            const isConfirming = confirmDeleteId === u.id;
            const isEditing = editingId === u.id;

            return (
              <div
                key={u.id}
                className="flex items-center justify-between gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/60 px-3 py-2"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <IconPickerButton
                    value={iconName}
                    label={u.name}
                    onChange={(nextIcon) => onChangeUniverseIcon(u.id, nextIcon)}
                  />

                  {isEditing ? (
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                      <input
                        type="text"
                        autoFocus
                        value={draftName}
                        aria-label={`Novo nome para ${u.name}`}
                        onChange={(e) => setDraftName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            commitRename(u);
                          } else if (e.key === 'Escape') {
                            setEditingId(null);
                          }
                        }}
                        className={`${SETTINGS_FIELD_CLS} max-w-[220px]`}
                      />
                      <AccessibleTooltip title="Salvar nome" side="top">
                        <button
                          type="button"
                          aria-label={`Salvar nome de ${u.name}`}
                          onClick={() => commitRename(u)}
                          className="w-7 h-7 inline-flex items-center justify-center shrink-0 rounded-lg border border-[var(--border-subtle)] text-[var(--cg-accent-text)] hover:border-[var(--accent-primary)] hover:bg-[var(--cg-accent-soft)] transition-colors cursor-pointer"
                        >
                          <Check width={15} height={15} strokeWidth={1.75} />
                        </button>
                      </AccessibleTooltip>
                      <AccessibleTooltip title="Cancelar edição" side="top">
                        <button
                          type="button"
                          aria-label="Cancelar edição de nome"
                          onClick={() => setEditingId(null)}
                          className="w-7 h-7 inline-flex items-center justify-center shrink-0 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
                        >
                          <X width={15} height={15} strokeWidth={1.75} />
                        </button>
                      </AccessibleTooltip>
                    </div>
                  ) : (
                    <>
                      <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {u.name}
                      </span>
                      {isActive && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] shrink-0">
                          Ativo
                        </span>
                      )}
                      {u.shareCode && (
                        <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border border-emerald-500/35 bg-emerald-500/10 text-emerald-400 shrink-0 tabular-nums">
                          {u.shareCode}
                        </span>
                      )}
                    </>
                  )}
                </div>

                {!isConfirming && !isEditing && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {u.shareCode ? (
                      <AccessibleTooltip
                        title={copiedId === u.id ? 'Código copiado!' : 'Copiar código Co-op'}
                        content={`Copiar ${u.shareCode}`}
                        side="top"
                      >
                        <button
                          type="button"
                          aria-label={`Copiar código de compartilhamento ${u.shareCode}`}
                          onClick={() => void handleCopyShareCode(u.id, u.shareCode!)}
                          className="w-7 h-7 inline-flex items-center justify-center shrink-0 rounded-lg border border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10 transition-colors cursor-pointer"
                        >
                          {copiedId === u.id ? (
                            <Check width={15} height={15} strokeWidth={1.75} />
                          ) : (
                            <Copy width={15} height={15} strokeWidth={1.75} />
                          )}
                        </button>
                      </AccessibleTooltip>
                    ) : onGenerateShareCode ? (
                      <AccessibleTooltip
                        title="Compartilhar espaço (Co-op)"
                        content="Gerar código para usar este espaço simultaneamente com outras pessoas"
                        side="top"
                      >
                        <button
                          type="button"
                          aria-label={`Gerar código de compartilhamento para ${u.name}`}
                          onClick={() => void onGenerateShareCode(u.id)}
                          className="w-7 h-7 inline-flex items-center justify-center shrink-0 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--cg-accent-text)] hover:border-[var(--accent-primary)]/60 hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
                        >
                          <Share2 width={15} height={15} strokeWidth={1.75} />
                        </button>
                      </AccessibleTooltip>
                    ) : null}
                    <AccessibleTooltip
                      title="Renomear espaço"
                      content={`Alterar o nome de "${u.name}"`}
                      side="top"
                    >
                      <button
                        type="button"
                        aria-label={`Renomear espaço ${u.name}`}
                        onClick={() => startEditing(u)}
                        className="w-7 h-7 inline-flex items-center justify-center shrink-0 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent-primary)]/60 hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
                      >
                        <Pencil width={15} height={15} strokeWidth={1.75} />
                      </button>
                    </AccessibleTooltip>

                    <AccessibleTooltip
                      title="Apagar espaço"
                      content={`Apaga permanentemente "${u.name}" e todos os itens dele.`}
                      side="left"
                    >
                      <button
                        type="button"
                        aria-label={`Apagar espaço ${u.name}`}
                        onClick={() => {
                          setEditingId(null);
                          setConfirmDeleteId(u.id);
                        }}
                        className="w-7 h-7 inline-flex items-center justify-center shrink-0 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-rose-500 hover:border-rose-500/50 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 width={15} height={15} strokeWidth={1.75} />
                      </button>
                    </AccessibleTooltip>
                  </div>
                )}

                {isConfirming && (
                  <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-200 text-[11px] shrink-0">
                    <span>Apagar?</span>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteUniverse(u.id);
                        setConfirmDeleteId(null);
                      }}
                      className="font-semibold underline cursor-pointer"
                    >
                      Sim
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="opacity-80 hover:opacity-100 cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </SettingsSectionCard>
  );
}
