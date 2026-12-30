import { useState, type ReactNode } from 'react';
import {
  BookOpen,
  Edit3,
  Heart,
  Image as ImageIcon,
  Link2,
  MessageCircle,
  Shield,
  Sparkles,
  Star,
  Tag,
  User,
} from 'lucide-react';
import type { CharacterAvatar, VaultNote, WorldBibleEntry } from '../../../../../core/types/vault';
import type { BacklinkMatch } from '../../../../../services/crossModuleService';
import { AccessibleTooltip } from '../../../../../shared/ui';
import { AvatarSvg } from '../../../../visual/modes/novo/tabs/avatar/AvatarSvg';
import { getBibleCategorySchema } from '../bibleSchemas';
import { getRelationColor, renderRelationIcon } from './CharacterRelationsBoard';
import { BRAIN_REGIONS, CharacterBrainSvg, type BrainRegionId } from './CharacterBrainSvg';
import { BODY_REGIONS, CharacterBodyMap, type BodyRegionId } from './CharacterBodyMap';
import { WikiLinkText } from '../WikiLinkText';
import type { TimelineEvent, WorldMap } from '../../../../../core/types/vault';
import type { WorldBuildingTargetKind } from '../worldBuildingWave1Utils';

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

export function CharacterDossierView({
  character,
  avatarUrl,
  linkedAvatar,
  allCharacters = [],
  avatars = [],
  bibleEntries = [],
  events = [],
  maps = [],
  backlinks = [],
  onSelectNote,
  onNavigateTarget,
  onExitDossier,
}: {
  character: VaultNote;
  avatarUrl?: string;
  linkedAvatar?: CharacterAvatar | null;
  allCharacters?: VaultNote[];
  avatars?: CharacterAvatar[];
  bibleEntries?: WorldBibleEntry[];
  events?: TimelineEvent[];
  maps?: WorldMap[];
  backlinks?: BacklinkMatch[];
  onSelectNote?: (noteId: string) => void;
  onNavigateTarget?: (kind: WorldBuildingTargetKind, id: string) => void;
  onExitDossier: () => void;
}) {
  const p = character.characterProfile || {};
  const props = character.properties;
  const [revealedBodyRegion, setRevealedBodyRegion] = useState<BodyRegionId | null>(null);
  const [revealedBrainRegion, setRevealedBrainRegion] = useState<BrainRegionId | null>(null);
  const [brainActivated, setBrainActivated] = useState(false);

  const hiddenSet = new Set(p.dossierConfig?.hiddenSections || []);
  const defaultOrder = [
    'metadata',
    'body',
    'psychology',
    'relations',
    'strength',
    'roleplay',
    'gallery',
    'topics',
    'backlinks',
  ];
  const sectionOrder =
    p.dossierConfig?.sectionOrder && p.dossierConfig.sectionOrder.length > 0
      ? p.dossierConfig.sectionOrder
      : defaultOrder;

  const customPropRows: Array<[string, string]> = Object.entries(props?.custom || {})
    .filter(([, val]) => val !== '' && val !== undefined && val !== null)
    .map(([key, val]) => [key, typeof val === 'boolean' ? (val ? 'Sim' : 'Não') : String(val)]);

  const rawMetaRows: Array<[string, string | undefined]> = [
    ['Nome Completo', p.fullName],
    ['Alcunhas / Epítetos', p.aliases],
    ['Papel / Título', props?.papel],
    ['Linhagem / Facção', props?.linhagem],
    ['Idade', p.age],
    ['Espécie / Origem', [p.species, p.origin].filter(Boolean).join(' · ') || undefined],
    ['Ocupação', p.occupation],
    ['Estado Atual', p.status],
    ['Arquétipo', p.archetype],
    ['MBTI', p.mbti],
    ['Zodíaco / Signo', p.zodiac],
    ['Localização', props?.localizacao],
    ['Era / Ano', [props?.era, props?.ano !== undefined && props?.ano !== null ? String(props.ano) : ''].filter(Boolean).join(' · ') || undefined],
    ...customPropRows,
  ];
  const metaRows = rawMetaRows.filter((pair): pair is [string, string] => Boolean(pair[1]?.trim()));

  const hasPsySection = Boolean(
    p.appearance ||
      p.personality ||
      p.flaw ||
      p.desire ||
      p.fear ||
      p.internalArc ||
      p.externalArc ||
      p.voiceTone
  );
  const hasCombatSection = Boolean(
    p.powerSource ||
      p.powerMagicOrigin ||
      p.powerGeneralCosts ||
      p.combatStyle ||
      p.weaknesses ||
      p.equipment ||
      (p.strengthAttributes && p.strengthAttributes.length > 0) ||
      (p.inventory && p.inventory.length > 0) ||
      (p.abilities && p.abilities.length > 0)
  );
  const hasRoleplaySection = Boolean(
    p.roleplayGreeting || p.roleplayTone || p.roleplayExamples || p.roleplayGuidelines
  );
  const hasRelations = Boolean(p.relations && p.relations.length > 0);
  const hasVisuals = Boolean(p.visualLinks && p.visualLinks.length > 0);
  const topics = (character.characterTopics || []).filter(
    (t) => t.content?.trim() || (t.fields && t.fields.length > 0)
  );

  const renderBodyRegionDetails = (region: BodyRegionId) => {
    const bd = p.bodyDetails;
    const rows: Array<[string, string | undefined]> = [];
    if (region === 'general') {
      rows.push(
        ['Cor de Pele', bd?.general?.skinColor],
        ['Possui membros', bd?.general?.hasLimbs === false ? 'Não / Parcial' : 'Sim'],
        ['Saúde dos membros', bd?.general?.limbHealth],
        ['Cicatrizes', bd?.general?.scars],
        ['Pelos', bd?.general?.bodyHair],
        ['Acessórios', bd?.general?.accessories],
        ['Contexto', bd?.general?.extraContext]
      );
    } else if (region === 'head') {
      rows.push(
        ['Cabelo', bd?.head?.hair],
        ['Olhos', bd?.head?.eyes],
        ['Boca', bd?.head?.mouth],
        ['Nariz', bd?.head?.nose],
        ['Orelhas', bd?.head?.ears],
        ['Piercings', bd?.head?.piercings],
        ['Implicação dos Piercings', bd?.head?.piercingImplications],
        ['Cicatrizes', bd?.head?.scars],
        ['Acessórios', bd?.head?.accessories],
        ['Contexto', bd?.head?.extraContext]
      );
    } else if (region === 'torso') {
      rows.push(
        ['Roupas', bd?.torso?.clothing],
        ['Fisionomia', bd?.torso?.physique],
        ['Altura', bd?.torso?.height],
        ['Peso', bd?.torso?.weight],
        ['Seios / Tórax', bd?.torso?.breasts],
        ['Cicatrizes', bd?.torso?.scars],
        ['Pelos', bd?.torso?.bodyHair],
        ['Acessórios', bd?.torso?.accessories],
        ['Contexto', bd?.torso?.extraContext]
      );
    } else if (region === 'arm') {
      rows.push(
        ['Mão dominante', bd?.arm?.dominantHand],
        ['Dedos', bd?.arm?.fingerCount],
        ['Cor das unhas', bd?.arm?.nailColor],
        ['Saúde', bd?.arm?.limbHealth],
        ['Cicatrizes', bd?.arm?.scars],
        ['Acessórios', bd?.arm?.accessories],
        ['Contexto', bd?.arm?.extraContext]
      );
    } else if (region === 'legs') {
      rows.push(
        ['Sapatos', bd?.legs?.shoes],
        ['Calças', bd?.legs?.pants],
        ['Roupa íntima', bd?.legs?.underwearPreference],
        ['Órgão genital', bd?.legs?.genitalia],
        ['Saúde', bd?.legs?.limbHealth],
        ['Cicatrizes', bd?.legs?.scars],
        ['Acessórios', bd?.legs?.accessories],
        ['Contexto', bd?.legs?.extraContext]
      );
    }
    const valid = rows.filter((pair): pair is [string, string] => Boolean(pair[1]?.trim()));
    if (valid.length === 0) {
      return (
        <p className="text-xs text-[var(--text-secondary)]">
          Nenhuma característica registrada nesta região.
        </p>
      );
    }
    return (
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        {valid.map(([k, v]) => (
          <div key={k} className="wb-surface-card p-2.5 rounded-xl">
            <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
              {k}
            </dt>
            <dd className="mt-0.5 text-[var(--text-primary)] whitespace-pre-wrap">{v}</dd>
          </div>
        ))}
      </dl>
    );
  };

  const renderSectionById = (secId: string): ReactNode => {
    if (hiddenSet.has(secId)) return null;

    if (secId === 'metadata' && metaRows.length > 0) {
      return (
        <div key="metadata">
          <GeometricSvgDivider />
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {metaRows.map(([k, v]) => (
              <div key={k} className="wb-surface-card p-3 rounded-xl">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  {k}
                </dt>
                <dd className="mt-1 font-medium text-[var(--text-primary)]">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      );
    }

    if (secId === 'body') {
      return (
        <div key="body">
          <GeometricSvgDivider />
          <section className="space-y-3">
            <h2 className="text-[11px] uppercase tracking-[0.12em] font-semibold text-[var(--accent-primary)]">
              Anatomia & Características Físicas (clique no corpo para revelar)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-[minmax(0,260px)_1fr] gap-4 items-start">
              <CharacterBodyMap
                linkedAvatar={linkedAvatar}
                characterName={character.title}
                bodyDetails={p.bodyDetails}
                selectedRegion={revealedBodyRegion}
                onSelectRegion={(reg) => setRevealedBodyRegion(reg)}
              />
              <div className="wb-surface-card rounded-2xl p-4 space-y-2.5">
                {revealedBodyRegion ? (
                  <>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {BODY_REGIONS.find((r) => r.id === revealedBodyRegion)?.label}
                    </div>
                    {renderBodyRegionDetails(revealedBodyRegion)}
                    {revealedBodyRegion === 'general' && p.appearance && (
                      <p className="text-xs text-[var(--text-secondary)] pt-2 border-t border-[var(--wb-border-hairline)] whitespace-pre-wrap">
                        {p.appearance}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-[var(--text-secondary)]">
                    Clique em uma região do corpo ao lado (Cabeça, Torso, Braços, Pernas ou Geral) para revelar as características físicas.
                  </p>
                )}
              </div>
            </div>
          </section>
        </div>
      );
    }

    if (secId === 'psychology') {
      const regionMeta = revealedBrainRegion
        ? BRAIN_REGIONS.find((r) => r.id === revealedBrainRegion)
        : null;
      const regionData = revealedBrainRegion ? p.brainRegions?.[revealedBrainRegion] : undefined;
      return (
        <div key="psychology">
          <GeometricSvgDivider />
          <section className="space-y-3">
            <h2 className="text-[11px] uppercase tracking-[0.12em] font-semibold text-[var(--accent-primary)]">
              Psicologia & Cérebro (clique no cérebro para revelar)
            </h2>
            <CharacterBrainSvg
              selectedRegion={revealedBrainRegion}
              onSelectRegion={(reg) => {
                setRevealedBrainRegion(reg);
                setBrainActivated(true);
              }}
              brainData={p.brainRegions}
            />
            {brainActivated && regionMeta ? (
              <div className="wb-surface-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: regionMeta.color }}
                  />
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    {regionMeta.label}
                  </span>
                </div>
                {regionData &&
                (regionData.summary || regionData.traits || regionData.triggers || regionData.notes) ? (
                  <div className="space-y-2 text-xs text-[var(--text-primary)]">
                    {regionData.summary && <p className="whitespace-pre-wrap">{regionData.summary}</p>}
                    {regionData.traits && (
                      <p>
                        <strong>Traços:</strong> {regionData.traits}
                      </p>
                    )}
                    {regionData.triggers && (
                      <p>
                        <strong>Gatilhos:</strong> {regionData.triggers}
                      </p>
                    )}
                    {regionData.notes && (
                      <p className="text-[var(--text-secondary)] whitespace-pre-wrap">
                        {regionData.notes}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-secondary)]">
                    Sem anotações específicas nesta região cerebral.
                  </p>
                )}

                {hasPsySection && (
                  <div className="pt-3 border-t border-[var(--wb-border-hairline)] space-y-2 text-xs">
                    {p.personality && (
                      <p>
                        <strong>Personalidade:</strong> {p.personality}
                      </p>
                    )}
                    {p.desire && (
                      <p>
                        <strong>Desejo:</strong> {p.desire}
                      </p>
                    )}
                    {p.fear && (
                      <p>
                        <strong>Medo:</strong> {p.fear}
                      </p>
                    )}
                    {p.flaw && (
                      <p>
                        <strong>Falha:</strong> {p.flaw}
                      </p>
                    )}
                    {p.internalArc && (
                      <p>
                        <strong>Arco Interno:</strong> {p.internalArc}
                      </p>
                    )}
                    {p.externalArc && (
                      <p>
                        <strong>Arco Externo:</strong> {p.externalArc}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">
                Clique em uma região do cérebro acima para revelar traços psicológicos, memórias e relações.
              </p>
            )}
          </section>
        </div>
      );
    }

    if (secId === 'relations' && hasRelations && brainActivated) {
      return (
        <div key="relations">
          <GeometricSvgDivider />
          <section className="space-y-3">
            <h2 className="text-[11px] uppercase tracking-[0.12em] font-semibold text-[var(--accent-primary)] flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5" /> Relações & Vínculos
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(p.relations || []).map((rel) => {
                const target = allCharacters.find((c) => c.id === rel.targetNoteId);
                const color = getRelationColor(rel);
                const av = target
                  ? avatars.find((a) => target.avatarId && a.id === target.avatarId) ||
                    avatars.find((a) => a.linkedNoteId === target.id)
                  : undefined;
                const thumb = target?.customAvatarUrl || target?.coverImage || av?.previewDataUrl;

                return (
                  <div
                    key={rel.id}
                    className="wb-surface-card p-3 rounded-xl flex items-start gap-2.5"
                  >
                    <div
                      className="w-10 h-10 rounded-xl overflow-hidden border bg-[var(--bg-surface-elevated)] shrink-0 flex items-center justify-center"
                      style={{ borderColor: color }}
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={target?.title || rel.targetName}
                          className="w-full h-full object-cover"
                        />
                      ) : av ? (
                        <AvatarSvg
                          config={av.config}
                          name={target?.title || rel.targetName}
                          className="w-full h-full"
                        />
                      ) : (
                        <User className="w-4 h-4 text-[var(--text-secondary)]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                          {target?.title || rel.targetName}
                        </span>
                        <span className="font-mono text-[10px] font-bold shrink-0" style={{ color }}>
                          {rel.affinity > 0 ? `+${rel.affinity}` : rel.affinity}
                        </span>
                      </div>
                      <div className="inline-flex items-center gap-1 text-[10px] font-medium" style={{ color }}>
                        {renderRelationIcon(rel.icon, 'w-3 h-3')}
                        <span>{rel.kind}</span>
                      </div>
                      {rel.notes && (
                        <p className="mt-1 text-xs text-[var(--text-secondary)] whitespace-pre-wrap">
                          {rel.notes}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      );
    }

    if (secId === 'strength' && hasCombatSection) {
      return (
        <div key="strength">
          <GeometricSvgDivider />
          <section className="space-y-3">
            <h2 className="text-[11px] uppercase tracking-[0.12em] font-semibold text-[var(--accent-primary)] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Força, Habilidades & Inventário
            </h2>
            {(p.powerSource ||
              p.powerMagicOrigin ||
              p.powerGeneralCosts ||
              p.combatStyle ||
              p.weaknesses ||
              p.equipment) && (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {p.powerSource && (
                  <div className="wb-surface-card p-3 rounded-xl">
                    <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Fonte de Força
                    </dt>
                    <dd className="mt-1 text-[var(--text-primary)]">{p.powerSource}</dd>
                  </div>
                )}
                {p.powerMagicOrigin && (
                  <div className="wb-surface-card p-3 rounded-xl">
                    <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Origem / Magia
                    </dt>
                    <dd className="mt-1 text-[var(--text-primary)]">{p.powerMagicOrigin}</dd>
                  </div>
                )}
                {p.weaknesses && (
                  <div className="wb-surface-card p-3 rounded-xl">
                    <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Fraquezas Gerais
                    </dt>
                    <dd className="mt-1 text-[var(--text-primary)]">{p.weaknesses}</dd>
                  </div>
                )}
                {p.powerGeneralCosts && (
                  <div className="wb-surface-card p-3 rounded-xl">
                    <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Custos Gerais
                    </dt>
                    <dd className="mt-1 text-[var(--text-primary)]">{p.powerGeneralCosts}</dd>
                  </div>
                )}
                {p.combatStyle && (
                  <div className="wb-surface-card p-3 rounded-xl">
                    <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Estilo de Combate
                    </dt>
                    <dd className="mt-1 text-[var(--text-primary)]">{p.combatStyle}</dd>
                  </div>
                )}
                {p.equipment && (
                  <div className="wb-surface-card p-3 rounded-xl">
                    <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Equipamento Principal
                    </dt>
                    <dd className="mt-1 text-[var(--text-primary)]">{p.equipment}</dd>
                  </div>
                )}
              </dl>
            )}
            {p.strengthAttributes && p.strengthAttributes.length > 0 && (
              <dl className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                {p.strengthAttributes
                  .filter((a) => a.label.trim() || a.value.trim())
                  .map((attr) => (
                    <div key={attr.id} className="wb-surface-card p-2.5 rounded-xl">
                      <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                        {attr.label || 'Atributo'}
                      </dt>
                      <dd className="mt-0.5 font-medium text-[var(--text-primary)]">
                        {attr.value || '—'}
                      </dd>
                    </div>
                  ))}
              </dl>
            )}
            {p.inventory && p.inventory.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-[10px] uppercase tracking-[0.12em] font-semibold text-[var(--text-secondary)]">
                  Mochila / Inventário ({p.inventory.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {p.inventory.map((item) => {
                    const linkedEntry = bibleEntries.find((b) => b.id === item.linkedBibleEntryId);
                    return (
                      <div key={item.id} className="wb-surface-card p-3 rounded-xl space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--text-primary)]">
                            {item.name}
                          </span>
                          <span className="text-[10px] text-[var(--text-secondary)]">
                            {[item.category, item.quantity].filter(Boolean).join(' · ')}
                          </span>
                        </div>
                        {item.description && (
                          <p className="text-[11px] text-[var(--text-secondary)] whitespace-pre-wrap">
                            {item.description}
                          </p>
                        )}
                        {linkedEntry && (
                          <button
                            type="button"
                            onClick={() => onNavigateTarget?.('bible', linkedEntry.id)}
                            className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
                          >
                            <BookOpen className="w-3 h-3" />
                            <span>Ver na Bíblia: {linkedEntry.title}</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {p.abilities && p.abilities.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {p.abilities.map((ab) => (
                  <div key={ab.id} className="wb-surface-card p-3.5 rounded-xl space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                        {ab.imageUrl ? (
                          <img
                            src={ab.imageUrl}
                            alt={ab.name}
                            className="w-6 h-6 rounded-md object-cover"
                          />
                        ) : (
                          <Shield className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                        )}
                        {ab.name}
                      </span>
                      <span className="text-[10px] text-[var(--accent-primary)] font-medium">
                        {[ab.category, ab.level].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                    {ab.description && (
                      <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap">
                        {ab.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      );
    }

    if (secId === 'roleplay' && hasRoleplaySection) {
      return (
        <div key="roleplay">
          <GeometricSvgDivider />
          <section className="space-y-3">
            <h2 className="text-[11px] uppercase tracking-[0.12em] font-semibold text-[var(--accent-primary)] flex items-center gap-1.5">
              <MessageCircle className="w-3.5 h-3.5" /> Perfil de Interpretação
            </h2>
            <div className="space-y-2.5 text-xs">
              {p.roleplayGreeting && (
                <div className="wb-surface-card p-3.5 rounded-xl">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)] mb-1">
                    Saudação Inicial
                  </div>
                  <p className="text-[var(--text-primary)] italic whitespace-pre-wrap">
                    {p.roleplayGreeting}
                  </p>
                </div>
              )}
              {p.roleplayTone && (
                <div className="wb-surface-card p-3.5 rounded-xl">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)] mb-1">
                    Tom & Maneirismos
                  </div>
                  <p className="text-[var(--text-primary)] whitespace-pre-wrap">
                    {p.roleplayTone}
                  </p>
                </div>
              )}
              {p.roleplayExamples && (
                <div className="wb-surface-card p-3.5 rounded-xl">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)] mb-1">
                    Exemplos de Diálogo
                  </div>
                  <pre className="font-mono text-[11px] text-[var(--text-primary)] whitespace-pre-wrap">
                    {p.roleplayExamples}
                  </pre>
                </div>
              )}
              {p.roleplayGuidelines && (
                <div className="wb-surface-card p-3.5 rounded-xl">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)] mb-1">
                    Diretrizes & Segredos
                  </div>
                  <p className="text-[var(--text-primary)] whitespace-pre-wrap">
                    {p.roleplayGuidelines}
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>
      );
    }

    if (secId === 'gallery' && hasVisuals) {
      return (
        <div key="gallery">
          <GeometricSvgDivider />
          <section className="space-y-3">
            <h2 className="text-[11px] uppercase tracking-[0.12em] font-semibold text-[var(--accent-primary)] flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5" /> Galeria Visual
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(p.visualLinks || []).map((vis) => {
                const avObj =
                  vis.source === 'avatar'
                    ? avatars.find((a) => a.id === vis.sourceId)
                    : undefined;
                return (
                  <div key={vis.id} className="wb-surface-card rounded-xl overflow-hidden">
                    <div className="aspect-square bg-[var(--bg-surface-elevated)] flex items-center justify-center overflow-hidden">
                      {vis.imageUrl ? (
                        <img src={vis.imageUrl} alt={vis.label} className="w-full h-full object-cover" />
                      ) : avObj ? (
                        <AvatarSvg config={avObj.config} name={vis.label} className="w-full h-full" />
                      ) : (
                        <ImageIcon className="w-6 h-6 text-[var(--text-secondary)] opacity-45" />
                      )}
                    </div>
                    <div className="px-2.5 py-2 text-[11px] font-medium text-[var(--text-primary)] truncate">
                      {vis.label}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      );
    }

    if (secId === 'topics' && topics.length > 0) {
      return (
        <div key="topics">
          <GeometricSvgDivider />
          <section className="space-y-3">
            <h2 className="text-[11px] uppercase tracking-[0.12em] font-semibold text-[var(--accent-primary)]">
              Tópicos Complementares
            </h2>
            {topics.map((topic) => (
              <div key={topic.id} className="wb-surface-card p-4 rounded-xl space-y-2">
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">{topic.title}</h3>
                {topic.content && (
                  <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">
                    {topic.content}
                  </p>
                )}
                {topic.fields && topic.fields.length > 0 && (
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    {topic.fields.map((f) => (
                      <div key={f.id} className="text-xs">
                        <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                          {f.label}
                        </dt>
                        <dd className="mt-0.5 text-[var(--text-primary)] font-medium">{f.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            ))}
          </section>
        </div>
      );
    }

    if (secId === 'backlinks' && backlinks.length > 0) {
      return (
        <div key="backlinks">
          <GeometricSvgDivider />
          <section className="space-y-2.5">
            <h2 className="text-[11px] uppercase tracking-[0.12em] font-semibold text-[var(--accent-primary)] flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5" /> Menções Recebidas ({backlinks.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {backlinks.map((b) => (
                <button
                  key={`${b.noteId}_${b.matchKind}`}
                  type="button"
                  onClick={() => onSelectNote?.(b.noteId)}
                  className="wb-surface-card wb-surface-card-interactive p-3 rounded-xl text-left space-y-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/60"
                >
                  <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    {b.noteTitle || 'Sem título'}
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">{b.snippet}</p>
                </button>
              ))}
            </div>
          </section>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="wb-studio h-full overflow-y-auto px-5 pt-6 pb-24 bg-[var(--bg-app)] odira-scroll">
      <article className="max-w-3xl mx-auto rounded-2xl border border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] p-6 md:p-9 shadow-[var(--surface-top-highlight)] odira-view-enter">
        <div className="flex items-center justify-between gap-3 mb-6 pb-3.5 border-b border-[var(--wb-border-hairline)]">
          <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] font-semibold text-[var(--accent-primary)]">
            <BookOpen className="w-3.5 h-3.5" /> Dossiê Oficial
          </span>
          <AccessibleTooltip content="Sair do modo dossiê e editar ficha" side="bottom">
            <button
              type="button"
              aria-label="Voltar à edição"
              onClick={onExitDossier}
              className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-surface-elevated)] hover:border-[var(--wb-accent-ring)] text-xs font-medium text-[var(--text-primary)] active:scale-[0.97] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/60"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Voltar à Edição</span>
            </button>
          </AccessibleTooltip>
        </div>

        {/* Identity Hero */}
        <div className="flex flex-col sm:flex-row gap-5 items-start">
          <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl border border-[var(--wb-border-hairline)] bg-[var(--bg-surface-elevated)] shadow-sm overflow-hidden shrink-0 flex items-center justify-center">
            {character.customAvatarUrl || avatarUrl || character.coverImage ? (
              <img
                src={character.customAvatarUrl || avatarUrl || character.coverImage}
                alt={character.title}
                className="w-full h-full object-cover"
              />
            ) : linkedAvatar ? (
              <AvatarSvg config={linkedAvatar.config} name={character.title} className="w-full h-full" />
            ) : (
              <User className="w-10 h-10 text-[var(--text-secondary)]" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-editorial font-semibold tracking-tight text-[var(--text-primary)]">
                {character.title || 'Sem nome'}
              </h1>
              {typeof props?.importancia === 'number' && props.importancia > 0 && (
                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[var(--wb-accent-soft)] border border-[var(--wb-accent-ring)] text-[var(--accent-primary)] text-[11px]">
                  {Array.from({ length: props.importancia }).map((_, i) => (
                    <Star key={i} className="w-2.5 h-2.5 fill-current" />
                  ))}
                </span>
              )}
              {character.folderId && (
                <span className="px-2 py-0.5 rounded-full text-[10px] uppercase tracking-[0.1em] bg-[var(--bg-surface-elevated)] border border-[var(--wb-border-hairline)] text-[var(--text-secondary)]">
                  {character.folderId}
                </span>
              )}
            </div>
            {character.summary && (
              <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
                <WikiLinkText
                  text={character.summary}
                  bibleEntries={bibleEntries}
                  notes={allCharacters}
                  events={events}
                  maps={maps}
                  onNavigate={onNavigateTarget}
                />
              </p>
            )}
            {character.supertags?.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {character.supertags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] border border-[var(--wb-accent-ring)]"
                  >
                    <Tag className="w-2.5 h-2.5" /> {t}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Ordered Dossier Sections (respecting Debug config & click-to-reveal on Body/Brain) */}
        {sectionOrder.map((secId) => renderSectionById(secId))}
      </article>
    </div>
  );
}

export function BibleDossierView({
  entry,
  bibleEntries = [],
  notes = [],
  events = [],
  maps = [],
  onNavigateTarget,
  onExitDossier,
}: {
  entry: WorldBibleEntry;
  bibleEntries?: WorldBibleEntry[];
  notes?: VaultNote[];
  events?: TimelineEvent[];
  maps?: WorldMap[];
  onNavigateTarget?: (kind: WorldBuildingTargetKind, id: string) => void;
  onExitDossier: () => void;
}) {
  const validFields = (entry.fields || []).filter((f) => f.label.trim() || f.value.trim());

  return (
    <div className="wb-studio h-full overflow-y-auto px-5 pt-6 pb-24 bg-[var(--bg-app)] odira-scroll">
      <article className="max-w-3xl mx-auto rounded-2xl border border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] p-6 md:p-9 shadow-[var(--surface-top-highlight)] odira-view-enter">
        <div className="flex items-center justify-between gap-3 mb-6 pb-3.5 border-b border-[var(--wb-border-hairline)]">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] font-semibold text-[var(--accent-primary)]">
              <BookOpen className="w-3.5 h-3.5" /> Enciclopédia · {getBibleCategorySchema(entry.category).shortLabel}
            </span>
            {entry.folder && (
              <span className="px-2 py-0.5 rounded-full text-[10px] bg-[var(--bg-surface-elevated)] border border-[var(--wb-border-hairline)] text-[var(--text-secondary)]">
                {entry.folder}
              </span>
            )}
          </div>
          <AccessibleTooltip content="Sair do modo dossiê e editar verbete" side="bottom">
            <button
              type="button"
              aria-label="Voltar à edição"
              onClick={onExitDossier}
              className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-surface-elevated)] hover:border-[var(--wb-accent-ring)] text-xs font-medium text-[var(--text-primary)] active:scale-[0.97] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/60"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Voltar à Edição</span>
            </button>
          </AccessibleTooltip>
        </div>

        {entry.coverImage && (
          <div className="mb-6 rounded-2xl overflow-hidden border border-[var(--wb-border-hairline)] relative">
            <img src={entry.coverImage} alt={entry.title} className="w-full h-48 sm:h-64 object-cover" />
          </div>
        )}

        <h1 className="text-2xl sm:text-3xl font-editorial font-semibold tracking-tight text-[var(--text-primary)]">
          {entry.title}
        </h1>
        {entry.subtitle && (
          <p className="mt-1.5 text-sm italic text-[var(--text-secondary)]">
            {entry.subtitle}
          </p>
        )}
        {entry.summary && (
          <p className="mt-3 text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
            <WikiLinkText
              text={entry.summary}
              bibleEntries={bibleEntries}
              notes={notes}
              events={events}
              maps={maps}
              onNavigate={onNavigateTarget}
            />
          </p>
        )}

        {entry.tags?.length > 0 && (
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {entry.tags.map((t) => (
              <span
                key={t}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] border border-[var(--wb-accent-ring)]"
              >
                <Tag className="w-2.5 h-2.5" /> {t}
              </span>
            ))}
          </div>
        )}

        {validFields.length > 0 && (
          <>
            <GeometricSvgDivider />
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {validFields.map((field) => (
                <div
                  key={field.id}
                  className="wb-surface-card p-3 rounded-xl"
                >
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                    {field.label || 'Campo'}
                  </dt>
                  <dd className="mt-1 font-medium text-[var(--text-primary)] whitespace-pre-wrap">
                    {field.value || '—'}
                  </dd>
                </div>
              ))}
            </dl>
          </>
        )}

        <GeometricSvgDivider />

        <div className="max-w-none text-[15px] leading-[1.85] text-[var(--text-primary)] whitespace-pre-wrap">
          {entry.lore ? (
            <WikiLinkText
              text={entry.lore}
              bibleEntries={bibleEntries}
              notes={notes}
              events={events}
              maps={maps}
              onNavigate={onNavigateTarget}
            />
          ) : (
            'Sem conteúdo registrado nesta entrada.'
          )}
        </div>
      </article>
    </div>
  );
}
