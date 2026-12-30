import type {
  TimelineEvent,
  UniverseCustomCategory,
  VaultDatabase,
  VaultNote,
  VisualBoardData,
  WorldBibleEntry,
  WorldEntity,
  WorldEntityBlock,
  WorldEntityStateMilestone,
  WorldMap,
} from '../types/vault';
import { generateId } from '../../shared/utils/vaultLogic';

export interface EntityCategoryMeta {
  id: string;
  label: string;
  accent: string;
  builtIn?: boolean;
}

export const BUILTIN_ENTITY_CATEGORIES: EntityCategoryMeta[] = [
  { id: 'personagem', label: 'Personagem', accent: '#F59E0B', builtIn: true },
  { id: 'entidade', label: 'Entidade', accent: '#C084FC', builtIn: true },
  { id: 'local', label: 'Local', accent: '#10B981', builtIn: true },
  { id: 'faccao', label: 'Facção', accent: '#3B82F6', builtIn: true },
  { id: 'item', label: 'Objeto', accent: '#06B6D4', builtIn: true },
  { id: 'regra', label: 'Regra', accent: '#A855F7', builtIn: true },
  { id: 'criatura', label: 'Criatura', accent: '#EF4444', builtIn: true },
  { id: 'cultura', label: 'Cultura', accent: '#EC4899', builtIn: true },
  { id: 'evento', label: 'Evento / Marco', accent: '#F97316', builtIn: true },
];

export type WorldGenreId = 'fantasia' | 'scifi' | 'contemporaneo' | 'misterio';

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type WorldEntityBlockTemplate = DistributiveOmit<WorldEntityBlock, 'id'>;

export interface GenreEntityTemplate {
  id: string;
  genre: WorldGenreId;
  genreLabel: string;
  label: string;
  type: string;
  defaultStatus: string;
  summary: string;
  tags: string[];
  blocks: WorldEntityBlockTemplate[];
}

