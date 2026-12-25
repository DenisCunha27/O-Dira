import type {
  CharacterProfileData,
  TimelineEvent,
  VaultNote,
  WorldBibleCategory,
  WorldBibleEntry,
  WorldMap,
} from '../../../../core/types/vault';

export type WorldBuildingTargetKind = 'bible' | 'character' | 'note' | 'event' | 'map';

export interface ResolvedWikiLink {
  raw: string;
  targetName: string;
  displayLabel: string;
  resolved: {
    kind: WorldBuildingTargetKind;
    id: string;
    title: string;
  } | null;
}

export interface TextSegment {
  type: 'text' | 'link';
  text: string;
  link?: ResolvedWikiLink;
}

export interface WorldBacklinkItem {
  id: string;
  kind: WorldBuildingTargetKind;
  title: string;
  subtitle: string;
  reason: 'link' | 'vinculo';
}

export interface BibleTemplatePreset {
  id: string;
  label: string;
  category: WorldBibleCategory;
  subtitle: string;
  summary: string;
  tags: string[];
  fields: Record<string, string>;
  lore: string;
}

export interface HealthIssueItem {
  id: string;
  kind: WorldBuildingTargetKind;
  title: string;
  detail: string;
}

export interface UniverseHealthReport {
  score: number;
  totalEntities: number;
  healthyEntities: number;
  missingSummaryBible: HealthIssueItem[];
  orphanBible: HealthIssueItem[];
  missingPortraitChars: HealthIssueItem[];
  incompleteChars: HealthIssueItem[];
  unassignedEvents: HealthIssueItem[];
  emptyMaps: HealthIssueItem[];
}

const normalizeKey = (value: string) => value.trim().toLowerCase();

export function resolveWikiTarget(
  targetName: string,
  context: {
    bibleEntries?: WorldBibleEntry[];
    notes?: VaultNote[];
    events?: TimelineEvent[];
    maps?: WorldMap[];
  }
): ResolvedWikiLink['resolved'] {
  const key = normalizeKey(targetName);
  if (!key) return null;

  const bibleMatch = (context.bibleEntries || []).find(
    (entry) => normalizeKey(entry.title) === key
  );
  if (bibleMatch) {
    return { kind: 'bible', id: bibleMatch.id, title: bibleMatch.title };
  }

  const noteMatch = (context.notes || []).find(
    (note) =>
      normalizeKey(note.title) === key ||
      (note.aliases || []).some((alias) => normalizeKey(alias) === key)
  );
  if (noteMatch) {
    return {
      kind: noteMatch.type === 'personagem' ? 'character' : 'note',
      id: noteMatch.id,
      title: noteMatch.title,
    };
  }

  const eventMatch = (context.events || []).find((ev) => normalizeKey(ev.title) === key);
  if (eventMatch) {
    return { kind: 'event', id: eventMatch.id, title: eventMatch.title };
  }

  const mapMatch = (context.maps || []).find((m) => normalizeKey(m.name) === key);
  if (mapMatch) {
    return { kind: 'map', id: mapMatch.id, title: mapMatch.name };
  }

  return null;
}

export function parseWikiTextSegments(
  input: string,
  context: {
    bibleEntries?: WorldBibleEntry[];
    notes?: VaultNote[];
    events?: TimelineEvent[];
    maps?: WorldMap[];
  }
): TextSegment[] {
  if (!input) return [];
  const regex = /\[\[([^[\]]+)\]\]/g;
  const segments: TextSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', text: input.slice(lastIndex, match.index) });
    }
    const inner = match[1].trim();
    const pipeIdx = inner.indexOf('|');
    const targetName = (pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner).trim();
    const displayLabel = (pipeIdx >= 0 ? inner.slice(pipeIdx + 1) : inner).trim();
    segments.push({
      type: 'link',
      text: match[0],
      link: {
        raw: match[0],
        targetName,
        displayLabel: displayLabel || targetName,
        resolved: resolveWikiTarget(targetName, context),
      },
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({ type: 'text', text: input.slice(lastIndex) });
  }
  return segments;
}

