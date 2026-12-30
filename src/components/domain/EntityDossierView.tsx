import { useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Brain,
  Clock,
  Crown,
  Edit3,
  Flame,
  Gem,
  Image as ImageIcon,
  Link2,
  MapPin,
  Orbit,
  Shield,
  Sparkles,
  Tag,
  User,
} from 'lucide-react';
import type {
  TimelineEra,
  TimelineEvent,
  UniverseCustomCategory,
  VaultNote,
  WorldEntity,
  WorldEntityBlock,
} from '../../core/types/vault';
import {
  getCategoryMeta,
  type UnifiedBacklink,
} from '../../core/entities/entityRegistry';
import { AccessibleTooltip, UiBadge } from '../ui';
import { EntityCategoryIcon } from './EntityCard';
import { Object3DPreview } from './Object3DPreview';

function GeometricSvgDivider() {
  return (
    <div className="my-6 flex items-center justify-center opacity-55" aria-hidden="true">
      <svg viewBox="0 0 320 16" className="w-64 h-4 text-[var(--accent-primary)]">
        <line x1="0" y1="8" x2="128" y2="8" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" />
        <polygon points="160,2 168,8 160,14 152,8" fill="none" stroke="currentColor" strokeWidth="1.2" />
        <circle cx="142" cy="8" r="2" fill="currentColor" />
        <circle cx="178" cy="8" r="2" fill="currentColor" />
        <line x1="192" y1="8" x2="320" y2="8" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" />
      </svg>
    </div>
  );
}

const COSMIC_ICON_BY_KEY: Record<string, typeof Sparkles> = {
  'domínios': Sparkles,
  'plano / morada': MapPin,
  'culto / ordem': Shield,
  'símbolo / relíquia': Gem,
  'lei / poder regido': Flame,
  'epíteto / título': Crown,
};

export interface EntityDossierViewProps {
  entity: WorldEntity;
  allEntities: WorldEntity[];
  customCategories?: UniverseCustomCategory[];
  eras?: TimelineEra[];
  events?: TimelineEvent[];
  chapters?: VaultNote[];
  backlinks?: UnifiedBacklink[];
  onExitDossier: () => void;
  onSelectEntity?: (entityId: string) => void;
  onNavigateBacklink?: (link: UnifiedBacklink) => void;
}