export const GENRE_TEMPLATES: GenreEntityTemplate[] = [
  {
    id: 'fantasia-entidade',
    genre: 'fantasia',
    genreLabel: 'Fantasia',
    label: 'Deus / Deidade do Panteão',
    type: 'entidade',
    defaultStatus: 'Imortal',
    summary: 'Divindade ou entidade primordial que une domínio cósmico, culto, plano e relíquias.',
    tags: ['deidade', 'panteao', 'cosmico'],
    blocks: [
      {
        kind: 'attributes',
        title: 'Aspecto & Domínio Cósmico',
        items: [
          { id: 'e1', key: 'Epíteto / Título', value: '' },
          { id: 'e2', key: 'Domínios', value: '' },
          { id: 'e3', key: 'Plano / Morada', value: '' },
          { id: 'e4', key: 'Culto / Ordem', value: '' },
          { id: 'e5', key: 'Símbolo / Relíquia', value: '' },
          { id: 'e6', key: 'Lei / Poder Regido', value: '' },
          { id: 'e7', key: 'Natureza / Alinhamento', value: '' },
        ],
      },
      { kind: 'gallery', title: 'Manifestações & Iconografia', images: [] },
      { kind: 'links', title: 'Panteão, Avatares & Vínculos', links: [] },
      { kind: 'text', title: 'Mitos, Dogmas & Origem', content: '' },
      { kind: 'toggle', title: 'Verdadeira Natureza / Segredos', collapsed: true, content: '' },
    ],
  },
  {
    id: 'fantasia-personagem',
    genre: 'fantasia',
    genreLabel: 'Fantasia',
    label: 'Herói / Personagem de Fantasia',
    type: 'personagem',
    defaultStatus: 'Vivo',
    summary: 'Protagonista ou figura central de um mundo fantástico.',
    tags: ['fantasia', 'elenco'],
    blocks: [
      {
        kind: 'attributes',
        title: 'Traços Essenciais',
        items: [
          { id: 'a1', key: 'Linhagem / Povo', value: '' },
          { id: 'a2', key: 'Origem', value: '' },
          { id: 'a3', key: 'Afinidade Arcana', value: '' },
          { id: 'a4', key: 'Objetivo', value: '' },
        ],
      },
      { kind: 'text', title: 'História & Arco', content: '' },
      { kind: 'toggle', title: 'Segredos & Falhas', collapsed: true, content: '' },
    ],
  },
  {
    id: 'fantasia-magia',
    genre: 'fantasia',
    genreLabel: 'Fantasia',
    label: 'Sistema de Magia / Regra',
    type: 'regra',
    defaultStatus: 'Ativo',
    summary: 'Lei fundamental, fonte e preço da magia no universo.',
    tags: ['magia', 'regra'],
    blocks: [
      {
        kind: 'attributes',
        title: 'Leis & Limites',
        items: [
          { id: 'm1', key: 'Fonte', value: '' },
          { id: 'm2', key: 'Custo / Desgaste', value: '' },
          { id: 'm3', key: 'Proibição Absoluta', value: '' },
        ],
      },
      { kind: 'text', title: 'Funcionamento Prático', content: '' },
    ],
  },
  {
    id: 'scifi-entidade',
    genre: 'scifi',
    genreLabel: 'Ficção Científica',
    label: 'Entidade Cósmica / Primordial',
    type: 'entidade',
    defaultStatus: 'Transcendente',
    summary: 'Consciência estelar, ser extradimensional ou força fundamental do cosmos.',
    tags: ['cosmico', 'primordial', 'sci-fi'],
    blocks: [
      {
        kind: 'attributes',
        title: 'Aspecto & Domínio Cósmico',
        items: [
          { id: 'se1', key: 'Epíteto / Título', value: '' },
          { id: 'se2', key: 'Domínios', value: '' },
          { id: 'se3', key: 'Plano / Morada', value: '' },
          { id: 'se4', key: 'Culto / Ordem', value: '' },
          { id: 'se5', key: 'Símbolo / Relíquia', value: '' },
          { id: 'se6', key: 'Lei / Poder Regido', value: '' },
          { id: 'se7', key: 'Natureza / Alinhamento', value: '' },
        ],
      },
      { kind: 'gallery', title: 'Manifestações & Iconografia', images: [] },
      { kind: 'links', title: 'Panteão, Avatares & Vínculos', links: [] },
      { kind: 'text', title: 'Anomalias, Registros & Influência', content: '' },
    ],
  },
  {
    id: 'scifi-faccao',
    genre: 'scifi',
    genreLabel: 'Ficção Científica',
    label: 'Corporação / Frota Estelar',
    type: 'faccao',
    defaultStatus: 'Operacional',
    summary: 'Bloco político, megacorporação ou coalizão planetária.',
    tags: ['sci-fi', 'politica'],
    blocks: [
      {
        kind: 'attributes',
        title: 'Ficha Estratégica',
        items: [
          { id: 's1', key: 'Sede / Setor', value: '' },
          { id: 's2', key: 'Liderança', value: '' },
          { id: 's3', key: 'Tecnologia-Chave', value: '' },
          { id: 's4', key: 'Agenda', value: '' },
        ],
      },
      { kind: 'text', title: 'Doutrina & Operações', content: '' },
      { kind: 'toggle', title: 'Protocolos Confidenciais', collapsed: true, content: '' },
    ],
  },
  {
    id: 'scifi-tecnologia',
    genre: 'scifi',
    genreLabel: 'Ficção Científica',
    label: 'Artefato / Tecnologia',
    type: 'item',
    defaultStatus: 'Protótipo',
    summary: 'Dispositivo, nave ou protocolo tecnológico determinante.',
    tags: ['sci-fi', 'tecnologia'],
    blocks: [
      {
        kind: 'attributes',
        title: 'Especificações',
        items: [
          { id: 't1', key: 'Fabricante', value: '' },
          { id: 't2', key: 'Energia / Combustível', value: '' },
          { id: 't3', key: 'Risco de Falha', value: '' },
        ],
      },
      { kind: 'text', title: 'Impacto na Sociedade', content: '' },
    ],
  },
  {
    id: 'contemporaneo-personagem',
    genre: 'contemporaneo',
    genreLabel: 'Contemporâneo',
    label: 'Perfil Psicológico Urbano',
    type: 'personagem',
    defaultStatus: 'Ativo',
    summary: 'Personagem contemporâneo focado em conflito interno e cotidiano.',
    tags: ['contemporaneo', 'drama'],
    blocks: [
      {
        kind: 'attributes',
        title: 'Perfil Atual',
        items: [
          { id: 'c1', key: 'Profissão', value: '' },
          { id: 'c2', key: 'Bairro / Cidade', value: '' },
          { id: 'c3', key: 'Desejo Inconfesso', value: '' },
          { id: 'c4', key: 'Ponto de Ruptura', value: '' },
        ],
      },
      { kind: 'text', title: 'Relações & Passado', content: '' },
    ],
  },
  {
    id: 'contemporaneo-local',
    genre: 'contemporaneo',
    genreLabel: 'Contemporâneo',
    label: 'Cenário / Espaço Urbano',
    type: 'local',
    defaultStatus: 'Aberto',
    summary: 'Café, apartamento, escola ou bairro marcante na trama.',
    tags: ['contemporaneo', 'cenario'],
    blocks: [
      {
        kind: 'attributes',
        title: 'Atmosfera',
        items: [
          { id: 'l1', key: 'Cidade / Região', value: '' },
          { id: 'l2', key: 'Sensações (Sons/Cheiros)', value: '' },
          { id: 'l3', key: 'Frequentadores', value: '' },
        ],
      },
      { kind: 'text', title: 'Detalhes Visuais', content: '' },
    ],
  },
  {
    id: 'misterio-suspeito',
    genre: 'misterio',
    genreLabel: 'Mistério',
    label: 'Suspeito / Testemunha',
    type: 'personagem',
    defaultStatus: 'Sob investigação',
    summary: 'Envolvido no caso com álibi, motivo e contradições.',
    tags: ['misterio', 'suspeito'],
    blocks: [
      {
        kind: 'attributes',
        title: 'Dossiê do Caso',
        items: [
          { id: 'mi1', key: 'Relação com a Vítima', value: '' },
          { id: 'mi2', key: 'Motivo Aparente', value: '' },
          { id: 'mi3', key: 'Álibi Declarado', value: '' },
        ],
      },
      { kind: 'toggle', title: 'A Verdade (Spoiler)', collapsed: true, content: '' },
      { kind: 'text', title: 'Depoimentos & Contradições', content: '' },
    ],
  },
  {
    id: 'misterio-pista',
    genre: 'misterio',
    genreLabel: 'Mistério',
    label: 'Pista / Evidência',
    type: 'item',
    defaultStatus: 'Coletada',
    summary: 'Objeto, documento ou indício físico essencial para desvendar o enigma.',
    tags: ['misterio', 'pista'],
    blocks: [
      {
        kind: 'attributes',
        title: 'Cadeia de Custódia',
        items: [
          { id: 'p1', key: 'Onde foi encontrada', value: '' },
          { id: 'p2', key: 'Quem encontrou', value: '' },
          { id: 'p3', key: 'Pista falsa ou real?', value: '' },
        ],
      },
      { kind: 'text', title: 'Análise & Conexões', content: '' },
    ],
  },
];

