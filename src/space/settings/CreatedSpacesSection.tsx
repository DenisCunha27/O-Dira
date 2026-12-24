import { useState } from 'react';
import { Check, Layers, Pencil, Plus, Trash2, X } from 'lucide-react';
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
}

export function CreatedSpacesSection({
  universes,
  activeUniverseId,
  onOpenNewUniverse,
  onRenameUniverse,
  onChangeUniverseIcon,
  onDeleteUniverse,
}: CreatedSpacesSectionProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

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
      description="Renomeie, troque o ícone ou apague individualmente os espaços criados neste cofre."
      icon={<Layers className="w-4 h-4" />}
    >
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
                    </>
                  )}
                </div>

                {!isConfirming && !isEditing && (
                  <div className="flex items-center gap-1.5 shrink-0">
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
