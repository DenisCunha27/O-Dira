import type {
  CasualWorkspaceData,
  QuimeEconomyState,
  QuimePizzeriaSimState,
  QuimePocketMonsterSave,
  QuimeSaveData,
} from '../../core/types/vault';
import { createInitialQuimePocketSave } from './pokeredEngine';

export type QuimeResourceKey = keyof QuimeEconomyState['resources'];

export interface QuimeMartExtendedItem {
  id: string;
  category: 'pokeballs' | 'medicine' | 'stones' | 'tms' | 'map';
  name: string;
  description: string;
  priceQ: number;
  pocketKey?:
    | 'pokeball'
    | 'superball'
    | 'ultraball'
    | 'potion'
    | 'super_potion'
    | 'hyper_potion'
    | 'antidote'
    | 'revive';
  upgradeKey?: 'turboSneakers' | 'treasureDetector' | 'repelSteps';
  extraKey?: string;
}

export interface QuimeArcadePrizeItem {
  id: string;
  name: string;
  description: string;
  costTokens: number;
  category: 'tm' | 'skin' | 'pizzeria' | 'arkanyamon' | 'resource';
  rewardExtraKey?: string;
  rewardCosmeticId?: string;
  rewardResource?: { key: QuimeResourceKey; amount: number };
}

export interface QuimeCosmeticShopItem {
  id: string;
  slot: 'outfitStyle' | 'hatStyle' | 'glassesStyle';
  value: string;
  name: string;
  description: string;
  priceQ: number;
  freeByDefault?: boolean;
}

export const BUFF_DURATION_MS = 10 * 60 * 1000; // 10 minutos

export const ALL_PIZZERIA_ANIMATRONICS = [
  'freddy_php',
  'bonnie_sql',
  'chica_css',
  'foxy_git',
  'mangle_react',
  'spring_ts',
  'puppet_async',
  'golden_pdo',
  'phantom_dom',
  'scrap_rust',
  'music_docker',
  'endo_jwt',
] as const;

export function createInitialPizzeriaSim(): QuimePizzeriaSimState {
  return {
    unlockedAnimatronics: [...ALL_PIZZERIA_ANIMATRONICS],
    ucnLevels: {
      freddy_php: 5,
      bonnie_sql: 5,
      chica_css: 4,
      foxy_git: 3,
    },
    upgrades: {
      stageLevel: 1,
      tablesLevel: 1,
      kitchenLevel: 1,
      securityLevel: 1,
      autoStaff: false,
    },
    reputationStars: 2.0,
    bestUcnScore: 0,
    unlockedTrophies: [],
    pizzasProducedTotal: 0,
  };
}

export function createInitialQuimeEconomy(initialCoins = 500): QuimeEconomyState {
  return {
    coins: initialCoins,
    arcadeTokens: 25,
    resources: {
      fireCrystals: 0,
      waterCrystals: 0,
      soulFragments: 0,
      fossils: 0,
      pizzaSnacks: 2,
      mysteryKeys: 0,
      tacticalRelics: 0,
      trophies: 0,
    },
    upgrades: {
      turboSneakers: false,
      treasureDetector: false,
      repelSteps: 0,
      musicalPopularity: 0,
    },
    buffs: {
      menteAfiadaUntil: 0,
      nervosDeAcoUntil: 0,
      soulGuardUntil: 0,
    },
    unlockedCosmetics: ['outfit:casual', 'hat:none', 'glasses:none'],
    unlockedArcadeItems: [],
    unlockedTracks: [],
    extraItems: {},
    pizzeriaSim: createInitialPizzeriaSim(),
  };
}

export function ensureQuimeEconomy(data: CasualWorkspaceData): QuimeEconomyState {
  const pocketCoins = data.quime?.pocket?.inventory.coins;
  const base = createInitialQuimeEconomy(pocketCoins ?? 500);
  const existing = data.quime?.economy;
  if (!existing) return base;
  const baseSim = createInitialPizzeriaSim();
  return {
    coins: pocketCoins ?? existing.coins ?? base.coins,
    arcadeTokens: existing.arcadeTokens ?? base.arcadeTokens,
    resources: { ...base.resources, ...(existing.resources ?? {}) },
    upgrades: { ...base.upgrades, ...(existing.upgrades ?? {}) },
    buffs: { ...base.buffs, ...(existing.buffs ?? {}) },
    unlockedCosmetics: Array.isArray(existing.unlockedCosmetics)
      ? Array.from(new Set([...base.unlockedCosmetics, ...existing.unlockedCosmetics]))
      : base.unlockedCosmetics,
    unlockedArcadeItems: existing.unlockedArcadeItems ?? [],
    unlockedTracks: existing.unlockedTracks ?? [],
    extraItems: existing.extraItems ?? {},
    pizzeriaSim: existing.pizzeriaSim
      ? {
          ...baseSim,
          ...existing.pizzeriaSim,
          unlockedAnimatronics: Array.from(
            new Set([
              ...ALL_PIZZERIA_ANIMATRONICS,
              ...(existing.pizzeriaSim.unlockedAnimatronics ?? []),
            ])
          ),
          upgrades: { ...baseSim.upgrades, ...(existing.pizzeriaSim.upgrades ?? {}) },
        }
      : baseSim,
  };
}

