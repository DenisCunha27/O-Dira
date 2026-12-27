import { useMemo, useRef, useState, type ChangeEvent, type ClipboardEvent } from 'react';
import {
  AlignLeft,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Clock,
  Crown,
  Flame,
  Gem,
  ImagePlus,
  Link2,
  List,
  MapPin,
  Orbit,
  Plus,
  Shield,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  TimelineEra,
  TimelineEvent,
  UniverseCustomCategory,
  VaultNote,
  WorldEntity,
  WorldEntityBlock,
  WorldEntityBlockKind,
  WorldEntityStateMilestone,
} from '../../core/types/vault';
import {
  getAllCategories,
  getCategoryMeta,
  type UnifiedBacklink,
} from '../../core/entities/entityRegistry';
import { generateId } from '../../shared/utils/vaultLogic';
import { AccessibleTooltip, Button, IconButton, Input, Select, Textarea, UiBadge } from '../ui';
import { EntityCategoryIcon } from './EntityCard';

export interface EntityFormProps {
  entity: WorldEntity;
  allEntities: WorldEntity[];
  customCategories?: UniverseCustomCategory[];
  excludedTypes?: string[];
  hideHeader?: boolean;
  eras?: TimelineEra[];
  events?: TimelineEvent[];
  chapters?: VaultNote[];
  backlinks?: UnifiedBacklink[];
  onChange: (next: WorldEntity) => void;
  onDelete?: (entityId: string) => void;
  onOpenDossier?: () => void;
  onNavigateBacklink?: (link: UnifiedBacklink) => void;
  onSelectEntity?: (entityId: string) => void;
  onNotify?: (msg: string) => void;
}

const COSMIC_ASPECT_SLOTS = [
  { key: 'Domínios', icon: Sparkles, accent: '#C084FC', placeholder: 'Ex.: Tempo, Marés, Entropia' },
  { key: 'Plano / Morada', icon: MapPin, accent: '#10B981', placeholder: 'Ex.: Éter Superior, Abismo' },
  { key: 'Culto / Ordem', icon: Shield, accent: '#3B82F6', placeholder: 'Ex.: Vigias do Eclipse' },
  { key: 'Símbolo / Relíquia', icon: Gem, accent: '#06B6D4', placeholder: 'Ex.: Astrolábio Partido' },
  { key: 'Lei / Poder Regido', icon: Flame, accent: '#F59E0B', placeholder: 'Ex.: Gravidade, Juramentos' },
  { key: 'Epíteto / Título', icon: Crown, accent: '#EC4899', placeholder: 'Ex.: O Tecelão Silencioso' },
] as const;