export function getAllCategories(customCategories?: UniverseCustomCategory[]): EntityCategoryMeta[] {
  const custom = (customCategories || []).map((c) => ({
    id: c.id,
    label: c.label,
    accent: c.accent || '#6366F1',
    builtIn: false,
  }));
  const seen = new Set(BUILTIN_ENTITY_CATEGORIES.map((c) => c.id));
  return [...BUILTIN_ENTITY_CATEGORIES, ...custom.filter((c) => !seen.has(c.id))];
}

export function getCategoryMeta(
  type: string,
  customCategories?: UniverseCustomCategory[]
): EntityCategoryMeta {
  const all = getAllCategories(customCategories);
  const found = all.find((c) => c.id === type);
  if (found) return found;
  return {
    id: type || 'outro',
    label: type ? type.charAt(0).toUpperCase() + type.slice(1) : 'Entidade',
    accent: '#94A3B8',
  };
}

function mapBibleCategoryToEntityType(cat: string): string {
  switch (cat) {
    case 'faccoes':
      return 'faccao';
    case 'artefato':
      return 'item';
    case 'magia':
    case 'cosmologia':
      return 'regra';
    case 'bestiario':
      return 'criatura';
    case 'religioes':
    case 'idiomas':
      return 'cultura';
    default:
      return cat || 'local';
  }
}