export function applyQuimeEconomyUpdate(
  prev: CasualWorkspaceData,
  updater: (eco: QuimeEconomyState, quime: QuimeSaveData) => QuimeEconomyState
): CasualWorkspaceData {
  const basePocket = prev.quime?.pocket ?? createInitialQuimePocketSave();
  const baseQuime: QuimeSaveData = prev.quime ?? {
    avatar: {
      trainerName: 'Viajante',
      skinTone: '#F4C29F',
      hairStyle: 'spiky',
      hairColor: '#1E293B',
      shirtColor: '#EC4899',
      pantsColor: '#1E3A8A',
      accentColor: '#FACC15',
    },
    playerX: 25,
    playerY: 19,
    facing: 'down',
    pocket: basePocket,
    npcMemories: {},
  };

  const currentEco = ensureQuimeEconomy(prev);
  const nextEco = updater(currentEco, baseQuime);
  const clampedCoins = Math.max(0, Math.round(nextEco.coins));
  const syncedEco: QuimeEconomyState = {
    ...nextEco,
    coins: clampedCoins,
    arcadeTokens: Math.max(0, Math.round(nextEco.arcadeTokens)),
  };

  return {
    ...prev,
    quime: {
      ...baseQuime,
      pocket: {
        ...basePocket,
        inventory: {
          ...basePocket.inventory,
          coins: clampedCoins,
        },
      },
      economy: syncedEco,
      updatedAt: new Date().toISOString(),
    },
  };
}

export interface ActiveBuffBadge {
  id: 'mente_afiada' | 'nervos_de_aco' | 'soul_guard';
  label: string;
  shortTag: string;
  tooltip: string;
  remainingSec: number;
  color: string;
}

export function getActiveQuimeBuffs(eco: QuimeEconomyState, now = Date.now()): ActiveBuffBadge[] {
  const out: ActiveBuffBadge[] = [];
  if (eco.buffs.menteAfiadaUntil > now) {
    out.push({
      id: 'mente_afiada',
      label: 'Mente Afiada',
      shortTag: '+25% XP / -15% Energia',
      tooltip: 'Concedido na Casa de Repouso: +25% XP em batalhas Pokémon e -15% consumo de energia no PHP Extreme.',
      remainingSec: Math.ceil((eco.buffs.menteAfiadaUntil - now) / 1000),
      color: '#38BDF8',
    });
  }
  if (eco.buffs.nervosDeAcoUntil > now) {
    out.push({
      id: 'nervos_de_aco',
      label: 'Nervos de Aço',
      shortTag: 'UCN Lento',
      tooltip: 'Concedido em Três Batidinhas Na Porta: reduz stress e velocidade de avanço dos animatrônicos no PHP Extreme.',
      remainingSec: Math.ceil((eco.buffs.nervosDeAcoUntil - now) / 1000),
      color: '#A855F7',
    });
  }
  if (eco.buffs.soulGuardUntil > now) {
    out.push({
      id: 'soul_guard',
      label: 'Guarda da Alma',
      shortTag: '+15% Defesa',
      tooltip: 'Concedido em Conto de Baixo: aumenta resistência em batalhas Pokémon.',
      remainingSec: Math.ceil((eco.buffs.soulGuardUntil - now) / 1000),
      color: '#F43F5E',
    });
  }
  return out;
}

// ============================================================================
// CATALOGOS DAS LOJAS EXPANDIDAS
// ============================================================================