export function EntityDossierView({
  entity,
  allEntities,
  customCategories,
  eras = [],
  events = [],
  chapters = [],
  backlinks = [],
  onExitDossier,
  onSelectEntity,
  onNavigateBacklink,
}: EntityDossierViewProps) {
  const cat = getCategoryMeta(entity.type, customCategories);
  const isCosmic = entity.type === 'entidade';
  const isCharacterEntity = entity.type === 'personagem';
  const [bodyRevealed, setBodyRevealed] = useState(!isCharacterEntity);
  const [brainRevealed, setBrainRevealed] = useState(!isCharacterEntity);
  const cosmicTier = Math.max(1, Math.min(5, Number(entity.fields?.cosmicTier || 5)));
  const paletteSwatches = [
    entity.fields?.paletteColor,
    entity.fields?.paletteSecondary,
    entity.fields?.paletteAccent,
  ].filter((c): c is string => Boolean(c && c.trim()));

  const attributeBlocks = entity.blocks.filter(
    (b): b is Extract<WorldEntityBlock, { kind: 'attributes' }> => b.kind === 'attributes'
  );
  const galleryBlocks = entity.blocks.filter(
    (b): b is Extract<WorldEntityBlock, { kind: 'gallery' }> =>
      b.kind === 'gallery' && b.images.length > 0
  );
  const textBlocks = entity.blocks.filter(
    (b): b is Extract<WorldEntityBlock, { kind: 'text' | 'toggle' }> =>
      (b.kind === 'text' || b.kind === 'toggle') && b.content.trim().length > 0
  );
  const linkBlocks = entity.blocks.filter(
    (b): b is Extract<WorldEntityBlock, { kind: 'links' }> =>
      b.kind === 'links' && b.links.length > 0
  );

  return (
    <div className="wb-studio h-full overflow-y-auto px-4 sm:px-6 pt-5 pb-20 bg-transparent odira-scroll">
      <article
        className="max-w-3xl mx-auto rounded-2xl border bg-[var(--bg-surface)] p-6 md:p-9 shadow-[var(--surface-top-highlight)] relative overflow-hidden"
        style={{
          borderColor: isCosmic
            ? `color-mix(in srgb, ${cat.accent} 42%, var(--wb-border-hairline))`
            : 'var(--wb-border-hairline)',
        }}
      >
        {isCosmic && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-44"
            style={{
              background: `radial-gradient(ellipse at 20% 0%, color-mix(in srgb, ${cat.accent} 22%, transparent), transparent 70%)`,
            }}
          />
        )}

        {/* Top Dossier Bar */}
        <div className="relative flex items-center justify-between gap-3 mb-6 pb-3.5 border-b border-[var(--wb-border-hairline)]">
          <span
            className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] font-semibold"
            style={{ color: cat.accent }}
          >
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Dossiê Oficial · {cat.label}</span>
          </span>
          <AccessibleTooltip content="Voltar para edição modular da ficha" side="bottom">
            <button
              type="button"
              aria-label="Voltar à edição"
              onClick={onExitDossier}
              className="inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-surface-elevated)] hover:border-[var(--wb-accent-ring)] text-xs font-medium text-[var(--text-primary)] active:scale-[0.97] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/60"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Editar</span>
            </button>
          </AccessibleTooltip>
        </div>

        {/* Hero Identity */}
        <div className="relative flex flex-col sm:flex-row gap-5 items-start">
          <div
            className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl border shadow-sm overflow-hidden shrink-0 flex items-center justify-center"
            style={{
              borderColor: `color-mix(in srgb, ${cat.accent} 45%, var(--wb-border-hairline))`,
              background: isCosmic
                ? `radial-gradient(circle at 30% 25%, color-mix(in srgb, ${cat.accent} 32%, transparent), var(--bg-surface-elevated))`
                : 'var(--bg-surface-elevated)',
              color: cat.accent,
            }}
          >
            {entity.portrait ? (
              <img
                src={entity.portrait}
                alt={entity.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <EntityCategoryIcon type={entity.type} className="w-11 h-11" />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-editorial font-semibold tracking-tight text-[var(--text-primary)]">
                {entity.name || 'Sem nome'}
              </h1>
              {entity.status && (
                <UiBadge tone="accent" className="text-[11px]">
                  {entity.status}
                </UiBadge>
              )}
            </div>

            {isCosmic && (
              <div className="inline-flex items-center gap-1" aria-label={`Escala cósmica ${cosmicTier} de 5`}>
                {[1, 2, 3, 4, 5].map((lvl) => (
                  <Orbit
                    key={lvl}
                    className="w-3.5 h-3.5"
                    style={{
                      color: lvl <= cosmicTier ? cat.accent : 'var(--text-secondary)',
                      opacity: lvl <= cosmicTier ? 1 : 0.25,
                    }}
                    aria-hidden="true"
                  />
                ))}
              </div>
            )}

            {entity.aliases.length > 0 && (
              <p className="text-xs italic text-[var(--text-secondary)]">
                {entity.aliases.join(' · ')}
              </p>
            )}

            {entity.summary && (
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
                {entity.summary}
              </p>
            )}

            {entity.tags.length > 0 && (
              <div className="pt-1 flex flex-wrap gap-1.5">
                {entity.tags.map((tg) => (
                  <span
                    key={tg}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] border border-[var(--wb-accent-ring)]"
                  >
                    <Tag className="w-2.5 h-2.5" aria-hidden="true" />
                    {tg}
                  </span>
                ))}
              </div>
            )}

            {paletteSwatches.length > 0 && (
              <div className="pt-1.5 flex items-center gap-1.5" aria-label="Paleta de cores do verbete">
                {paletteSwatches.map((hex, i) => (
                  <span
                    key={`${hex}-${i}`}
                    className="w-5 h-5 rounded-full border border-[var(--wb-border-hairline)] shadow-sm"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {entity.fields?.model3dUrl && (
          <>
            <GeometricSvgDivider />
            <section className="space-y-2.5">
              <h2 className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[var(--accent-primary)]">
                Modelo 3D Interativo
              </h2>
              <Object3DPreview
                modelUrl={entity.fields.model3dUrl}
                modelName={entity.fields.model3dName}
                accentColor={entity.fields.paletteColor || cat.accent}
              />
            </section>
          </>
        )}

        {/* Character Dossier Gate: Click Body / Brain to reveal characteristics & relations */}
        {isCharacterEntity && (attributeBlocks.length > 0 || linkBlocks.length > 0) && (
          <>
            <GeometricSvgDivider />
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setBodyRevealed((v) => !v)}
                aria-pressed={bodyRevealed}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                  bodyRevealed
                    ? 'bg-[var(--wb-accent-soft)] border-[var(--wb-accent-ring)] text-[var(--accent-primary)]'
                    : 'bg-[var(--bg-surface-elevated)] border-[var(--wb-border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <User className="w-4 h-4" aria-hidden="true" />
                <span>{bodyRevealed ? 'Ocultar Características (Corpo)' : 'Clicar no Corpo · Ver Características'}</span>
              </button>
              <button
                type="button"
                onClick={() => setBrainRevealed((v) => !v)}
                aria-pressed={brainRevealed}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                  brainRevealed
                    ? 'bg-[var(--wb-accent-soft)] border-[var(--wb-accent-ring)] text-[var(--accent-primary)]'
                    : 'bg-[var(--bg-surface-elevated)] border-[var(--wb-border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Brain className="w-4 h-4" aria-hidden="true" />
                <span>{brainRevealed ? 'Ocultar Relações (Cérebro)' : 'Clicar no Cérebro · Ver Relações'}</span>
              </button>
            </div>
          </>
        )}

        {/* Attributes & Cosmic Aspects */}
        {bodyRevealed && attributeBlocks.map((blk) => {
          const filled = blk.items.filter((it) => it.value.trim().length > 0);
          if (filled.length === 0) return null;
          return (
            <div key={blk.id}>
              <GeometricSvgDivider />
              <section className="space-y-3">
                <h2 className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[var(--accent-primary)]">
                  {blk.title}
                </h2>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {filled.map((item) => {
                    const IconComp = isCosmic
                      ? COSMIC_ICON_BY_KEY[item.key.trim().toLowerCase()]
                      : undefined;
                    return (
                      <div key={item.id} className="wb-surface-card p-3 rounded-xl flex items-start gap-2.5">
                        {IconComp && (
                          <span
                            className="w-7 h-7 rounded-lg shrink-0 flex items-center justify-center"
                            style={{
                              backgroundColor: `color-mix(in srgb, ${cat.accent} 16%, transparent)`,
                              color: cat.accent,
                            }}
                          >
                            <IconComp className="w-3.5 h-3.5" aria-hidden="true" />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                            {item.key}
                          </dt>
                          <dd className="mt-0.5 font-medium text-[var(--text-primary)]">
                            {item.value}
                          </dd>
                        </div>
                      </div>
                    );
                  })}
                </dl>
              </section>
            </div>
          );
        })}

        {/* Visual Galleries */}
        {galleryBlocks.map((blk) => (
          <div key={blk.id}>
            <GeometricSvgDivider />
            <section className="space-y-3">
              <h2 className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] font-semibold text-[var(--accent-primary)]">
                <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{blk.title}</span>
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {blk.images.map((img) => (
                  <figure
                    key={img.id}
                    className="rounded-xl overflow-hidden border border-[var(--wb-border-hairline)] bg-[var(--bg-app)]/50"
                  >
                    <img
                      src={img.url}
                      alt={img.caption || entity.name}
                      className="w-full h-36 object-cover"
                    />
                    {img.caption && (
                      <figcaption className="px-2.5 py-1.5 text-[10px] text-[var(--text-secondary)] truncate">
                        {img.caption}
                      </figcaption>
                    )}
                  </figure>
                ))}
              </div>
            </section>
          </div>
        ))}

        {/* Narrative Text & Toggles */}
        {textBlocks.length > 0 && (
          <>
            <GeometricSvgDivider />
            <div className="space-y-5">
              {textBlocks.map((blk) => (
                <section key={blk.id} className="space-y-2">
                  <h2 className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[var(--accent-primary)]">
                    {blk.title}
                  </h2>
                  <p className="text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap">
                    {blk.content}
                  </p>
                </section>
              ))}
            </div>
          </>
        )}

        {/* Linked Entities / Pantheon */}
        {brainRevealed && linkBlocks.map((blk) => (
          <div key={blk.id}>
            <GeometricSvgDivider />
            <section className="space-y-3">
              <h2 className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] font-semibold text-[var(--accent-primary)]">
                <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{blk.title}</span>
              </h2>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {blk.links.map((lk) => {
                  const target = allEntities.find((e) => e.id === lk.targetEntityId);
                  if (!target) return null;
                  const targetCat = getCategoryMeta(target.type, customCategories);
                  return (
                    <button
                      key={lk.id}
                      type="button"
                      onClick={() => onSelectEntity?.(target.id)}
                      className="wb-surface-card p-2.5 rounded-xl flex items-center gap-2.5 text-left hover:border-[var(--wb-accent-ring)] transition-colors cursor-pointer"
                    >
                      <div
                        className="w-9 h-9 rounded-lg shrink-0 overflow-hidden border border-[var(--wb-border-hairline)] flex items-center justify-center"
                        style={{
                          backgroundColor: `color-mix(in srgb, ${targetCat.accent} 16%, var(--bg-app))`,
                          color: targetCat.accent,
                        }}
                      >
                        {target.portrait ? (
                          <img src={target.portrait} alt={target.name} className="w-full h-full object-cover" />
                        ) : (
                          <EntityCategoryIcon type={target.type} className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                          {target.name}
                        </div>
                        <div className="text-[10px] text-[var(--text-secondary)] truncate">
                          {lk.relation} · {targetCat.label}
                        </div>
                      </div>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        ))}

        {/* Point-in-Time Milestones */}
        {entity.states.length > 0 && (
          <>
            <GeometricSvgDivider />
            <section className="space-y-3">
              <h2 className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] font-semibold text-[var(--accent-primary)]">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {entity.type === 'criatura'
                    ? 'Estágios de Vida & Desenvolvimento'
                    : 'Marcos Temporais'}
                </span>
              </h2>
              <ol className="relative border-l border-[var(--wb-border-hairline)] ml-2 space-y-3 pl-4">
                {entity.states.map((st) => {
                  const eraName = eras.find((e) => e.id === st.eraId)?.name;
                  const evName = events.find((e) => e.id === st.eventId)?.title;
                  const chName = chapters.find((c) => c.id === st.chapterId)?.title;
                  return (
                    <li key={st.id} className="relative flex items-start gap-3">
                      <span
                        className="absolute -left-[21px] top-1.5 w-2.5 h-2.5 rounded-full border-2 border-[var(--bg-surface)]"
                        style={{ backgroundColor: cat.accent }}
                      />
                      {st.imageUrl && (
                        <img
                          src={st.imageUrl}
                          alt={st.label}
                          className="w-14 h-14 rounded-lg object-cover border border-[var(--wb-border-hairline)] shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[var(--text-primary)]">
                          {st.label}
                          {st.status ? ` · ${st.status}` : ''}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          {[
                            st.location && `Local: ${st.location}`,
                            eraName && `Era: ${eraName}`,
                            evName && `Evento: ${evName}`,
                            chName && `Cap.: ${chName}`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          </>
        )}

        {/* Backlinks ("Onde Aparece") */}
        {backlinks.length > 0 && (
          <>
            <GeometricSvgDivider />
            <section className="space-y-2.5">
              <h2 className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[var(--accent-primary)]">
                Onde Aparece ({backlinks.length})
              </h2>
              <div className="grid sm:grid-cols-2 gap-2">
                {backlinks.map((bl) => (
                  <button
                    key={bl.id}
                    type="button"
                    onClick={() => onNavigateBacklink?.(bl)}
                    className="wb-surface-card p-2.5 rounded-xl text-left hover:border-[var(--wb-accent-ring)] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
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
            </section>
          </>
        )}
      </article>
    </div>
  );
}