function textMentionsTitle(text: string | undefined, targetTitle: string): boolean {
  if (!text || !targetTitle.trim()) return false;
  const key = normalizeKey(targetTitle);
  const regex = /\[\[([^[\]]+)\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const inner = m[1].trim();
    const pipeIdx = inner.indexOf('|');
    const targetName = normalizeKey(pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner);
    if (targetName === key) return true;
  }
  return false;
}

export function collectBacklinksForBibleEntry(
  target: WorldBibleEntry,
  allBibleEntries: WorldBibleEntry[],
  notes: VaultNote[],
  events: TimelineEvent[]
): WorldBacklinkItem[] {
  const results: WorldBacklinkItem[] = [];
  const seen = new Set<string>();

  for (const entry of allBibleEntries) {
    if (entry.id === target.id) continue;
    const directLink = (entry.linkedEntryIds || []).includes(target.id);
    const wikiMention =
      textMentionsTitle(entry.lore, target.title) ||
      textMentionsTitle(entry.summary, target.title);
    if (directLink || wikiMention) {
      const k = `bible:${entry.id}`;
      if (!seen.has(k)) {
        seen.add(k);
        results.push({
          id: entry.id,
          kind: 'bible',
          title: entry.title,
          subtitle: entry.subtitle || 'Verbete da Bíblia',
          reason: wikiMention ? 'link' : 'vinculo',
        });
      }
    }
  }

  for (const note of notes) {
    const profile = note.characterProfile;
    const blocksText = (note.blocks || []).map((b) => b.content || '').join('\n');
    const charLore = profile
      ? `${profile.personality || ''}\n${profile.desire || ''}\n${profile.internalArc || ''}`
      : '';
    const wikiMention =
      textMentionsTitle(note.summary, target.title) ||
      textMentionsTitle(blocksText, target.title) ||
      textMentionsTitle(charLore, target.title);
    const directLink = (target.linkedNoteIds || []).includes(note.id);
    if (wikiMention || directLink) {
      const kind: WorldBuildingTargetKind = note.type === 'personagem' ? 'character' : 'note';
      const k = `${kind}:${note.id}`;
      if (!seen.has(k)) {
        seen.add(k);
        results.push({
          id: note.id,
          kind,
          title: note.title,
          subtitle:
            note.type === 'personagem'
              ? note.properties.papel || profile?.occupation || 'Personagem'
              : 'Nota vinculada',
          reason: wikiMention ? 'link' : 'vinculo',
        });
      }
    }
  }

  for (const ev of events) {
    if (textMentionsTitle(ev.description, target.title)) {
      const k = `event:${ev.id}`;
      if (!seen.has(k)) {
        seen.add(k);
        results.push({
          id: ev.id,
          kind: 'event',
          title: ev.title,
          subtitle: ev.dateLabel || 'Evento da Cronologia',
          reason: 'link',
        });
      }
    }
  }

  return results;
}

export function collectBacklinksForEvent(
  event: TimelineEvent,
  bibleEntries: WorldBibleEntry[],
  notes: VaultNote[]
): WorldBacklinkItem[] {
  const results: WorldBacklinkItem[] = [];
  const seen = new Set<string>();

  for (const entry of bibleEntries) {
    if (
      textMentionsTitle(entry.lore, event.title) ||
      textMentionsTitle(entry.summary, event.title)
    ) {
      seen.add(`bible:${entry.id}`);
      results.push({
        id: entry.id,
        kind: 'bible',
        title: entry.title,
        subtitle: entry.subtitle || 'Verbete da Bíblia',
        reason: 'link',
      });
    }
  }

  for (const note of notes) {
    const isLinked = (event.linkedNoteIds || []).includes(note.id);
    const blocksText = (note.blocks || []).map((b) => b.content || '').join('\n');
    const mentioned =
      textMentionsTitle(note.summary, event.title) ||
      textMentionsTitle(blocksText, event.title);
    if (isLinked || mentioned) {
      const kind: WorldBuildingTargetKind = note.type === 'personagem' ? 'character' : 'note';
      const key = `${kind}:${note.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({
          id: note.id,
          kind,
          title: note.title,
          subtitle: note.type === 'personagem' ? 'Personagem ligado' : 'Nota ligada',
          reason: mentioned ? 'link' : 'vinculo',
        });
      }
    }
  }

  return results;
}

export const BIBLE_TEMPLATES: BibleTemplatePreset[] = [
  {
    id: 'cidade-portuaria',
    label: 'Cidade Portuária',
    category: 'local',
    subtitle: 'Entreposto comercial e rota marítima',
    summary: 'Porto estratégico marcado por guildas mercantes, contrabando noturno e faróis antigos.',
    tags: ['porto', 'comércio', 'costa'],
    fields: {
      kind: 'Cidade Portuária',
      climate: 'Marítimo temperado com neblina matinal',
      government: 'Conselho dos Armadores',
      economy: 'Especiarias, sal, construção naval e pedágios marítimos',
    },
    lore: 'Fundada sobre recifes antigos, a cidade cresceu em torno do cais principal. Seus distritos altos abrigam mansões de mercadores, enquanto as docas baixas escondem tavernas e mercados clandestinos.',
  },
  {
    id: 'faccao-secreta',
    label: 'Facção Secreta',
    category: 'faccoes',
    subtitle: 'Ordem velada de influência política',
    summary: 'Sociedade discreta que opera nos bastidores por meio de informantes, cifras e pactos.',
    tags: ['ordem', 'intriga', 'segredo'],
    fields: {
      leader: 'Círculo dos Três Selos',
      hierarchy: 'Iniciados, Agentes de Campo e Portadores de Chave',
      doctrine: 'Preservar o equilíbrio mesmo por meios ocultos',
    },
    lore: 'Reconhecidos apenas por um sinal sutil gravado em anéis ou selos de cera, seus membros evitam conflitos abertos e preferem moldar sucessões, tratados e rumores.',
  },
  {
    id: 'sistema-magia',
    label: 'Sistema de Magia',
    category: 'magia',
    subtitle: 'Regra arcana e custo energético',
    summary: 'Disciplina de canalização que exige foco rigoroso e cobra um preço físico ou memorial.',
    tags: ['arcano', 'regra', 'custo'],
    fields: {
      source: 'Ressonância elemental ou memória ancestral',
      cost: 'Exaustão térmica, desgaste sensorial ou perda temporária de lembranças',
      limits: 'Não cria matéria permanente sem âncora física',
    },
    lore: 'Praticantes treinam por anos para estabilizar o fluxo sem sofrer colapso. Quanto maior o efeito desejado, mais nítido precisa ser o catalisador utilizado.',
  },
  {
    id: 'artefato-lendario',
    label: 'Artefato Lendário',
    category: 'artefato',
    subtitle: 'Relíquia antiga de poder singular',
    summary: 'Objeto forjado em era esquecida cuja posse altera o curso de guerras e linhagens.',
    tags: ['relíquia', 'forja', 'lenda'],
    fields: {
      origin: 'Forja da Primeira Era',
      material: 'Liga estelar e âmbar cristalizado',
      effect: 'Amplifica votos, sela rupturas ou desperta memórias antigas',
    },
    lore: 'Passou por mãos de reis e saqueadores ao longo dos séculos. Diz-se que a relíquia escolhe quem consegue suportar seu peso simbólico.',
  },
  {
    id: 'divindade-mito',
    label: 'Divindade / Mito',
    category: 'religioes',
    subtitle: 'Entidade reverenciada e culto popular',
    summary: 'Figura mítica associada a ciclos naturais, juramentos e presságios sazonais.',
    tags: ['mito', 'culto', 'cosmologia'],
    fields: {
      domain: 'Crepúsculo, Travessias e Juramentos',
      symbol: 'Lanterna partida em meio círculo',
      rites: 'Vigílias silenciosas ao anoitecer do solstício',
    },
    lore: 'Mesmo entre povos que divergem nos nomes, os cantos atribuem a esta entidade a guarda das fronteiras entre o mundo desperto e o esquecimento.',
  },
];

export interface CharacterTemplatePreset {
  id: string;
  label: string;
  defaultName: string;
  papel: string;
  summary: string;
  importancia: number;
  profile: Partial<CharacterProfileData>;
}

export const CHARACTER_TEMPLATES: CharacterTemplatePreset[] = [
  {
    id: 'protagonista',
    label: 'Protagonista',
    defaultName: 'Novo Protagonista',
    papel: 'Protagonista',
    summary: 'Figura central em jornada de transformação diante de um conflito inevitável.',
    importancia: 5,
    profile: {
      occupation: 'Protagonista',
      status: 'vivo',
      internalArc: 'Da dúvida inicial à assunção de responsabilidade pelo próprio destino',
      desire: 'Proteger o que resta de seu mundo enquanto descobre a verdade oculta',
      fear: 'Falhar com quem confiou em sua liderança',
    },
  },
  {
    id: 'antagonista',
    label: 'Antagonista',
    defaultName: 'Novo Antagonista',
    papel: 'Antagonista',
    summary: 'Força opositora com convicção própria que desafia os valores do protagonista.',
    importancia: 5,
    profile: {
      occupation: 'Antagonista',
      status: 'vivo',
      externalArc: 'Ascensão implacável até o confronto de ideais',
      desire: 'Reordenar o mundo segundo sua própria visão de justiça ou poder',
      flaw: 'Subestimar laços humanos e alianças inesperadas',
    },
  },
  {
    id: 'mentor',
    label: 'Mentor / Sábio',
    defaultName: 'Novo Mentor',
    papel: 'Mentor',
    summary: 'Guardião de saberes antigos que orienta, provoca e guarda segredos do passado.',
    importancia: 4,
    profile: {
      occupation: 'Mentor',
      status: 'vivo',
      internalArc: 'Transmitir o legado antes de enfrentar as consequências do passado',
      desire: 'Preparar a nova geração para erros que não pôde impedir',
    },
  },
  {
    id: 'aliado',
    label: 'Aliado / Companheiro',
    defaultName: 'Novo Aliado',
    papel: 'Aliado',
    summary: 'Parceiro leal com habilidades complementares e voz própria na narrativa.',
    importancia: 3,
    profile: {
      occupation: 'Aliado',
      status: 'vivo',
      internalArc: 'Construir confiança mútua e encontrar seu lugar na causa',
      combatStyle: 'Tática, reconhecimento ou apoio especializado',
    },
  },
];

export function analyzeUniverseHealth(input: {
  bibleEntries: WorldBibleEntry[];
  notes: VaultNote[];
  events: TimelineEvent[];
  maps: WorldMap[];
}): UniverseHealthReport {
  const { bibleEntries, notes, events, maps } = input;
  const characters = notes.filter((n) => n.type === 'personagem');

  const missingSummaryBible: HealthIssueItem[] = [];
  const orphanBible: HealthIssueItem[] = [];

  for (const entry of bibleEntries) {
    if (!entry.summary?.trim() && !entry.lore?.trim()) {
      missingSummaryBible.push({
        id: entry.id,
        kind: 'bible',
        title: entry.title,
        detail: 'Sem resumo nem lore preenchidos',
      });
    }
    const hasLinks =
      (entry.linkedEntryIds?.length || 0) > 0 ||
      (entry.linkedNoteIds?.length || 0) > 0 ||
      Boolean(entry.locationMeta?.parentLocationId) ||
      Boolean(entry.locationMeta?.linkedMapId);
    if (!hasLinks) {
      orphanBible.push({
        id: entry.id,
        kind: 'bible',
        title: entry.title,
        detail: 'Sem vínculos com outros verbetes, notas ou mapas',
      });
    }
  }

  const missingPortraitChars: HealthIssueItem[] = [];
  const incompleteChars: HealthIssueItem[] = [];

  for (const ch of characters) {
    const profile = ch.characterProfile;
    const hasPortrait = Boolean(ch.customAvatarUrl || ch.coverImage || ch.avatarId);
    if (!hasPortrait) {
      missingPortraitChars.push({
        id: ch.id,
        kind: 'character',
        title: ch.title,
        detail: 'Sem retrato ou avatar vinculado',
      });
    }
    const hasCoreInfo = Boolean(
      ch.summary?.trim() || ch.properties.papel?.trim() || profile?.desire?.trim()
    );
    if (!hasCoreInfo) {
      incompleteChars.push({
        id: ch.id,
        kind: 'character',
        title: ch.title,
        detail: 'Faltam papel, resumo ou motivação',
      });
    }
  }

  const unassignedEvents: HealthIssueItem[] = events
    .filter((ev) => !ev.eraId)
    .map((ev) => ({
      id: ev.id,
      kind: 'event',
      title: ev.title,
      detail: `${ev.dateLabel || 'Sem data'} · Sem Era atribuída`,
    }));

  const emptyMaps: HealthIssueItem[] = maps
    .filter((m) => (m.pins?.length || 0) === 0)
    .map((m) => ({
      id: m.id,
      kind: 'map',
      title: m.name,
      detail: 'Mapa sem pinos cadastrados',
    }));

  const totalEntities = bibleEntries.length + characters.length + events.length + maps.length;
  const impactedIds = new Set<string>([
    ...missingSummaryBible.map((i) => `b:${i.id}`),
    ...orphanBible.map((i) => `b:${i.id}`),
    ...missingPortraitChars.map((i) => `c:${i.id}`),
    ...incompleteChars.map((i) => `c:${i.id}`),
    ...unassignedEvents.map((i) => `e:${i.id}`),
    ...emptyMaps.map((i) => `m:${i.id}`),
  ]);

  const healthyEntities = Math.max(0, totalEntities - impactedIds.size);
  const score =
    totalEntities === 0 ? 100 : Math.round((healthyEntities / totalEntities) * 100);

  return {
    score,
    totalEntities,
    healthyEntities,
    missingSummaryBible,
    orphanBible,
    missingPortraitChars,
    incompleteChars,
    unassignedEvents,
    emptyMaps,
  };
}

export interface WritingMentionMatch {
  noteId: string;
  title: string;
  snippet: string;
  count: number;
}

/**
 * Finds occurrences of an entity (title or aliases) inside non-character writing documents/notes.
 */
export function collectWritingMentions(
  targetTitle: string,
  aliases: string[],
  notes: VaultNote[],
  excludeNoteId?: string
): WritingMentionMatch[] {
  const terms = [targetTitle, ...aliases]
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
  if (terms.length === 0) return [];

  const lowerTerms = terms.map((t) => t.toLowerCase());
  const matches: WritingMentionMatch[] = [];

  for (const doc of notes) {
    if (doc.id === excludeNoteId) continue;
    if (doc.type === 'personagem') continue;

    const fullText = [doc.summary || '', ...(doc.blocks || []).map((b) => b.content || '')]
      .filter(Boolean)
      .join('\n');
    if (!fullText.trim()) continue;
    const lowerText = fullText.toLowerCase();

    let count = 0;
    let firstIdx = -1;
    let matchedLen = 0;

    for (const term of lowerTerms) {
      let pos = lowerText.indexOf(term);
      while (pos !== -1) {
        count += 1;
        if (firstIdx === -1 || pos < firstIdx) {
          firstIdx = pos;
          matchedLen = term.length;
        }
        pos = lowerText.indexOf(term, pos + term.length);
      }
    }

    if (count > 0 && firstIdx !== -1) {
      const start = Math.max(0, firstIdx - 42);
      const end = Math.min(fullText.length, firstIdx + matchedLen + 68);
      const snippet = `${start > 0 ? '…' : ''}${fullText.slice(start, end).replace(/\s+/g, ' ').trim()}${end < fullText.length ? '…' : ''}`;
      matches.push({
        noteId: doc.id,
        title: doc.title || 'Documento sem título',
        snippet,
        count,
      });
    }
  }

  return matches.sort((a, b) => b.count - a.count);
}

/**
 * Picks the adjacent neighbor ID after deleting an item from an ordered list
 * (next item, or previous item if last, or '' if empty) so the editor never
 * drops into an unpinned empty-ID fallback state.
 */
export function resolveNextSelectionAfterDelete<T extends { id: string }>(
  orderedItems: T[],
  deletedId: string
): string {
  const idx = orderedItems.findIndex((item) => item.id === deletedId);
  if (idx < 0) return orderedItems[0]?.id || '';
  const remaining = orderedItems.filter((item) => item.id !== deletedId);
  if (remaining.length === 0) return '';
  return remaining[Math.min(idx, remaining.length - 1)]?.id || '';
}

/**
 * Resolves and pins the active entity ID: if `selectedId` exists in `allEntries`,
 * keeps it pinned (even across alphabetical re-sorts); otherwise falls back to
 * `filtered[0]?.id || ''`.
 */
export function resolvePinnedActiveId<T extends { id: string }>(
  allEntries: T[],
  filtered: T[],
  selectedId: string
): string {
  if (selectedId && allEntries.some((entry) => entry.id === selectedId)) {
    return selectedId;
  }
  return filtered[0]?.id || '';
}

/**
 * Preserves spaces while typing a folder name (`onChange`), only turning completely
 * empty strings into `undefined`. Trimming happens strictly on `onBlur`.
 */
export function normalizeFolderOnChange(raw: string): string | undefined {
  return raw.length > 0 ? raw : undefined;
}

export function normalizeFolderOnBlur(raw?: string): string | undefined {
  const trimmed = (raw || '').trim();
  return trimmed.length > 0 ? trimmed : undefined;
}