export function EntityForm({
  entity,
  allEntities,
  customCategories,
  excludedTypes,
  hideHeader = false,
  eras = [],
  events = [],
  chapters = [],
  backlinks = [],
  onChange,
  onDelete,
  onOpenDossier,
  onNavigateBacklink,
  onSelectEntity,
  onNotify,
}: EntityFormProps) {
  const portraitInputRef = useRef<HTMLInputElement>(null);
  const [aliasInput, setAliasInput] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [newStateLabel, setNewStateLabel] = useState('');
  const [newStateStatus, setNewStateStatus] = useState('');
  const [newStateLocation, setNewStateLocation] = useState('');
  const [newStateEraId, setNewStateEraId] = useState(eras[0]?.id || '');
  const [newStateEventId, setNewStateEventId] = useState('');
  const [newStateChapterId, setNewStateChapterId] = useState('');

  const categories = getAllCategories(customCategories).filter(
    (c) => !excludedTypes?.includes(c.id)
  );
  const activeCat = getCategoryMeta(entity.type, customCategories);
  const isCosmicEntity = entity.type === 'entidade';
  const cosmicTier = Math.max(1, Math.min(5, Number(entity.fields?.cosmicTier || 5)));

  const patchEntity = (patch: Partial<WorldEntity>) => {
    onChange({
      ...entity,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  };

  // Read/write quick visual aspect values synced with the first `attributes` block (for Entidade)
  const cosmicAspectMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const blk of entity.blocks) {
      if (blk.kind === 'attributes') {
        for (const it of blk.items) {
          map.set(it.key.trim().toLowerCase(), it.value);
        }
      }
    }
    return map;
  }, [entity.blocks]);

  const setCosmicAspect = (labelKey: string, value: string) => {
    const lower = labelKey.toLowerCase();
    const attrBlockIdx = entity.blocks.findIndex((b) => b.kind === 'attributes');
    if (attrBlockIdx < 0) {
      patchEntity({
        blocks: [
          {
            id: generateId('blk'),
            kind: 'attributes',
            title: 'Aspecto & Domínio Cósmico',
            items: [{ id: generateId('attr'), key: labelKey, value }],
          },
          ...entity.blocks,
        ],
      });
      return;
    }

    const nextBlocks = entity.blocks.map((blk, idx) => {
      if (idx !== attrBlockIdx || blk.kind !== 'attributes') return blk;
      const found = blk.items.some((it) => it.key.trim().toLowerCase() === lower);
      return {
        ...blk,
        items: found
          ? blk.items.map((it) =>
              it.key.trim().toLowerCase() === lower ? { ...it, value } : it
            )
          : [...blk.items, { id: generateId('attr'), key: labelKey, value }],
      };
    });
    patchEntity({ blocks: nextBlocks });
  };

  const handlePortraitUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        patchEntity({ portrait: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const addAlias = () => {
    const clean = aliasInput.trim();
    if (!clean || entity.aliases.includes(clean)) return;
    patchEntity({ aliases: [...entity.aliases, clean] });
    setAliasInput('');
  };

  const addTag = () => {
    const clean = tagInput.trim().replace(/^#/, '');
    if (!clean || entity.tags.includes(clean)) return;
    patchEntity({ tags: [...entity.tags, clean] });
    setTagInput('');
  };

  const addBlock = (kind: WorldEntityBlockKind) => {
    let created: WorldEntityBlock;
    if (kind === 'attributes') {
      created = {
        id: generateId('blk'),
        kind: 'attributes',
        title: 'Atributos',
        items: [{ id: generateId('attr'), key: 'Característica', value: '' }],
      };
    } else if (kind === 'toggle') {
      created = {
        id: generateId('blk'),
        kind: 'toggle',
        title: 'Seção Expansível / Segredos',
        collapsed: false,
        content: '',
      };
    } else if (kind === 'gallery') {
      created = {
        id: generateId('blk'),
        kind: 'gallery',
        title: 'Galeria (Ctrl+V ou upload)',
        images: [],
      };
    } else if (kind === 'links') {
      created = {
        id: generateId('blk'),
        kind: 'links',
        title: 'Vínculos entre Fichas',
        links: [],
      };
    } else {
      created = {
        id: generateId('blk'),
        kind: 'text',
        title: 'Texto Livre',
        content: '',
      };
    }
    patchEntity({ blocks: [...entity.blocks, created] });
  };

  const updateBlock = (blockId: string, updater: (blk: WorldEntityBlock) => WorldEntityBlock) => {
    patchEntity({
      blocks: entity.blocks.map((b) => (b.id === blockId ? updater(b) : b)),
    });
  };

  const removeBlock = (blockId: string) => {
    patchEntity({ blocks: entity.blocks.filter((b) => b.id !== blockId) });
  };

  const handleGalleryPaste = (blockId: string, e: ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((it) => it.type.startsWith('image/'));
    if (!imgItem) return;
    const file = imgItem.getAsFile();
    if (!file) return;
    e.preventDefault();
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const dataUrl = reader.result;
        updateBlock(blockId, (b) =>
          b.kind === 'gallery'
            ? {
                ...b,
                images: [
                  ...b.images,
                  { id: generateId('img'), url: dataUrl, caption: 'Imagem colada' },
                ],
              }
            : b
        );
        onNotify?.('Imagem colada na galeria da ficha!');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGalleryUpload = (blockId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const dataUrl = reader.result;
        updateBlock(blockId, (b) =>
          b.kind === 'gallery'
            ? {
                ...b,
                images: [
                  ...b.images,
                  { id: generateId('img'), url: dataUrl, caption: file.name },
                ],
              }
            : b
        );
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const addStateMilestone = () => {
    if (!newStateLabel.trim() && !newStateStatus.trim() && !newStateLocation.trim()) return;
    const milestone: WorldEntityStateMilestone = {
      id: generateId('st'),
      label: newStateLabel.trim() || 'Marco Temporal',
      eraId: newStateEraId || undefined,
      eventId: newStateEventId || undefined,
      chapterId: newStateChapterId || undefined,
      status: newStateStatus.trim() || undefined,
      location: newStateLocation.trim() || undefined,
      order: entity.states.length + 1,
    };
    patchEntity({ states: [...entity.states, milestone] });
    setNewStateLabel('');
    setNewStateStatus('');
    setNewStateLocation('');
  };

  return (
    <div className="space-y-5">
      {/* Editorial Hero Card (classic wb-surface-card aesthetic + cosmic aura for Entidade) */}
      {!hideHeader && (
      <div
        className="wb-surface-card rounded-2xl border p-5 space-y-4 relative overflow-hidden shadow-[var(--surface-top-highlight)]"
        style={{
          borderColor: isCosmicEntity
            ? `color-mix(in srgb, ${activeCat.accent} 45%, var(--wb-border-hairline))`
            : 'var(--wb-border-hairline)',
          background: isCosmicEntity
            ? `radial-gradient(circle at 12% 10%, color-mix(in srgb, ${activeCat.accent} 22%, transparent), transparent 58%), var(--bg-surface)`
            : `radial-gradient(circle at 10% 0%, color-mix(in srgb, ${activeCat.accent} 10%, transparent), transparent 50%), var(--bg-surface)`,
        }}
      >
        <div className="flex flex-col sm:flex-row gap-4 items-start">
          <div className="relative group shrink-0">
            <input
              ref={portraitInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePortraitUpload}
            />
            <AccessibleTooltip content="Enviar retrato ou símbolo visual" side="bottom">
              <button
                type="button"
                onClick={() => portraitInputRef.current?.click()}
                aria-label="Alterar imagem da ficha"
                style={{
                  borderColor: `color-mix(in srgb, ${activeCat.accent} 50%, var(--border-subtle))`,
                  color: activeCat.accent,
                }}
                className={`${
                  isCosmicEntity ? 'w-24 h-24 rounded-2xl' : 'w-20 h-20 rounded-xl'
                } border bg-[var(--bg-surface-elevated)] overflow-hidden flex items-center justify-center cursor-pointer transition-transform hover:scale-[1.02]`}
              >
                {entity.portrait ? (
                  <img src={entity.portrait} alt={entity.name} className="w-full h-full object-cover" />
                ) : (
                  <EntityCategoryIcon type={entity.type} className={isCosmicEntity ? 'w-9 h-9' : 'w-6 h-6'} />
                )}
              </button>
            </AccessibleTooltip>
            {entity.portrait && (
              <button
                type="button"
                onClick={() => patchEntity({ portrait: undefined })}
                aria-label="Remover imagem"
                className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex-1 min-w-0 w-full space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={entity.name}
                onChange={(e) => patchEntity({ name: e.target.value })}
                placeholder={isCosmicEntity ? 'Nome da Deidade / Entidade Cósmica...' : 'Nome da ficha...'}
                className="flex-1 min-w-[180px] font-editorial font-semibold text-base"
              />
              <Select
                uiSize="md"
                value={entity.type}
                onChange={(e) => patchEntity({ type: e.target.value })}
                wrapperClassName="w-40"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </Select>
              <Input
                value={entity.status || ''}
                onChange={(e) => patchEntity({ status: e.target.value })}
                placeholder={isCosmicEntity ? 'Estado (Imortal, Adormecido...)' : 'Status'}
                className="w-36"
              />
              {onOpenDossier && (
                <IconButton
                  label="Modo Dossiê (leitura editorial)"
                  variant="accent-soft"
                  size="md"
                  onClick={onOpenDossier}
                >
                  <BookOpen className="w-4 h-4" />
                </IconButton>
              )}
              {onDelete && (
                <IconButton
                  label="Excluir ficha"
                  variant="danger"
                  size="md"
                  onClick={() => onDelete(entity.id)}
                >
                  <Trash2 className="w-4 h-4" />
                </IconButton>
              )}
            </div>

            {isCosmicEntity && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: activeCat.accent }}>
                  <Orbit className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Escala Cósmica</span>
                </div>
                <div className="flex items-center gap-1" role="group" aria-label="Escala cósmica de 1 a 5">
                  {[1, 2, 3, 4, 5].map((lvl) => (
                    <AccessibleTooltip key={lvl} content={`Nível cósmico ${lvl}/5`} side="top">
                      <button
                        type="button"
                        aria-label={`Definir escala cósmica ${lvl} de 5`}
                        aria-pressed={lvl <= cosmicTier}
                        onClick={() =>
                          patchEntity({
                            fields: { ...(entity.fields || {}), cosmicTier: String(lvl) },
                          })
                        }
                        className="w-7 h-7 rounded-lg flex items-center justify-center border transition-transform hover:scale-105 cursor-pointer"
                        style={{
                          backgroundColor:
                            lvl <= cosmicTier
                              ? `color-mix(in srgb, ${activeCat.accent} 24%, var(--bg-surface))`
                              : 'var(--bg-app)',
                          borderColor:
                            lvl <= cosmicTier
                              ? `color-mix(in srgb, ${activeCat.accent} 60%, transparent)`
                              : 'var(--border-subtle)',
                          color: lvl <= cosmicTier ? activeCat.accent : 'var(--text-secondary)',
                        }}
                      >
                        <Orbit className="w-3.5 h-3.5" />
                      </button>
                    </AccessibleTooltip>
                  ))}
                </div>
              </div>
            )}

            <Textarea
              rows={2}
              value={entity.summary}
              onChange={(e) => patchEntity({ summary: e.target.value })}
              placeholder={
                isCosmicEntity
                  ? 'Essência, presença e papel desta entidade no cosmos...'
                  : 'Resumo curto (aparece nos popovers @Menção, pins no mapa e cards)...'
              }
            />

            {/* Apelidos & Tags */}
            <div className="grid sm:grid-cols-2 gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <Input
                    uiSize="xs"
                    value={aliasInput}
                    onChange={(e) => setAliasInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addAlias();
                      }
                    }}
                    placeholder="Apelido / outro nome (@)..."
                  />
                  <IconButton label="Adicionar apelido" size="xs" variant="secondary" onClick={addAlias}>
                    <Plus className="w-3 h-3" />
                  </IconButton>
                </div>
                {entity.aliases.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {entity.aliases.map((al) => (
                      <UiBadge key={al} tone="accent" className="gap-1">
                        <span>{al}</span>
                        <button
                          type="button"
                          onClick={() =>
                            patchEntity({ aliases: entity.aliases.filter((x) => x !== al) })
                          }
                          aria-label={`Remover apelido ${al}`}
                          className="cursor-pointer hover:opacity-75"
                        >
                          ×
                        </button>
                      </UiBadge>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <Input
                    uiSize="xs"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addTag();
                      }
                    }}
                    placeholder="#tag..."
                  />
                  <IconButton label="Adicionar tag" size="xs" variant="secondary" onClick={addTag}>
                    <Plus className="w-3 h-3" />
                  </IconButton>
                </div>
                {entity.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {entity.tags.map((tg) => (
                      <UiBadge key={tg} tone="neutral" className="gap-1">
                        <span>#{tg}</span>
                        <button
                          type="button"
                          onClick={() =>
                            patchEntity({ tags: entity.tags.filter((x) => x !== tg) })
                          }
                          aria-label={`Remover tag ${tg}`}
                          className="cursor-pointer hover:opacity-75"
                        >
                          ×
                        </button>
                      </UiBadge>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Visual Aspect Grid uniting Domain + Location + Faction + Artifact + Rule for Entidade */}
        {isCosmicEntity && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2 border-t border-[var(--border-subtle)]/70">
            {COSMIC_ASPECT_SLOTS.map(({ key, icon: AspectIcon, accent, placeholder }) => {
              const val = cosmicAspectMap.get(key.toLowerCase()) || '';
              return (
                <div
                  key={key}
                  className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]/55 flex items-start gap-2"
                >
                  <div
                    className="w-7 h-7 rounded-lg shrink-0 flex items-center justify-center mt-0.5"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${accent} 16%, transparent)`,
                      color: accent,
                    }}
                  >
                    <AspectIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] block">
                      {key}
                    </span>
                    <input
                      type="text"
                      value={val}
                      onChange={(e) => setCosmicAspect(key, e.target.value)}
                      placeholder={placeholder}
                      aria-label={key}
                      className="w-full bg-transparent text-xs font-medium text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 focus:outline-none"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      )}

      {/* Modular JSON Blocks Toolbar (Icon-First with ARIA) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] font-mono tabular-nums">
            Blocos ({entity.blocks.length})
          </span>
          <div className="flex items-center gap-1">
            <IconButton label="Adicionar bloco de texto" size="sm" variant="secondary" onClick={() => addBlock('text')}>
              <AlignLeft className="w-[15px] h-[15px]" strokeWidth={1.75} />
            </IconButton>
            <IconButton label="Adicionar atributos chave-valor" size="sm" variant="secondary" onClick={() => addBlock('attributes')}>
              <List className="w-[15px] h-[15px]" strokeWidth={1.75} />
            </IconButton>
            <IconButton label="Adicionar seção expansível (toggle)" size="sm" variant="secondary" onClick={() => addBlock('toggle')}>
              <ChevronDown className="w-[15px] h-[15px]" strokeWidth={1.75} />
            </IconButton>
            <IconButton label="Adicionar galeria visual (Ctrl+V)" size="sm" variant="secondary" onClick={() => addBlock('gallery')}>
              <ImagePlus className="w-[15px] h-[15px]" strokeWidth={1.75} />
            </IconButton>
            <IconButton label="Adicionar vínculos entre fichas" size="sm" variant="secondary" onClick={() => addBlock('links')}>
              <Link2 className="w-[15px] h-[15px]" strokeWidth={1.75} />
            </IconButton>
          </div>
        </div>

        {entity.blocks.map((blk) => (
          <div
            key={blk.id}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2.5"
            onPaste={blk.kind === 'gallery' ? (e) => handleGalleryPaste(blk.id, e) : undefined}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-1 min-w-0">
                {blk.kind === 'toggle' && (
                  <button
                    type="button"
                    aria-label={blk.collapsed ? 'Expandir bloco' : 'Recolher bloco'}
                    onClick={() =>
                      updateBlock(blk.id, (b) =>
                        b.kind === 'toggle' ? { ...b, collapsed: !b.collapsed } : b
                      )
                    }
                    className="p-0.5 rounded hover:bg-[var(--hover-tint)] cursor-pointer"
                  >
                    {blk.collapsed ? (
                      <ChevronRight className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
                <input
                  type="text"
                  value={blk.title}
                  onChange={(e) =>
                    updateBlock(blk.id, (b) => ({ ...b, title: e.target.value }))
                  }
                  className="bg-transparent text-xs font-semibold text-[var(--text-primary)] focus:outline-none w-full"
                />
              </div>
              <IconButton
                label="Remover bloco"
                size="xs"
                variant="ghost"
                onClick={() => removeBlock(blk.id)}
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-400" />
              </IconButton>
            </div>

            {blk.kind === 'text' && (
              <Textarea
                rows={4}
                value={blk.content}
                onChange={(e) =>
                  updateBlock(blk.id, (b) =>
                    b.kind === 'text' ? { ...b, content: e.target.value } : b
                  )
                }
                placeholder="Escreva livremente..."
              />
            )}

            {blk.kind === 'toggle' && !blk.collapsed && (
              <Textarea
                rows={3}
                value={blk.content}
                onChange={(e) =>
                  updateBlock(blk.id, (b) =>
                    b.kind === 'toggle' ? { ...b, content: e.target.value } : b
                  )
                }
                placeholder="Segredos, spoilers, notas ocultas..."
              />
            )}

            {blk.kind === 'attributes' && (
              <div className="space-y-1.5">
                {blk.items.map((item) => (
                  <div key={item.id} className="grid grid-cols-[1fr_1.4fr_auto] gap-1.5">
                    <Input
                      uiSize="xs"
                      value={item.key}
                      onChange={(e) =>
                        updateBlock(blk.id, (b) =>
                          b.kind === 'attributes'
                            ? {
                                ...b,
                                items: b.items.map((it) =>
                                  it.id === item.id ? { ...it, key: e.target.value } : it
                                ),
                              }
                            : b
                        )
                      }
                      placeholder="Atributo"
                    />
                    <Input
                      uiSize="xs"
                      value={item.value}
                      onChange={(e) =>
                        updateBlock(blk.id, (b) =>
                          b.kind === 'attributes'
                            ? {
                                ...b,
                                items: b.items.map((it) =>
                                  it.id === item.id ? { ...it, value: e.target.value } : it
                                ),
                              }
                            : b
                        )
                      }
                      placeholder="Valor"
                    />
                    <IconButton
                      label="Remover linha"
                      size="xs"
                      variant="ghost"
                      onClick={() =>
                        updateBlock(blk.id, (b) =>
                          b.kind === 'attributes'
                            ? { ...b, items: b.items.filter((it) => it.id !== item.id) }
                            : b
                        )
                      }
                    >
                      <X className="w-3 h-3" />
                    </IconButton>
                  </div>
                ))}
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() =>
                    updateBlock(blk.id, (b) =>
                      b.kind === 'attributes'
                        ? {
                            ...b,
                            items: [
                              ...b.items,
                              { id: generateId('attr'), key: '', value: '' },
                            ],
                          }
                        : b
                    )
                  }
                >
                  <Plus className="w-3 h-3" />
                  <span>Campo</span>
                </Button>
              </div>
            )}

            {blk.kind === 'gallery' && (
              <div className="space-y-2.5">
                {blk.images.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {blk.images.map((img) => (
                      <div
                        key={img.id}
                        className="relative group rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-app)]"
                      >
                        <img
                          src={img.url}
                          alt={img.caption || entity.name}
                          className="w-full h-32 object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateBlock(blk.id, (b) =>
                              b.kind === 'gallery'
                                ? { ...b, images: b.images.filter((i) => i.id !== img.id) }
                                : b
                            )
                          }
                          aria-label="Remover imagem"
                          className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div
                  tabIndex={0}
                  className="p-2.5 rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--bg-app)]/50 flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)] focus:outline-none focus:border-[var(--accent-primary)]"
                >
                  <span>Cole com Ctrl+V aqui</span>
                  <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer hover:border-[var(--accent-primary)]">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleGalleryUpload(blk.id, e)}
                    />
                  </label>
                </div>
              </div>
            )}

            {blk.kind === 'links' && (
              <div className="space-y-1.5">
                {blk.links.map((lk) => {
                  const target = allEntities.find((e) => e.id === lk.targetEntityId);
                  const targetCat = target ? getCategoryMeta(target.type, customCategories) : null;
                  return (
                    <div key={lk.id} className="flex items-center gap-1.5">
                      <div
                        className="w-7 h-7 rounded-lg shrink-0 border border-[var(--border-subtle)] overflow-hidden flex items-center justify-center"
                        style={
                          targetCat
                            ? {
                                backgroundColor: `color-mix(in srgb, ${targetCat.accent} 16%, var(--bg-app))`,
                                color: targetCat.accent,
                              }
                            : undefined
                        }
                      >
                        {target?.portrait ? (
                          <img src={target.portrait} alt={target.name} className="w-full h-full object-cover" />
                        ) : (
                          <EntityCategoryIcon type={target?.type || 'personagem'} className="w-3.5 h-3.5" />
                        )}
                      </div>
                      <Select
                        uiSize="xs"
                        value={lk.targetEntityId}
                        wrapperClassName="flex-1"
                        onChange={(e) =>
                          updateBlock(blk.id, (b) =>
                            b.kind === 'links'
                              ? {
                                  ...b,
                                  links: b.links.map((x) =>
                                    x.id === lk.id ? { ...x, targetEntityId: e.target.value } : x
                                  ),
                                }
                              : b
                          )
                        }
                      >
                        <option value="">Escolher ficha...</option>
                        {allEntities
                          .filter((e) => e.id !== entity.id)
                          .map((e) => (
                            <option key={e.id} value={e.id}>
                              {e.name}
                            </option>
                          ))}
                      </Select>
                      <Input
                        uiSize="xs"
                        value={lk.relation}
                        onChange={(e) =>
                          updateBlock(blk.id, (b) =>
                            b.kind === 'links'
                              ? {
                                  ...b,
                                  links: b.links.map((x) =>
                                    x.id === lk.id ? { ...x, relation: e.target.value } : x
                                  ),
                                }
                              : b
                          )
                        }
                        placeholder="Relação"
                        className="w-32"
                      />
                      {target && onSelectEntity && (
                        <IconButton
                          label={`Abrir ${target.name}`}
                          size="xs"
                          variant="ghost"
                          onClick={() => onSelectEntity(target.id)}
                        >
                          <ArrowUpRight className="w-3 h-3" />
                        </IconButton>
                      )}
                      <IconButton
                        label="Remover vínculo"
                        size="xs"
                        variant="ghost"
                        onClick={() =>
                          updateBlock(blk.id, (b) =>
                            b.kind === 'links'
                              ? { ...b, links: b.links.filter((x) => x.id !== lk.id) }
                              : b
                          )
                        }
                      >
                        <X className="w-3 h-3" />
                      </IconButton>
                    </div>
                  );
                })}
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() =>
                    updateBlock(blk.id, (b) =>
                      b.kind === 'links'
                        ? {
                            ...b,
                            links: [
                              ...b.links,
                              {
                                id: generateId('rel'),
                                targetEntityId: '',
                                relation: isCosmicEntity ? 'Avatar / Culto' : 'Aliado',
                              },
                            ],
                          }
                        : b
                    )
                  }
                >
                  <Plus className="w-3 h-3" />
                  <span>Vínculo</span>
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Marcos de Estado Temporal (Point-in-Time) */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-2.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          <Clock className="w-3.5 h-3.5" />
          <span>Marcos Temporais ({entity.states.length})</span>
        </div>

        {entity.states.length > 0 && (
          <div className="space-y-1.5">
            {entity.states.map((st) => {
              const eraName = eras.find((e) => e.id === st.eraId)?.name;
              const evName = events.find((e) => e.id === st.eventId)?.title;
              const chName = chapters.find((c) => c.id === st.chapterId)?.title;
              return (
                <div
                  key={st.id}
                  className="px-2.5 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)]/50 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-semibold text-[var(--text-primary)] truncate">
                      {st.label}
                      {st.status ? ` · ${st.status}` : ''}
                    </div>
                    <div className="text-[10px] text-[var(--text-secondary)] truncate">
                      {[
                        st.location && `Local: ${st.location}`,
                        eraName && `Era: ${eraName}`,
                        evName && `Evento: ${evName}`,
                        chName && `Cap.: ${chName}`,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Marco livre'}
                    </div>
                  </div>
                  <IconButton
                    label="Remover marco"
                    size="xs"
                    variant="ghost"
                    onClick={() =>
                      patchEntity({ states: entity.states.filter((x) => x.id !== st.id) })
                    }
                  >
                    <X className="w-3 h-3" />
                  </IconButton>
                </div>
              );
            })}
          </div>
        )}

        <div className="grid sm:grid-cols-3 gap-1.5">
          <Input
            uiSize="xs"
            value={newStateLabel}
            onChange={(e) => setNewStateLabel(e.target.value)}
            placeholder="Marco (ex.: Era da Queda)"
          />
          <Input
            uiSize="xs"
            value={newStateStatus}
            onChange={(e) => setNewStateStatus(e.target.value)}
            placeholder="Novo status"
          />
          <Input
            uiSize="xs"
            value={newStateLocation}
            onChange={(e) => setNewStateLocation(e.target.value)}
            placeholder="Localização / Plano"
          />
        </div>
        <div className="grid sm:grid-cols-4 gap-1.5">
          <Select uiSize="xs" value={newStateEraId} onChange={(e) => setNewStateEraId(e.target.value)}>
            <option value="">Era</option>
            {eras.map((er) => (
              <option key={er.id} value={er.id}>
                {er.name}
              </option>
            ))}
          </Select>
          <Select
            uiSize="xs"
            value={newStateEventId}
            onChange={(e) => setNewStateEventId(e.target.value)}
          >
            <option value="">Evento</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </Select>
          <Select
            uiSize="xs"
            value={newStateChapterId}
            onChange={(e) => setNewStateChapterId(e.target.value)}
          >
            <option value="">Capítulo</option>
            {chapters.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.title}
              </option>
            ))}
          </Select>
          <Button size="xs" variant="accent-soft" onClick={addStateMilestone}>
            <Plus className="w-3 h-3" />
            <span>Marco</span>
          </Button>
        </div>
      </div>

      {/* Backlinks Automáticos ("Onde Aparece") */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-2">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Onde Aparece ({backlinks.length})
        </div>
        {backlinks.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            Use <code>@{entity.name}</code> no manuscrito para vincular automaticamente.
          </p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-1.5">
            {backlinks.map((bl) => (
              <button
                key={bl.id}
                type="button"
                onClick={() => onNavigateBacklink?.(bl)}
                className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)]/50 hover:border-[var(--accent-primary)]/60 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    {bl.title}
                  </span>
                  <UiBadge tone="accent" className="h-[18px] text-[10px]">
                    {bl.subtitle}
                  </UiBadge>
                </div>
                {bl.snippet && (
                  <p className="text-[10px] text-[var(--text-secondary)] line-clamp-1 mt-0.5">
                    {bl.snippet}
                  </p>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