export function convertCharacterNoteToEntity(note: VaultNote): WorldEntity {
  const profile = note.characterProfile || {};
  const blocks: WorldEntityBlock[] = [];

  const attrPairs: Array<[string, string | undefined]> = [
    ['Nome Completo', profile.fullName],
    ['Papel', note.properties.papel || profile.occupation],
    ['Espécie / Linhagem', profile.species || note.properties.linhagem],
    ['Origem', profile.origin],
    ['Idade', profile.age],
    ['Arquétipo', profile.archetype],
    ['Desejo', profile.desire],
    ['Medo', profile.fear],
    ['Falha', profile.flaw],
  ];
  const filledAttrs = attrPairs
    .filter(([, v]) => Boolean(v && v.trim()))
    .map(([key, value]) => ({ id: generateId('attr'), key, value: value!.trim() }));

  if (filledAttrs.length > 0) {
    blocks.push({
      id: generateId('blk'),
      kind: 'attributes',
      title: 'Identidade & Psicologia',
      items: filledAttrs,
    });
  }

  const proseText = [
    profile.appearance,
    profile.personality,
    profile.internalArc,
    ...(note.blocks || []).map((b) => b.content).filter(Boolean),
  ]
    .filter(Boolean)
    .join('\n\n')
    .trim();

  if (proseText) {
    blocks.push({
      id: generateId('blk'),
      kind: 'text',
      title: 'Notas & Biografia',
      content: proseText,
    });
  }

  for (const topic of note.characterTopics || []) {
    if (topic.title || topic.content) {
      blocks.push({
        id: topic.id || generateId('blk'),
        kind: 'toggle',
        title: topic.title || 'Tópico',
        collapsed: Boolean(topic.collapsed),
        content: topic.content || '',
      });
    }
  }

  if (profile.visualLinks && profile.visualLinks.length > 0) {
    blocks.push({
      id: generateId('blk'),
      kind: 'gallery',
      title: 'Galeria Visual',
      images: profile.visualLinks.map((v) => ({
        id: v.id || generateId('img'),
        url: v.imageUrl,
        caption: v.label,
      })),
    });
  }

  if (profile.relations && profile.relations.length > 0) {
    blocks.push({
      id: generateId('blk'),
      kind: 'links',
      title: 'Vínculos & Relações',
      links: profile.relations
        .filter((r) => Boolean(r.targetNoteId))
        .map((r) => ({
          id: r.id || generateId('rel'),
          targetEntityId: r.targetNoteId,
          relation: r.kind || 'Vínculo',
        })),
    });
  }

  const aliases = Array.from(
    new Set([
      ...(note.aliases || []),
      ...((profile.aliases || '')
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean)),
    ])
  );

  return {
    id: note.id,
    universeId: note.universeId,
    type: 'personagem',
    name: note.title || 'Personagem sem nome',
    aliases,
    portrait: note.customAvatarUrl || note.coverImage,
    status: profile.status || note.properties.status || 'Ativo',
    summary: note.summary || '',
    tags: [...(note.supertags || [])],
    blocks,
    states: [],
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  };
}

export function convertBibleEntryToEntity(entry: WorldBibleEntry): WorldEntity {
  const blocks: WorldEntityBlock[] = [];
  const attrs = (entry.fields || [])
    .filter((f) => f.label.trim() || f.value.trim())
    .map((f) => ({ id: f.id || generateId('attr'), key: f.label, value: f.value }));

  if (attrs.length > 0) {
    blocks.push({
      id: generateId('blk'),
      kind: 'attributes',
      title: 'Atributos',
      items: attrs,
    });
  }

  if (entry.lore?.trim()) {
    blocks.push({
      id: generateId('blk'),
      kind: 'text',
      title: 'Lore & Detalhes',
      content: entry.lore,
    });
  }

  const links = [
    ...(entry.linkedEntryIds || []).map((targetEntityId) => ({
      id: generateId('rel'),
      targetEntityId,
      relation: 'Relacionado',
    })),
    ...(entry.linkedNoteIds || []).map((targetEntityId) => ({
      id: generateId('rel'),
      targetEntityId,
      relation: 'Vinculado',
    })),
  ];

  if (links.length > 0) {
    blocks.push({
      id: generateId('blk'),
      kind: 'links',
      title: 'Vínculos',
      links,
    });
  }

  return {
    id: entry.id,
    universeId: entry.universeId,
    type: mapBibleCategoryToEntityType(entry.category),
    name: entry.title || 'Ficha sem nome',
    aliases: entry.subtitle ? [entry.subtitle] : [],
    portrait: entry.coverImage,
    status: 'Canônico',
    summary: entry.summary || '',
    tags: [...(entry.tags || [])],
    blocks,
    folder: entry.folder,
    states: [],
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  };
}

/**
 * Ensures every legacy character note and WorldBibleEntry exists inside `vault.entities`
 * preserving exact IDs so mentions, map pins, timeline links and visual boards stay synced.
 */
export function buildUnifiedEntities(
  existingEntities: WorldEntity[] | undefined,
  notes: VaultNote[],
  bibleEntries: WorldBibleEntry[]
): WorldEntity[] {
  const byId = new Map<string, WorldEntity>();
  for (const ent of existingEntities || []) {
    byId.set(ent.id, ent);
  }

  for (const note of notes) {
    if (note.type === 'personagem' && !byId.has(note.id)) {
      byId.set(note.id, convertCharacterNoteToEntity(note));
    }
  }

  for (const entry of bibleEntries) {
    if (!byId.has(entry.id)) {
      byId.set(entry.id, convertBibleEntryToEntity(entry));
    }
  }

  return Array.from(byId.values());
}

