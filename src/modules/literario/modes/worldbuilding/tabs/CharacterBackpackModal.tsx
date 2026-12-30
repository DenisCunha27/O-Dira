import { useState } from 'react';
import { BookOpen, Plus, Trash2, X } from 'lucide-react';
import type { CharacterInventoryItem, WorldBibleEntry } from '../../../../../core/types/vault';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import { AccessibleTooltip, Button } from '../../../../../shared/ui';
import { WbToolbarIconBtn } from '../WorldBuildingPrimitives';

export function BackpackSvgButton({
  itemCount,
  onClick,
}: {
  itemCount: number;
  onClick: () => void;
}) {
  return (
    <AccessibleTooltip content="Abrir Mochila / Inventário da personagem" side="top">
      <button
        type="button"
        onClick={onClick}
        aria-label={`Abrir inventário (${itemCount} itens)`}
        className="group relative inline-flex items-center gap-2.5 px-3.5 py-2 rounded-2xl border border-[var(--wb-border-hairline)] bg-[var(--bg-surface-elevated)] hover:border-[var(--wb-accent-ring)] hover:bg-[var(--wb-accent-soft)]/40 transition-all cursor-pointer active:scale-[0.98]"
      >
        <svg
          viewBox="0 0 48 48"
          className="w-9 h-9 shrink-0 text-[var(--accent-primary)] group-hover:scale-105 transition-transform"
          aria-hidden="true"
        >
          {/* Top handle */}
          <path
            d="M 18 11 C 18 6 30 6 30 11"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          {/* Main pack body */}
          <rect
            x="10"
            y="12"
            width="28"
            height="30"
            rx="8"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="2.2"
          />
          {/* Flap */}
          <path
            d="M 10 21 Q 24 26 38 21"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
          {/* Buckle */}
          <rect
            x="21"
            y="19"
            width="6"
            height="6"
            rx="1.5"
            fill="var(--bg-surface)"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          {/* Front pocket */}
          <rect
            x="15"
            y="29"
            width="18"
            height="9"
            rx="3"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="1.6"
          />
        </svg>
        <div className="text-left">
          <div className="text-xs font-semibold text-[var(--text-primary)]">Mochila</div>
          <div className="text-[10px] text-[var(--text-secondary)]">
            {itemCount === 0
              ? 'Inventário vazio'
              : `${itemCount} ${itemCount === 1 ? 'item' : 'itens'}`}
          </div>
        </div>
      </button>
    </AccessibleTooltip>
  );
}

export function CharacterBackpackModal({
  open,
  characterName,
  items,
  bibleEntries,
  onChangeItems,
  onOpenBibleEntry,
  onClose,
}: {
  open: boolean;
  characterName: string;
  items: CharacterInventoryItem[];
  bibleEntries: WorldBibleEntry[];
  onChangeItems: (next: CharacterInventoryItem[]) => void;
  onOpenBibleEntry?: (entryId: string) => void;
  onClose: () => void;
}) {
  const [newName, setNewName] = useState('');

  if (!open) return null;

  const handleAdd = () => {
    const item: CharacterInventoryItem = {
      id: generateId('inv'),
      name: newName.trim() || 'Novo item',
      quantity: '1',
      category: 'Equipamento',
      description: '',
    };
    onChangeItems([...items, item]);
    setNewName('');
  };

  const updateItem = (id: string, patch: Partial<CharacterInventoryItem>) => {
    onChangeItems(items.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const removeItem = (id: string) => {
    onChangeItems(items.filter((it) => it.id !== id));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Mochila e inventário de ${characterName}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-2xl max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--wb-border-hairline)] flex items-center justify-between gap-2 shrink-0">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Mochila & Inventário — {characterName || 'Personagem'}
            </h3>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Crie itens carregados pela personagem e vincule-os a objetos ou relíquias da Bíblia.
            </p>
          </div>
          <WbToolbarIconBtn label="Fechar mochila" onClick={onClose}>
            <X className="w-4 h-4" />
          </WbToolbarIconBtn>
        </div>

        <div className="p-4 border-b border-[var(--wb-border-hairline)] flex items-center gap-2 shrink-0">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAdd();
              }
            }}
            placeholder="Nome do novo item (ex.: Adaga de Obsidiana)..."
            className="wb-input-tonal flex-1 px-3 py-2 text-xs rounded-xl"
          />
          <Button variant="primary" size="sm" onClick={handleAdd}>
            <Plus className="w-3.5 h-3.5" />
            <span>Adicionar</span>
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto odira-scroll p-4 space-y-3">
          {items.length === 0 ? (
            <div className="text-center py-8 text-xs text-[var(--text-secondary)]">
              Nenhum item na mochila ainda. Adicione o primeiro item acima.
            </div>
          ) : (
            items.map((item) => {
              const linkedEntry = bibleEntries.find((b) => b.id === item.linkedBibleEntryId);
              return (
                <div
                  key={item.id}
                  className="wb-surface-card rounded-2xl p-3.5 space-y-2.5"
                >
                  <div className="flex items-start gap-2">
                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => updateItem(item.id, { name: e.target.value })}
                        placeholder="Nome do item"
                        className="wb-input-tonal px-2.5 py-1.5 text-xs font-semibold rounded-lg"
                      />
                      <input
                        type="text"
                        value={item.category || ''}
                        onChange={(e) => updateItem(item.id, { category: e.target.value })}
                        placeholder="Categoria (Arma, Poção, Relíquia...)"
                        className="wb-input-tonal px-2.5 py-1.5 text-xs rounded-lg"
                      />
                      <input
                        type="text"
                        value={item.quantity || ''}
                        onChange={(e) => updateItem(item.id, { quantity: e.target.value })}
                        placeholder="Qtd (ex.: 1, 3x)"
                        className="wb-input-tonal px-2.5 py-1.5 text-xs rounded-lg"
                      />
                    </div>
                    <WbToolbarIconBtn
                      label={`Remover ${item.name || 'item'}`}
                      variant="danger"
                      onClick={() => removeItem(item.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </WbToolbarIconBtn>
                  </div>

                  <textarea
                    rows={2}
                    value={item.description || ''}
                    onChange={(e) => updateItem(item.id, { description: e.target.value })}
                    placeholder="Aparência, propriedades, uso ou história do item..."
                    className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl resize-y"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex-1 min-w-[200px] flex items-center gap-2">
                      <BookOpen className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                      <select
                        aria-label={`Vincular ${item.name || 'item'} à Bíblia`}
                        value={item.linkedBibleEntryId || ''}
                        onChange={(e) =>
                          updateItem(item.id, {
                            linkedBibleEntryId: e.target.value || undefined,
                          })
                        }
                        className="wb-input-tonal w-full px-2.5 py-1.5 text-[11px] rounded-lg"
                      >
                        <option value="">Sem vínculo com a Bíblia</option>
                        {bibleEntries.map((entry) => (
                          <option key={entry.id} value={entry.id}>
                            {entry.title} ({entry.category})
                          </option>
                        ))}
                      </select>
                    </label>
                    {linkedEntry && onOpenBibleEntry && (
                      <Button
                        variant="secondary"
                        size="xs"
                        onClick={() => {
                          onClose();
                          onOpenBibleEntry(linkedEntry.id);
                        }}
                      >
                        Abrir na Bíblia
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
