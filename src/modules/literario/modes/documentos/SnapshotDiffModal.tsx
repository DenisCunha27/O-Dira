import { useMemo, useState } from 'react';
import { Camera, RotateCcw, Trash2 } from 'lucide-react';
import type { NoteSnapshot, VaultNote } from '../../../../core/types/vault';
import { computeLineDiff } from '../../../../core/entities/entityRegistry';
import { generateId } from '../../../../shared/utils/vaultLogic';
import { Button, IconButton, Input, Modal } from '../../../../components/ui';

export interface SnapshotDiffModalProps {
  open: boolean;
  note: VaultNote | null;
  onClose: () => void;
  onSaveSnapshot: (snapshot: NoteSnapshot) => void;
  onRestoreSnapshot: (snapshot: NoteSnapshot) => void;
  onDeleteSnapshot: (snapshotId: string) => void;
}

function blocksToPlainLines(blocks: VaultNote['blocks']): string {
  return (blocks || []).map((b) => b.content || '').join('\n');
}

export function SnapshotDiffModal({
  open,
  note,
  onClose,
  onSaveSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
}: SnapshotDiffModalProps) {
  const [label, setLabel] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const snapshots = note?.snapshots || [];
  const activeSnap = useMemo(
    () => snapshots.find((s) => s.id === selectedId) || snapshots[0] || null,
    [snapshots, selectedId]
  );

  const diffLines = useMemo(() => {
    if (!note || !activeSnap) return [];
    const snapText = blocksToPlainLines(activeSnap.blocks);
    const currentText = blocksToPlainLines(note.blocks);
    return computeLineDiff(snapText, currentText);
  }, [note, activeSnap]);

  if (!note) return null;

  const handleCreate = () => {
    const snap: NoteSnapshot = {
      id: generateId('snap'),
      savedAt: new Date().toISOString(),
      label: label.trim() || `Versão ${snapshots.length + 1}`,
      title: note.title,
      summary: note.summary,
      blocks: note.blocks.map((b) => ({ ...b })),
    };
    onSaveSnapshot(snap);
    setSelectedId(snap.id);
    setLabel('');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Snapshots & Diff — ${note.title || 'Capítulo'}`}
      subtitle="Teste reescritas com segurança comparando cada versão com o texto atual"
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            uiSize="sm"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Nome do snapshot (ex.: Antes da revisão do final)..."
            className="flex-1 min-w-[200px]"
          />
          <Button variant="primary" size="sm" onClick={handleCreate}>
            <Camera className="w-3.5 h-3.5" />
            <span>Criar Snapshot</span>
          </Button>
        </div>

        {snapshots.length === 0 ? (
          <div className="py-8 text-center text-xs text-[var(--text-secondary)] border border-dashed border-[var(--border-subtle)] rounded-xl">
            Nenhum snapshot salvo para este capítulo ainda.
          </div>
        ) : (
          <div className="grid md:grid-cols-[230px_1fr] gap-3 min-h-[300px]">
            <div className="space-y-1.5 max-h-[360px] overflow-y-auto odira-scroll pr-1">
              {snapshots.map((snap) => {
                const selected = activeSnap?.id === snap.id;
                return (
                  <div
                    key={snap.id}
                    onClick={() => setSelectedId(snap.id)}
                    className={`p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                      selected
                        ? 'border-[var(--accent-primary)] bg-[var(--cg-accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-app)]/50 hover:border-[var(--accent-primary)]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-[var(--text-primary)] truncate">
                        {snap.label}
                      </span>
                      <IconButton
                        label="Excluir snapshot"
                        size="xs"
                        variant="ghost"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteSnapshot(snap.id);
                        }}
                      >
                        <Trash2 className="w-3 h-3 text-rose-400" />
                      </IconButton>
                    </div>
                    <div className="text-[10px] text-[var(--text-secondary)] font-mono tabular-nums mt-0.5">
                      {new Date(snap.savedAt).toLocaleString('pt-BR')}
                    </div>
                  </div>
                );
              })}
            </div>

            {activeSnap && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]/50 flex flex-col overflow-hidden">
                <div className="px-3 py-2 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 bg-[var(--bg-surface)]">
                  <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    Comparando: {activeSnap.label} → Atual
                  </span>
                  <Button
                    size="xs"
                    variant="accent-soft"
                    onClick={() => {
                      onRestoreSnapshot(activeSnap);
                      onClose();
                    }}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Restaurar esta versão</span>
                  </Button>
                </div>
                <div className="flex-1 max-h-[320px] overflow-y-auto p-3 font-mono text-[11px] space-y-0.5 odira-scroll">
                  {diffLines.map((line, idx) => (
                    <div
                      key={idx}
                      className={`px-2 py-0.5 rounded whitespace-pre-wrap break-words ${
                        line.kind === 'added'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : line.kind === 'removed'
                            ? 'bg-rose-500/15 text-rose-300 line-through'
                            : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      <span className="inline-block w-4 select-none opacity-70">
                        {line.kind === 'added' ? '+' : line.kind === 'removed' ? '-' : ' '}
                      </span>
                      {line.text || ' '}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