export function createQuickCaptureEntity(
  universeId: string,
  rawName: string,
  type = 'personagem'
): WorldEntity {
  const now = new Date().toISOString();
  const cleanName = rawName.trim() || 'Nova Entidade';
  return {
    id: generateId('ent'),
    universeId,
    type,
    name: cleanName,
    aliases: [],
    status: 'Rascunho',
    summary: 'Rascunho capturado durante a escrita — clique para expandir.',
    tags: ['quick-capture'],
    blocks: [
      {
        id: generateId('blk'),
        kind: 'text',
        title: 'Notas Iniciais',
        content: '',
      },
    ],
    states: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function createEntityByType(
  universeId: string,
  type = 'personagem',
  name?: string
): WorldEntity {
  const now = new Date().toISOString();
  if (type === 'entidade') {
    return {
      id: generateId('ent'),
      universeId,
      type: 'entidade',
      name: name?.trim() || 'Nova Entidade',
      aliases: [],
      status: 'Imortal',
      summary: '',
      tags: ['deidade', 'celestial'],
      fields: { cosmicTier: '5', paletteColor: '#C084FC', paletteSecondary: '#818CF8', paletteAccent: '#F59E0B' },
      blocks: [
        {
          id: generateId('blk'),
          kind: 'attributes',
          title: 'Aspecto & Domínio Cósmico',
          items: [
            { id: generateId('attr'), key: 'Epíteto / Título', value: '' },
            { id: generateId('attr'), key: 'Domínios', value: '' },
            { id: generateId('attr'), key: 'Plano / Morada', value: '' },
            { id: generateId('attr'), key: 'Culto / Ordem', value: '' },
            { id: generateId('attr'), key: 'Símbolo / Relíquia', value: '' },
            { id: generateId('attr'), key: 'Lei / Poder Regido', value: '' },
            { id: generateId('attr'), key: 'Natureza / Alinhamento', value: '' },
          ],
        },
        {
          id: generateId('blk'),
          kind: 'gallery',
          title: 'Manifestações & Iconografia',
          images: [],
        },
        {
          id: generateId('blk'),
          kind: 'links',
          title: 'Panteão, Avatares & Vínculos',
          links: [],
        },
        {
          id: generateId('blk'),
          kind: 'text',
          title: 'Mitos, Dogmas & Origem',
          content: '',
        },
        {
          id: generateId('blk'),
          kind: 'toggle',
          title: 'Verdadeira Natureza / Segredos',
          collapsed: true,
          content: '',
        },
      ],
      states: [],
      createdAt: now,
      updatedAt: now,
    };
  }

  if (type === 'regra') {
    return {
      id: generateId('ent'),
      universeId,
      type: 'regra',
      name: name?.trim() || 'Nova Regra / Mecânica',
      aliases: [],
      status: 'Ativa',
      summary: '',
      tags: ['regra', 'sistema'],
      fields: { paletteColor: '#A855F7' },
      blocks: [
        {
          id: generateId('blk'),
          kind: 'attributes',
          title: 'Mecânica & Leis do Sistema',
          items: [
            { id: generateId('attr'), key: 'Princípio / Fonte', value: '' },
            { id: generateId('attr'), key: 'Gatilho / Condição', value: '' },
            { id: generateId('attr'), key: 'Mecânica / Funcionamento', value: '' },
            { id: generateId('attr'), key: 'Custo / Desgaste', value: '' },
            { id: generateId('attr'), key: 'Limites & Exceções', value: '' },
            { id: generateId('attr'), key: 'Impacto Narrativo', value: '' },
          ],
        },
        {
          id: generateId('blk'),
          kind: 'text',
          title: 'Descrição & Aplicações Práticas',
          content: '',
        },
        {
          id: generateId('blk'),
          kind: 'toggle',
          title: 'Brechas & Casos Raros',
          collapsed: true,
          content: '',
        },
      ],
      states: [],
      createdAt: now,
      updatedAt: now,
    };
  }

  if (type === 'item') {
    return {
      id: generateId('ent'),
      universeId,
      type: 'item',
      name: name?.trim() || 'Novo Objeto',
      aliases: [],
      status: 'Íntegro',
      summary: '',
      tags: ['objeto'],
      fields: { paletteColor: '#06B6D4' },
      blocks: [
        {
          id: generateId('blk'),
          kind: 'attributes',
          title: 'Propriedades Físicas & Materiais',
          items: [
            { id: generateId('attr'), key: 'Material', value: '' },
            { id: generateId('attr'), key: 'Cor / Acabamento', value: '' },
            { id: generateId('attr'), key: 'Densidade', value: '' },
            { id: generateId('attr'), key: 'Peso', value: '' },
            { id: generateId('attr'), key: 'Dimensões', value: '' },
            { id: generateId('attr'), key: 'Origem / Portador', value: '' },
          ],
        },
        {
          id: generateId('blk'),
          kind: 'text',
          title: 'Descrição, Uso & História',
          content: '',
        },
        {
          id: generateId('blk'),
          kind: 'gallery',
          title: 'Referências Visuais',
          images: [],
        },
      ],
      states: [],
      createdAt: now,
      updatedAt: now,
    };
  }

  if (type === 'cultura') {
    return {
      id: generateId('ent'),
      universeId,
      type: 'cultura',
      name: name?.trim() || 'Nova Cultura',
      aliases: [],
      status: 'Ativa',
      summary: '',
      tags: ['cultura'],
      fields: { paletteColor: '#EC4899' },
      blocks: [
        {
          id: generateId('blk'),
          kind: 'attributes',
          title: 'Aspectos Culturais Essenciais',
          items: [
            { id: generateId('attr'), key: 'Idioma & Comunicação', value: '' },
            { id: generateId('attr'), key: 'Religião & Crenças', value: '' },
            { id: generateId('attr'), key: 'Estrutura Social', value: '' },
            { id: generateId('attr'), key: 'Costumes & Vestuário', value: '' },
            { id: generateId('attr'), key: 'Gastronomia', value: '' },
            { id: generateId('attr'), key: 'Ritos & Cerimônias', value: '' },
            { id: generateId('attr'), key: 'Arte & Expressão', value: '' },
            { id: generateId('attr'), key: 'Economia Cultural', value: '' },
          ],
        },
        {
          id: generateId('blk'),
          kind: 'text',
          title: 'História, Valores & Visão de Mundo',
          content: '',
        },
        {
          id: generateId('blk'),
          kind: 'toggle',
          title: 'Tabus & Tradições Secretas',
          collapsed: true,
          content: '',
        },
      ],
      states: [],
      createdAt: now,
      updatedAt: now,
    };
  }

  if (type === 'criatura') {
    return {
      id: generateId('ent'),
      universeId,
      type: 'criatura',
      name: name?.trim() || 'Nova Criatura',
      aliases: [],
      status: 'Selvagem',
      summary: '',
      tags: ['criatura', 'bestiario'],
      fields: { paletteColor: '#EF4444' },
      blocks: [
        {
          id: generateId('blk'),
          kind: 'attributes',
          title: 'Biologia & Ecologia',
          items: [
            { id: generateId('attr'), key: 'Habitat Natural', value: '' },
            { id: generateId('attr'), key: 'Nível de Ameaça', value: '' },
            { id: generateId('attr'), key: 'Dieta / Nicho', value: '' },
            { id: generateId('attr'), key: 'Anatomia & Sentidos', value: '' },
            { id: generateId('attr'), key: 'Vulnerabilidades', value: '' },
          ],
        },
        {
          id: generateId('blk'),
          kind: 'text',
          title: 'Comportamento & Ciclo de Vida',
          content: '',
        },
        {
          id: generateId('blk'),
          kind: 'gallery',
          title: 'Referências & Variações',
          images: [],
        },
      ],
      states: [
        { id: generateId('st'), label: 'Juvenil / Larval', status: 'Em desenvolvimento', order: 1 },
        { id: generateId('st'), label: 'Adulto', status: 'Maturidade', order: 2 },
      ],
      createdAt: now,
      updatedAt: now,
    };
  }

  return {
    id: generateId('ent'),
    universeId,
    type,
    name: name?.trim() || 'Nova Ficha',
    aliases: [],
    status: 'Ativo',
    summary: '',
    tags: [],
    blocks: [{ id: generateId('blk'), kind: 'text', title: 'Notas', content: '' }],
    states: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function createEntityFromTemplate(
  universeId: string,
  template: GenreEntityTemplate,
  name?: string
): WorldEntity {
  const now = new Date().toISOString();
  return {
    id: generateId('ent'),
    universeId,
    type: template.type,
    name: name?.trim() || template.label,
    aliases: [],
    status: template.defaultStatus,
    summary: template.summary,
    tags: [...template.tags],
    blocks: template.blocks.map((blk) => ({
      ...blk,
      id: generateId('blk'),
    })) as WorldEntityBlock[],
    states: [],
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Applies an entity edit to `vault` and reflects changes across legacy mirrors
 * (character notes, bible entries, and map pins bound to `entityId`).
 */
export function upsertEntityInVault(vault: VaultDatabase, entity: WorldEntity): VaultDatabase {
  const now = new Date().toISOString();
  const stamped: WorldEntity = { ...entity, updatedAt: now };

  const currentEntities = buildUnifiedEntities(
    vault.entities,
    vault.notes,
    vault.worldBibleEntries || []
  );
  const exists = currentEntities.some((e) => e.id === stamped.id);
  const nextEntities = exists
    ? currentEntities.map((e) => (e.id === stamped.id ? stamped : e))
    : [stamped, ...currentEntities];

  // Mirror name/portrait/summary/status onto legacy records with matching ID
  const nextNotes = vault.notes.map((n) => {
    if (n.id !== stamped.id || n.type !== 'personagem') return n;
    return {
      ...n,
      title: stamped.name,
      aliases: stamped.aliases,
      summary: stamped.summary,
      customAvatarUrl: stamped.portrait ?? n.customAvatarUrl,
      coverImage: stamped.portrait ?? n.coverImage,
      supertags: stamped.tags,
      characterProfile: {
        ...(n.characterProfile || {}),
        status: stamped.status || n.characterProfile?.status,
      },
      updatedAt: now,
    };
  });

  const nextBible = (vault.worldBibleEntries || []).map((b) => {
    if (b.id !== stamped.id) return b;
    return {
      ...b,
      title: stamped.name,
      summary: stamped.summary,
      coverImage: stamped.portrait ?? b.coverImage,
      tags: stamped.tags,
      folder: stamped.folder ?? b.folder,
      updatedAt: now,
    };
  });

  // Automatically propagate entity name changes to linked map pins
  const nextMaps = (vault.maps || []).map((m) => {
    let changed = false;
    const pins = m.pins.map((p) => {
      const boundId = p.entityId || p.linkedBibleEntryId || p.linkedNoteId;
      if (boundId === stamped.id && p.label !== stamped.name) {
        changed = true;
        return { ...p, entityId: stamped.id, label: stamped.name };
      }
      return p;
    });
    return changed ? { ...m, pins } : m;
  });

  return {
    ...vault,
    entities: nextEntities,
    notes: nextNotes,
    worldBibleEntries: nextBible,
    maps: nextMaps,
  };
}

export function deleteEntityFromVault(vault: VaultDatabase, entityId: string): VaultDatabase {
  return {
    ...vault,
    entities: (vault.entities || []).filter((e) => e.id !== entityId),
    notes: vault.notes.filter((n) => !(n.id === entityId && n.type === 'personagem')),
    worldBibleEntries: (vault.worldBibleEntries || []).filter((b) => b.id !== entityId),
  };
}

export interface UnifiedBacklink {
  id: string;
  kind: 'chapter' | 'event' | 'map' | 'entity' | 'board';
  targetId: string;
  title: string;
  subtitle: string;
  snippet?: string;
  occurrences: number;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripHtmlTags(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function buildWordBoundaryRegex(terms: string[]): RegExp | null {
  const clean = terms
    .map((t) => t.trim())
    .filter((t) => t.length >= 2)
    .sort((a, b) => b.length - a.length);
  if (clean.length === 0) return null;
  const pattern = clean.map((t) => escapeRegExp(t)).join('|');
  return new RegExp(`(?<![\\p{L}\\p{N}_])(${pattern})(?![\\p{L}\\p{N}_])`, 'giu');
}

/**
 * Automatic Backlinks ("Onde Aparece"): scans chapters/scenes (ID mentions + word-boundary text),
 * timeline events, map pins, other entities, and visual board nodes.
 */
export function collectUnifiedBacklinks(
  entity: WorldEntity,
  context: {
    notes: VaultNote[];
    events: TimelineEvent[];
    maps: WorldMap[];
    entities: WorldEntity[];
    visualBoard?: VisualBoardData;
  }
): UnifiedBacklink[] {
  const results: UnifiedBacklink[] = [];
  const terms = [entity.name, ...(entity.aliases || [])];
  const textRegex = buildWordBoundaryRegex(terms);
  const mentionIdToken = `data-id="${entity.id}"`;

  // 1. Chapters & Scenes
  for (const note of context.notes) {
    if (note.type === 'personagem' || note.noteStyle === 'livre') continue;
    const rawHtml = note.richHtml || '';
    const plainBody = [
      note.summary || '',
      rawHtml ? stripHtmlTags(rawHtml) : (note.blocks || []).map((b) => b.content || '').join('\n'),
    ]
      .filter(Boolean)
      .join('\n');

    let count = 0;
    if (rawHtml.includes(mentionIdToken)) {
      count += rawHtml.split(mentionIdToken).length - 1;
    }

    let snippet: string | undefined;
    if (textRegex && plainBody) {
      textRegex.lastIndex = 0;
      let match: RegExpExecArray | null;
      let firstPos = -1;
      while ((match = textRegex.exec(plainBody)) !== null) {
        if (firstPos === -1) firstPos = match.index;
        count += 1;
      }
      if (firstPos >= 0) {
        const start = Math.max(0, firstPos - 36);
        const end = Math.min(plainBody.length, firstPos + 84);
        snippet = `${start > 0 ? '…' : ''}${plainBody.slice(start, end).trim()}${end < plainBody.length ? '…' : ''}`;
      }
    }

    if (count > 0) {
      results.push({
        id: `chapter:${note.id}`,
        kind: 'chapter',
        targetId: note.id,
        title: note.title || 'Capítulo sem título',
        subtitle:
          note.manuscriptKind === 'parte'
            ? 'Parte'
            : note.manuscriptKind === 'cena'
              ? 'Cena'
              : 'Capítulo',
        snippet,
        occurrences: count,
      });
    }
  }

  // 2. Timeline Events
  for (const ev of context.events) {
    const direct =
      (ev.entityIds || []).includes(entity.id) || (ev.linkedNoteIds || []).includes(entity.id);
    const mentioned = Boolean(textRegex && ev.description && textRegex.test(ev.description));
    if (textRegex) textRegex.lastIndex = 0;
    const stateBound = (entity.states || []).some((s) => s.eventId === ev.id);

    if (direct || mentioned || stateBound) {
      results.push({
        id: `event:${ev.id}`,
        kind: 'event',
        targetId: ev.id,
        title: ev.title,
        subtitle: ev.dateLabel || `Ordem ${ev.order ?? ev.year}`,
        snippet: ev.description ? ev.description.slice(0, 96) : undefined,
        occurrences: 1,
      });
    }
  }

  // 3. Map Pins
  for (const map of context.maps) {
    const matchingPins = (map.pins || []).filter(
      (p) =>
        p.entityId === entity.id ||
        p.linkedNoteId === entity.id ||
        p.linkedBibleEntryId === entity.id
    );
    if (matchingPins.length > 0) {
      results.push({
        id: `map:${map.id}`,
        kind: 'map',
        targetId: map.id,
        title: map.name,
        subtitle: `${matchingPins.length} ${matchingPins.length === 1 ? 'pin no mapa' : 'pins no mapa'}`,
        occurrences: matchingPins.length,
      });
    }
  }

  // 4. Other Entities
  for (const other of context.entities) {
    if (other.id === entity.id) continue;
    let count = 0;
    for (const blk of other.blocks || []) {
      if (blk.kind === 'links') {
        count += blk.links.filter((l) => l.targetEntityId === entity.id).length;
      } else if (blk.kind === 'text' || blk.kind === 'toggle') {
        if (textRegex && blk.content) {
          textRegex.lastIndex = 0;
          if (textRegex.test(blk.content)) count += 1;
        }
      }
    }
    if (count > 0) {
      results.push({
        id: `entity:${other.id}`,
        kind: 'entity',
        targetId: other.id,
        title: other.name,
        subtitle: getCategoryMeta(other.type).label,
        occurrences: count,
      });
    }
  }

  // 5. Visual Board
  if (context.visualBoard) {
    const boundNodes = context.visualBoard.nodes.filter((n) => n.entityId === entity.id);
    if (boundNodes.length > 0) {
      results.push({
        id: `board:${entity.id}`,
        kind: 'board',
        targetId: boundNodes[0].id,
        title: 'Quadro Visual do Universo',
        subtitle: `${boundNodes.length} nó(s) no quadro`,
        occurrences: boundNodes.length,
      });
    }
  }

  return results;
}

export function resolveEntityStateAt(
  entity: WorldEntity,
  filter?: { eraId?: string; eventId?: string; chapterId?: string }
): WorldEntityStateMilestone | null {
  const states = [...(entity.states || [])].sort((a, b) => a.order - b.order);
  if (states.length === 0) return null;
  if (!filter) return states[states.length - 1];
  if (filter.eventId) {
    const exact = states.find((s) => s.eventId === filter.eventId);
    if (exact) return exact;
  }
  if (filter.chapterId) {
    const exact = states.find((s) => s.chapterId === filter.chapterId);
    if (exact) return exact;
  }
  if (filter.eraId) {
    const eraMatches = states.filter((s) => s.eraId === filter.eraId);
    if (eraMatches.length > 0) return eraMatches[eraMatches.length - 1];
  }
  return null;
}

export interface DiffLineItem {
  kind: 'equal' | 'added' | 'removed';
  text: string;
}

/**
 * Lightweight line-based LCS diff in pure TypeScript for chapter snapshots.
 */
export function computeLineDiff(beforeText: string, afterText: string): DiffLineItem[] {
  const a = (beforeText || '').split('\n');
  const b = (afterText || '').split('\n');
  const m = a.length;
  const n = b.length;

  // Guard against extreme pathological inputs
  if (m * n > 250_000) {
    return [
      ...a.map((text): DiffLineItem => ({ kind: 'removed', text })),
      ...b.map((text): DiffLineItem => ({ kind: 'added', text })),
    ];
  }

  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const result: DiffLineItem[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ kind: 'equal', text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ kind: 'removed', text: a[i] });
      i += 1;
    } else {
      result.push({ kind: 'added', text: b[j] });
      j += 1;
    }
  }
  while (i < m) {
    result.push({ kind: 'removed', text: a[i] });
    i += 1;
  }
  while (j < n) {
    result.push({ kind: 'added', text: b[j] });
    j += 1;
  }
  return result;
}