export const QUIME_MART_EXTENDED_ITEMS: QuimeMartExtendedItem[] = [
  // Poké Bolas
  { id: 'pokeball', category: 'pokeballs', name: 'Poké Bola', description: 'Taxa padrão 1.0x para capturar Pokémon.', priceQ: 120, pocketKey: 'pokeball' },
  { id: 'superball', category: 'pokeballs', name: 'Great Ball', description: 'Taxa melhorada 1.5x para capturas.', priceQ: 300, pocketKey: 'superball' },
  { id: 'ultraball', category: 'pokeballs', name: 'Ultra Ball', description: 'Alta precisão 2.2x para Pokémon raros.', priceQ: 650, pocketKey: 'ultraball' },
  { id: 'masterball', category: 'pokeballs', name: 'Master Ball', description: 'Captura garantida 100% sem falhas.', priceQ: 3500, extraKey: 'masterball' },
  // Poções & Revives
  { id: 'potion', category: 'medicine', name: 'Poção', description: 'Restaura 25 HP de um Pokémon.', priceQ: 100, pocketKey: 'potion' },
  { id: 'super_potion', category: 'medicine', name: 'Super Poção', description: 'Restaura 65 HP de um Pokémon.', priceQ: 280, pocketKey: 'super_potion' },
  { id: 'hyper_potion', category: 'medicine', name: 'Hiper Poção', description: 'Restaura 180 HP de um Pokémon.', priceQ: 620, pocketKey: 'hyper_potion' },
  { id: 'antidote', category: 'medicine', name: 'Antídoto', description: 'Cura envenenamento, paralisia ou queimadura.', priceQ: 140, pocketKey: 'antidote' },
  { id: 'revive', category: 'medicine', name: 'Revive', description: 'Reanima Pokémon desmaiado com 50% HP.', priceQ: 500, pocketKey: 'revive' },
  // Pedras Evolutivas
  { id: 'stone_fire', category: 'stones', name: 'Pedra do Fogo', description: 'Fortalece (+2 Níveis) ou evolui Pokémon de Fogo.', priceQ: 950, extraKey: 'stone_fire' },
  { id: 'stone_water', category: 'stones', name: 'Pedra da Água', description: 'Fortalece (+2 Níveis) ou evolui Pokémon de Água.', priceQ: 950, extraKey: 'stone_water' },
  { id: 'stone_thunder', category: 'stones', name: 'Pedra do Trovão', description: 'Fortalece (+2 Níveis) ou evolui Pokémon Elétricos.', priceQ: 950, extraKey: 'stone_thunder' },
  { id: 'stone_leaf', category: 'stones', name: 'Pedra da Folha', description: 'Fortalece (+2 Níveis) ou evolui Pokémon de Planta.', priceQ: 950, extraKey: 'stone_leaf' },
  // TMs
  { id: 'tm_flamethrower', category: 'tms', name: 'TM35 Lança-Chamas', description: 'Treina poder ofensivo (+3 ATK permanente) em um Pokémon.', priceQ: 1200, extraKey: 'tm_flamethrower' },
  { id: 'tm_surf', category: 'tms', name: 'HM03 Surf', description: 'Treina velocidade e fluidez (+3 SPD permanente).', priceQ: 1100, extraKey: 'tm_surf' },
  { id: 'tm_psychic', category: 'tms', name: 'TM29 Psíquico', description: 'Treina defesa e foco (+3 DEF e +6 HP máximo).', priceQ: 1300, extraKey: 'tm_psychic' },
  // Itens de Mapa
  { id: 'repel', category: 'map', name: 'Repelente (40 passos)', description: 'Evita encontros selvagens no gramado por 40 passos.', priceQ: 220, upgradeKey: 'repelSteps' },
  { id: 'treasure_detector', category: 'map', name: 'Detector de Tesouros', description: 'Revela Q$ e itens ocultos brilhando pelo chão de Quimê.', priceQ: 1600, upgradeKey: 'treasureDetector' },
  { id: 'turbo_sneakers', category: 'map', name: 'Tênis Turbo', description: 'Aumenta a velocidade de corrida (Shift) no overworld.', priceQ: 1400, upgradeKey: 'turboSneakers' },
];

export const QUIME_ARCADE_PRIZE_ITEMS: QuimeArcadePrizeItem[] = [
  {
    id: 'arcade_tm_thunder',
    name: 'TM24 Raio Relâmpago',
    description: 'TM raro do Fliperama: +4 ATK e +4 SPD permanentes em um Pokémon.',
    costTokens: 35,
    category: 'tm',
    rewardExtraKey: 'tm_thunderbolt',
  },
  {
    id: 'arcade_masterball',
    name: 'Master Ball Dourada',
    description: 'Captura infalível para Pokémon Lendários ou Shinies.',
    costTokens: 80,
    category: 'tm',
    rewardExtraKey: 'masterball',
  },
  {
    id: 'arcade_skin_crown',
    name: 'Coroa Pixel Real',
    description: 'Acessório exclusivo desbloqueado para o seu avatar no Estúdio Visual.',
    costTokens: 45,
    category: 'skin',
    rewardCosmeticId: 'hat:crown',
  },
  {
    id: 'arcade_skin_visor',
    name: 'Visor Cyber Neon',
    description: 'Óculos futurista neon desbloqueado para o Estúdio Visual.',
    costTokens: 30,
    category: 'skin',
    rewardCosmeticId: 'glasses:visor',
  },
  {
    id: 'arcade_pizzeria_neon',
    name: 'Kit Neon da Pizzaria',
    description: 'Peça decorativa que gera +2 Pizzas/Lanches e bônus de turno na Pizzaria.',
    costTokens: 25,
    category: 'pizzeria',
    rewardResource: { key: 'pizzaSnacks', amount: 3 },
  },
  {
    id: 'arcade_ark_boost',
    name: 'Relíquia Tática Arkanyamon',
    description: 'Concede +2 Relíquias Táticas para fortalecer cartas e batalhas.',
    costTokens: 30,
    category: 'arkanyamon',
    rewardResource: { key: 'tacticalRelics', amount: 2 },
  },
];

