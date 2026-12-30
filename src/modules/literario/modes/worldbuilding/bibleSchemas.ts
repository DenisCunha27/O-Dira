import type { WorldBibleCategory } from '../../../../core/types/vault';

export type BibleIconName =
  | 'User'
  | 'MapPin'
  | 'Shield'
  | 'Gem'
  | 'CalendarClock'
  | 'Sparkles'
  | 'Flame'
  | 'Skull'
  | 'Languages'
  | 'BookOpen';

export interface BibleSchemaField {
  key: string;
  label: string;
  placeholder: string;
  multiline?: boolean;
}

export interface BibleSchemaSection {
  id: string;
  title: string;
  fields: BibleSchemaField[];
}

export interface BibleCategorySchema {
  id: WorldBibleCategory;
  label: string;
  shortLabel: string;
  accent: string;
  iconName: BibleIconName;
  summaryPlaceholder: string;
  loreLabel: string;
  lorePlaceholder: string;
  sections: BibleSchemaSection[];
}

export const BIBLE_CATEGORY_SCHEMAS: Record<WorldBibleCategory, BibleCategorySchema> = {
  personagem: {
    id: 'personagem',
    label: 'Personagens & Figuras Históricas',
    shortLabel: 'Personagens',
    accent: '#F59E0B',
    iconName: 'User',
    summaryPlaceholder: 'Papel na história, importância no mundo e síntese biográfica...',
    loreLabel: 'Biografia & Cânone (suporta [[wiki-links]])',
    lorePlaceholder: 'Trajetória, relações políticas, feitos marcantes, segredos e legado...',
    sections: [
      {
        id: 'identidade',
        title: 'Identidade & Origem',
        fields: [
          { key: 'fullName', label: 'Nome Completo', placeholder: 'Nome de nascimento ou título completo' },
          { key: 'species', label: 'Espécie / Linhagem', placeholder: 'Ex.: Humano, Elfo, Casa Solari' },
          { key: 'origin', label: 'Origem / Terra Natal', placeholder: 'Cidade, reino ou plano de origem' },
          { key: 'occupation', label: 'Ocupação / Papel', placeholder: 'Ex.: Chanceler, Mercenário, Oráculo' },
        ],
      },
      {
        id: 'psicologia',
        title: 'Motivação & Conflito',
        fields: [
          { key: 'status', label: 'Estado Atual', placeholder: 'Ex.: Vivo, Desaparecido, Lendário' },
          { key: 'allegiance', label: 'Afiliação / Facção', placeholder: 'Ordem, reino ou guilda principal' },
          { key: 'goal', label: 'Objetivo Central', placeholder: 'O que move esta figura no mundo', multiline: true },
        ],
      },
    ],
  },

  local: {
    id: 'local',
    label: 'Locais & Geografia',
    shortLabel: 'Locais',
    accent: '#10B981',
    iconName: 'MapPin',
    summaryPlaceholder: 'Síntese geográfica, atmosfera do lugar e relevância narrativa...',
    loreLabel: 'História, Cultura & Pontos de Interesse (suporta [[wiki-links]])',
    lorePlaceholder: 'Fundação, arquitetura, rotas comerciais, lendas locais e segredos...',
    sections: [
      {
        id: 'geografia',
        title: 'Geografia & Ambiente',
        fields: [
          { key: 'kind', label: 'Tipo / Escala', placeholder: 'Ex.: Cidade, Reino, Continente, Ruína' },
          { key: 'region', label: 'Região / Continente', placeholder: 'Onde o local está situado' },
          { key: 'climate', label: 'Clima', placeholder: 'Ex.: Temperado costeiro, Árido, Glacial' },
        ],
      },
      {
        id: 'sociedade',
        title: 'Sociedade & Poder',
        fields: [
          { key: 'population', label: 'População', placeholder: 'Estimativa demográfica e povos predominantes' },
          { key: 'government', label: 'Governo / Controle', placeholder: 'Ex.: Conselho Mercante, Monarquia, Sem lei' },
          { key: 'economy', label: 'Economia & Recursos', placeholder: 'Principais exportações, minerais ou rotas', multiline: true },
        ],
      },
    ],
  },

  faccoes: {
    id: 'faccoes',
    label: 'Facções & Organizações',
    shortLabel: 'Facções',
    accent: '#3B82F6',
    iconName: 'Shield',
    summaryPlaceholder: 'Propósito da organização, alcance político e reputação...',
    loreLabel: 'Doutrina, História & Operações (suporta [[wiki-links]])',
    lorePlaceholder: 'Origem, hierarquia interna, rituais de entrada, aliados e rivais...',
    sections: [
      {
        id: 'estrutura',
        title: 'Estrutura & Liderança',
        fields: [
          { key: 'leader', label: 'Liderança', placeholder: 'Líder atual ou conselho dirigente' },
          { key: 'headquarters', label: 'Sede / Território', placeholder: 'Fortaleza, cidade ou região de atuação' },
          { key: 'hierarchy', label: 'Hierarquia / Patentes', placeholder: 'Como os membros são organizados' },
        ],
      },
      {
        id: 'diplomacia',
        title: 'Agenda & Relações',
        fields: [
          { key: 'motto', label: 'Lema / Símbolo', placeholder: 'Insígnia, brasão ou frase-chave' },
          { key: 'allies', label: 'Aliados', placeholder: 'Facções ou reinos cooperantes' },
          { key: 'enemies', label: 'Rivais & Oposição', placeholder: 'Inimigos declarados ou disputas internas', multiline: true },
        ],
      },
    ],
  },

  artefato: {
    id: 'artefato',
    label: 'Objetos & Artefatos',
    shortLabel: 'Objetos',
    accent: '#06B6D4',
    iconName: 'Gem',
    summaryPlaceholder: 'Natureza do objeto, aparência física (imagem/3D) e relevância...',
    loreLabel: 'Forja, Uso & Linhagem de Portadores (suporta [[wiki-links]])',
    lorePlaceholder: 'Quem criou, como funciona, eventos históricos ligados e paradeiro atual...',
    sections: [
      {
        id: 'origem',
        title: 'Propriedades Físicas & Materialidade',
        fields: [
          { key: 'material', label: 'Material & Acabamento', placeholder: 'Metais, madeira, cristal, textura e cor' },
          { key: 'density', label: 'Densidade', placeholder: 'Ex.: Leve, denso, oco, 7,8 g/cm³' },
          { key: 'weight', label: 'Peso & Dimensões', placeholder: 'Ex.: 1,4 kg · 85 cm' },
          { key: 'color', label: 'Cor / Paleta', placeholder: 'Tonalidade dominante e reflexos' },
          { key: 'creator', label: 'Criador / Origem', placeholder: 'Artesão, divindade ou civilização' },
          { key: 'currentHolder', label: 'Portador / Paradeiro', placeholder: 'Quem detém ou onde está guardado' },
        ],
      },
      {
        id: 'propriedades',
        title: 'Descrição, Efeitos & Limitações',
        fields: [
          { key: 'abilities', label: 'Descrição & Capacidades', placeholder: 'Uso prático, efeitos ativos ou passivos', multiline: true },
          { key: 'cost', label: 'Custo / Restrições', placeholder: 'Preço de uso, fragilidade ou riscos', multiline: true },
        ],
      },
    ],
  },

  evento: {
    id: 'evento',
    label: 'Eventos & Marcos Históricos',
    shortLabel: 'Eventos',
    accent: '#F97316',
    iconName: 'CalendarClock',
    summaryPlaceholder: 'O que aconteceu, quando ocorreu e qual foi a virada histórica...',
    loreLabel: 'Crônica Detalhada & Consequências (suporta [[wiki-links]])',
    lorePlaceholder: 'Antecedentes, desenrolar, batalhas ou tratados e impacto nas eras seguintes...',
    sections: [
      {
        id: 'contexto',
        title: 'Datação & Cenário',
        fields: [
          { key: 'date', label: 'Data / Era', placeholder: 'Ex.: Ano 412 da Segunda Era' },
          { key: 'location', label: 'Local do Evento', placeholder: 'Onde o acontecimento ocorreu' },
          { key: 'participants', label: 'Envolvidos Principais', placeholder: 'Facções, líderes ou povos participantes' },
        ],
      },
      {
        id: 'impacto',
        title: 'Causas & Desdobramentos',
        fields: [
          { key: 'catalyst', label: 'Estopim / Causa', placeholder: 'O que desencadeou o evento', multiline: true },
          { key: 'aftermath', label: 'Consequências', placeholder: 'Mudanças políticas, geográficas ou culturais', multiline: true },
        ],
      },
    ],
  },

  cosmologia: {
    id: 'cosmologia',
    label: 'Entidades Celestiais & Cosmologia',
    shortLabel: 'Entidades',
    accent: '#C084FC',
    iconName: 'Sparkles',
    summaryPlaceholder: 'Essência celestial, domínio cósmico, aura ou plano primordial...',
    loreLabel: 'Mitos de Criação & Estrutura Planar (suporta [[wiki-links]])',
    lorePlaceholder: 'Leis cósmicas, criação do universo, astros, ciclos e manifestações...',
    sections: [
      {
        id: 'estrutura_cosmica',
        title: 'Esfera & Aura Celestial',
        fields: [
          { key: 'era', label: 'Origem / Era', placeholder: 'Era primordial ou ciclo cósmico' },
          { key: 'planes', label: 'Planos / Esferas', placeholder: 'Dimensões, céus, abismos ou reinos' },
          { key: 'celestial', label: 'Astros & Aura / Cor', placeholder: 'Paleta luminosa, eclipses, constelações' },
        ],
      },
      {
        id: 'leis_cosmicas',
        title: 'Princípios & Domínios',
        fields: [
          { key: 'principle', label: 'Domínio / Princípio', placeholder: 'Lei fundamental regida pela entidade' },
          { key: 'entities', label: 'Manifestações & Avatares', placeholder: 'Formas celestiais, arautos ou cultos', multiline: true },
        ],
      },
    ],
  },

  magia: {
    id: 'magia',
    label: 'Regras & Mecânicas de Sistema',
    shortLabel: 'Regras',
    accent: '#A855F7',
    iconName: 'Flame',
    summaryPlaceholder: 'Conceito central da regra, mecânica de sistema ou lei natural/arcana...',
    loreLabel: 'Funcionamento, Limites & Aplicações (suporta [[wiki-links]])',
    lorePlaceholder: 'Como a regra opera, exceções, consequências narrativas e interações...',
    sections: [
      {
        id: 'mecanica',
        title: 'Princípio & Mecânica',
        fields: [
          { key: 'source', label: 'Princípio / Fonte', placeholder: 'Origem da regra, energia ou lei física' },
          { key: 'conduit', label: 'Gatilho / Condição', placeholder: 'O que ativa ou dispara a mecânica' },
          { key: 'schools', label: 'Regras Derivadas / Ramos', placeholder: 'Sub-regras, escolas ou variações' },
        ],
      },
      {
        id: 'limites',
        title: 'Custos & Exceções',
        fields: [
          { key: 'cost', label: 'Custo / Desgaste', placeholder: 'Fadiga, recurso, risco ou contrapartida' },
          { key: 'limits', label: 'Limites & Exceções', placeholder: 'O que esta regra proíbe ou quando falha', multiline: true },
        ],
      },
    ],
  },

  bestiario: {
    id: 'bestiario',
    label: 'Bestiário & Criaturas',
    shortLabel: 'Bestiário',
    accent: '#EF4444',
    iconName: 'Skull',
    summaryPlaceholder: 'Classificação da criatura, nicho ecológico e nível de perigo...',
    loreLabel: 'Comportamento, Anatomia & Folclore (suporta [[wiki-links]])',
    lorePlaceholder: 'Ciclo de vida, táticas de caça, domesticação, lendas e utilidade de partes...',
    sections: [
      {
        id: 'biologia',
        title: 'Habitat & Morfologia',
        fields: [
          { key: 'habitat', label: 'Habitat Natural', placeholder: 'Florestas, abismos, desertos, ruínas' },
          { key: 'threat', label: 'Nível de Ameaça', placeholder: 'Ex.: Inofensivo, Territorial, Calamidade' },
          { key: 'anatomy', label: 'Traços Físicos', placeholder: 'Tamanho, couraça, sentidos ou metamorfose' },
        ],
      },
      {
        id: 'ecologia',
        title: 'Comportamento & Combate',
        fields: [
          { key: 'diet', label: 'Dieta / Ecologia', placeholder: 'O que consome e papel no ecossistema' },
          { key: 'weakness', label: 'Vulnerabilidades', placeholder: 'Fraquezas conhecidas ou formas de contenção', multiline: true },
        ],
      },
    ],
  },

  idiomas: {
    id: 'idiomas',
    label: 'Idiomas & Escritas',
    shortLabel: 'Idiomas',
    accent: '#10B981',
    iconName: 'Languages',
    summaryPlaceholder: 'Família linguística, povos falantes e prestígio cultural...',
    loreLabel: 'Fonologia, Gramática & Tradição Escrita (suporta [[wiki-links]])',
    lorePlaceholder: 'Evolução histórica, dialetos regionais, tabus linguísticos e amostras...',
    sections: [
      {
        id: 'perfil_linguistico',
        title: 'Perfil Linguístico',
        fields: [
          { key: 'family', label: 'Família / Raiz', placeholder: 'Tronco linguístico ou idioma ancestral' },
          { key: 'speakers', label: 'Falantes / Regiões', placeholder: 'Povos, classes sociais ou territórios' },
          { key: 'script', label: 'Sistema de Escrita', placeholder: 'Alfabeto, silabário, runas ou ideogramas' },
        ],
      },
      {
        id: 'estrutura_idioma',
        title: 'Estrutura & Expressões',
        fields: [
          { key: 'phonology', label: 'Sonoridade / Fonética', placeholder: 'Consoantes marcantes, tons ou cadência' },
          { key: 'samples', label: 'Expressões Típicas', placeholder: 'Saudações, provérbios ou termos intraduzíveis', multiline: true },
        ],
      },
    ],
  },

  religioes: {
    id: 'religioes',
    label: 'Culturas, Costumes & Religiões',
    shortLabel: 'Cultura',
    accent: '#EC4899',
    iconName: 'BookOpen',
    summaryPlaceholder: 'Identidade cultural, visão de mundo, costumes e legado social...',
    loreLabel: 'História Cultural, Dogmas & Tradições (suporta [[wiki-links]])',
    lorePlaceholder: 'Origem do povo, valores, transformações históricas, tabus e relações...',
    sections: [
      {
        id: 'identidade_cultural',
        title: 'Idioma, Fé & Sociedade',
        fields: [
          { key: 'language', label: 'Idioma & Comunicação', placeholder: 'Língua principal, dialetos, escrita e gestos' },
          { key: 'religion', label: 'Religião & Crenças', placeholder: 'Deuses, espíritos, dogmas e filosofia espiritual' },
          { key: 'socialStructure', label: 'Estrutura Social', placeholder: 'Classes, hierarquia, família e papéis sociais' },
          { key: 'customs', label: 'Costumes & Vestuário', placeholder: 'Moda típica, etiqueta e simbologia das roupas' },
        ],
      },
      {
        id: 'expressao_cultural',
        title: 'Gastronomia, Ritos, Arte & Economia',
        fields: [
          { key: 'gastronomy', label: 'Gastronomia', placeholder: 'Alimentos centrais, pratos típicos e banquetes' },
          { key: 'rites', label: 'Ritos & Cerimônias', placeholder: 'Nascimento, passagem, casamentos, funerais', multiline: true },
          { key: 'art', label: 'Arte & Expressão', placeholder: 'Música, dança, arquitetura, literatura', multiline: true },
          { key: 'economy', label: 'Economia Cultural', placeholder: 'Moeda, comércio, ofícios e bens de valor', multiline: true },
        ],
      },
    ],
  },
};

export const BIBLE_CATEGORY_LIST: BibleCategorySchema[] = [
  BIBLE_CATEGORY_SCHEMAS.local,
  BIBLE_CATEGORY_SCHEMAS.personagem,
  BIBLE_CATEGORY_SCHEMAS.faccoes,
  BIBLE_CATEGORY_SCHEMAS.artefato,
  BIBLE_CATEGORY_SCHEMAS.evento,
  BIBLE_CATEGORY_SCHEMAS.cosmologia,
  BIBLE_CATEGORY_SCHEMAS.magia,
  BIBLE_CATEGORY_SCHEMAS.bestiario,
  BIBLE_CATEGORY_SCHEMAS.idiomas,
  BIBLE_CATEGORY_SCHEMAS.religioes,
];

export function getBibleCategorySchema(category: WorldBibleCategory | string): BibleCategorySchema {
  if (category in BIBLE_CATEGORY_SCHEMAS) {
    return BIBLE_CATEGORY_SCHEMAS[category as WorldBibleCategory];
  }
  return BIBLE_CATEGORY_SCHEMAS.cosmologia;
}