export const QUIME_AVATAR_COSMETICS: QuimeCosmeticShopItem[] = [
  { id: 'outfit:casual', slot: 'outfitStyle', value: 'casual', name: 'Camiseta Casual', description: 'Visual clássico de Quimê.', priceQ: 0, freeByDefault: true },
  { id: 'outfit:jacket', slot: 'outfitStyle', value: 'jacket', name: 'Jaqueta Urbana', description: 'Jaqueta aberta com detalhe em contraste.', priceQ: 320 },
  { id: 'outfit:hoodie', slot: 'outfitStyle', value: 'hoodie', name: 'Moletom Conforto', description: 'Moletom com bolso canguru e capuz.', priceQ: 420 },
  { id: 'outfit:coat', slot: 'outfitStyle', value: 'coat', name: 'Sobretudo Aventura', description: 'Casaco longo estilizado de treinador.', priceQ: 650 },
  { id: 'outfit:vest', slot: 'outfitStyle', value: 'vest', name: 'Colete Tático', description: 'Colete utilitário de exploração.', priceQ: 480 },

  { id: 'hat:none', slot: 'hatStyle', value: 'none', name: 'Sem Chapéu', description: 'Deixe o cabelo livre.', priceQ: 0, freeByDefault: true },
  { id: 'hat:cap', slot: 'hatStyle', value: 'cap', name: 'Boné de Treinador', description: 'Boné clássico com aba destacada.', priceQ: 240 },
  { id: 'hat:beanie', slot: 'hatStyle', value: 'beanie', name: 'Gorro Quentinho', description: 'Gorro de tricô para noites em Quimê.', priceQ: 280 },
  { id: 'hat:headband', slot: 'hatStyle', value: 'headband', name: 'Faixa Esportiva', description: 'Faixa de treino para batalhas.', priceQ: 220 },
  { id: 'hat:cat_ears', slot: 'hatStyle', value: 'cat_ears', name: 'Tiara Gatinho', description: 'Orelhinhas pixel art fofas.', priceQ: 520 },
  { id: 'hat:crown', slot: 'hatStyle', value: 'crown', name: 'Coroa Pixel Real', description: 'Coroa dourada exclusiva.', priceQ: 1200 },

  { id: 'glasses:none', slot: 'glassesStyle', value: 'none', name: 'Sem Óculos', description: 'Rosto limpo.', priceQ: 0, freeByDefault: true },
  { id: 'glasses:round', slot: 'glassesStyle', value: 'round', name: 'Óculos Redondos', description: 'Armação clássica intelectual.', priceQ: 260 },
  { id: 'glasses:shades', slot: 'glassesStyle', value: 'shades', name: 'Óculos Escuros', description: 'Estilo descolado para o verão.', priceQ: 350 },
  { id: 'glasses:visor', slot: 'glassesStyle', value: 'visor', name: 'Visor Cyber Neon', description: 'Visor luminoso estilo arcade.', priceQ: 780 },
];

export const FOSSIL_EXCHANGE_SPECIES = ['omanyte', 'kabuto', 'aerodactyl'] as const;

export function applyPizzaSnackToMonster(mon: QuimePocketMonsterSave): {
  applied: boolean;
  monster: QuimePocketMonsterSave;
  message: string;
} {
  if (mon.hp <= 0) {
    return { applied: false, monster: mon, message: `${mon.nickname} está desmaiado! Use um Revive.` };
  }
  const healedHp = Math.min(mon.maxHp, mon.hp + Math.max(35, Math.round(mon.maxHp * 0.45)));
  const restoredPps = mon.movePps.map((pp) => Math.max(pp, 10) + 4);
  return {
    applied: true,
    monster: {
      ...mon,
      hp: healedHp,
      status: 'none',
      movePps: restoredPps,
    },
    message: `${mon.nickname} devorou uma Pizza da PHP Extreme! Recuperou HP, PP e status!`,
  };
}
