import type { CharacterAvatarConfig } from '../../core/types/vault';
import { createNeutralRigPose, normalizeRigPose } from './avatarPoseEngine';
import { normalizeGachaNebulaConfig } from './gachaNebulaTypes';
import {
  AVATAR_BOTTOM_OUTFITS,
  AVATAR_FOOT_STYLES,
  AVATAR_HYBRID_TAILS,
  AVATAR_LEG_DETAILS,
  AVATAR_OUTERWEAR,
  AVATAR_PELVIS_SHAPES,
  AVATAR_TORSO_SHAPES,
} from './avatarCatalogs/bodyOutfitCatalog.ts';

export * from './avatarCatalogs/bodyOutfitCatalog.ts';

export type HairTypeCategory =
  | 'crespo'
  | 'trancas'
  | 'cacheado'
  | 'ondulado'
  | 'liso'
  | 'preso';

export type HairLengthCategory = 'curto' | 'medio' | 'longo';

export type CultureFilterTag =
  | 'todos'
  | 'afro'
  | 'asia'
  | 'sul_oriente'
  | 'indigena_latino'
  | 'alt_gotico'
  | 'moderno'
  | 'fantasia';

export const CULTURE_FILTER_CHIPS: Array<{ id: CultureFilterTag; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'afro', label: 'Afro' },
  { id: 'asia', label: 'Ásia' },
  { id: 'sul_oriente', label: 'Sul Ásia & Oriente' },
  { id: 'indigena_latino', label: 'Indígena & Latino' },
  { id: 'alt_gotico', label: 'Alt & Gótico' },
  { id: 'moderno', label: 'Moderno' },
  { id: 'fantasia', label: 'Fantasia' },
];

export interface AvatarOption {
  id: string;
  label: string;
  hairType?: HairTypeCategory;
  hairLength?: HairLengthCategory;
  culture?: Exclude<CultureFilterTag, 'todos'>;
}

export const HAIR_TYPE_FILTERS: Array<{ id: 'todos' | HairTypeCategory; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'crespo', label: 'Crespo / Afro' },
  { id: 'trancas', label: 'Tranças & Locs' },
  { id: 'cacheado', label: 'Cacheado' },
  { id: 'ondulado', label: 'Ondulado' },
  { id: 'liso', label: 'Liso' },
  { id: 'preso', label: 'Preso' },
];

export const HAIR_LENGTH_FILTERS: Array<{ id: 'todos' | HairLengthCategory; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'curto', label: 'Curto' },
  { id: 'medio', label: 'Médio' },
  { id: 'longo', label: 'Longo' },
];

const HAIR_LENGTH_ORDER: Record<HairLengthCategory, number> = {
  curto: 0,
  medio: 1,
  longo: 2,
};

export interface GroupedHairSection {
  typeId: HairTypeCategory;
  label: string;
  options: AvatarOption[];
}

export function filterAndGroupHairOptions(
  options: AvatarOption[],
  typeFilter: 'todos' | HairTypeCategory,
  lengthFilter: 'todos' | HairLengthCategory
): { noneOption: AvatarOption | null; groups: GroupedHairSection[] } {
  const noneOption = options.find((o) => o.id === 'nenhum') || null;
  const filtered = options.filter((o) => {
    if (o.id === 'nenhum') return false;
    if (typeFilter !== 'todos' && o.hairType !== typeFilter) return false;
    if (lengthFilter !== 'todos' && o.hairLength !== lengthFilter) return false;
    return true;
  });

  const groups: GroupedHairSection[] = [];
  for (const tf of HAIR_TYPE_FILTERS) {
    if (tf.id === 'todos') continue;
    const bucket = filtered
      .filter((o) => o.hairType === tf.id)
      .sort(
        (a, b) =>
          (a.hairLength ? HAIR_LENGTH_ORDER[a.hairLength] : 9) -
          (b.hairLength ? HAIR_LENGTH_ORDER[b.hairLength] : 9)
      );
    if (bucket.length > 0) {
      groups.push({ typeId: tf.id, label: tf.label, options: bucket });
    }
  }
  return { noneOption, groups };
}

export const AVATAR_RENDER_STYLES: AvatarOption[] = [
  { id: 'semi_realista', label: 'Semi-realista' },
  { id: 'ilustrado', label: 'Ilustrado' },
  { id: 'suave', label: 'Pintado Suave' },
  { id: 'hq', label: 'HQ / Graphic' },
  { id: 'chibi_gacha', label: 'Chibi / Gacha 2' },
  { id: 'sketch_traco', label: 'Esboço / Traço' },
  { id: 'anime_nitido', label: 'Anime Nítido' },
];

export const AVATAR_BODY_TYPES: AvatarOption[] = [
  { id: 'esguio', label: 'Esguio' },
  { id: 'padrao', label: 'Equilibrado' },
  { id: 'atletico', label: 'Atlético' },
  { id: 'robusto', label: 'Robusto' },
];

export const AVATAR_LIGHT_DIRS: AvatarOption[] = [
  { id: 'esquerda', label: 'Esquerda' },
  { id: 'direita', label: 'Direita' },
  { id: 'topo', label: 'Topo' },
  { id: 'frontal', label: 'Frontal' },
  { id: 'baixo', label: 'Dramática' },
];

export const AVATAR_EYE_GAZES: AvatarOption[] = [
  { id: 'centro', label: 'Centro' },
  { id: 'esquerda', label: 'Esquerda' },
  { id: 'direita', label: 'Direita' },
  { id: 'cima', label: 'Acima' },
  { id: 'baixo', label: 'Abaixo' },
];

export const AVATAR_AGE_DETAILS: AvatarOption[] = [
  { id: 'nenhum', label: 'Lisa' },
  { id: 'jovem', label: 'Expressiva' },
  { id: 'olheiras', label: 'Olheiras' },
  { id: 'sulco_suave', label: 'Marcada' },
  { id: 'maduro', label: 'Madura' },
  { id: 'veterano', label: 'Veterano' },
];

export const AVATAR_POSES: AvatarOption[] = [
  { id: 'neutro', label: 'Neutro' },
  { id: 'inclinado_esq', label: 'Inclinado Esq.' },
  { id: 'inclinado_dir', label: 'Inclinado Dir.' },
  { id: 'heroico', label: 'Heroico' },
  { id: 'timido', label: 'Tímido' },
  { id: 'pensativo', label: 'Pensativo' },
  { id: 'aceno', label: 'Descontraído' },
  { id: 'mistico', label: 'Flutuando' },
  { id: 'altivo', label: 'Altivo' },
  { id: 'espreita', label: 'À Espreita' },
];

export const AVATAR_FACE_SHAPES: AvatarOption[] = [
  { id: 'oval', label: 'Oval' },
  { id: 'suave', label: 'Suave' },
  { id: 'anime', label: 'Afilado' },
  { id: 'diamante', label: 'Diamante' },
  { id: 'angular', label: 'Esculpido' },
  { id: 'quadrado', label: 'Firme' },
  { id: 'coracao', label: 'Coração' },
  { id: 'redondo', label: 'Redondo' },
  { id: 'alongado', label: 'Alongado' },
  { id: 'chibi', label: 'Estilizado' },
  { id: 'gacha_redondo', label: 'Gacha Fofo' },
  { id: 'felino_afiado', label: 'Felino Afiado' },
  { id: 'suave_longo', label: 'Editorial Longo' },
  { id: 'robusto_firme', label: 'Heroico Largo' },
];

export const AVATAR_EARS: AvatarOption[] = [
  { id: 'humano', label: 'Humana' },
  { id: 'elfo', label: 'Elfo Pontuda' },
  { id: 'elfo_longo', label: 'Alto Elfo' },
  { id: 'caido', label: 'Elfo Longa Caída' },
  { id: 'gato', label: 'Felina (Gato)' },
  { id: 'lince', label: 'Felina (Lince)' },
  { id: 'lobo', label: 'Canina (Lobo)' },
  { id: 'raposa', label: 'Raposa' },
  { id: 'coelho', label: 'Coelho (Em Pé)' },
  { id: 'coelho_caido', label: 'Coelho (Caída)' },
  { id: 'morcego', label: 'Morcego' },
  { id: 'aquatico', label: 'Barbatanas / Sereia' },
  { id: 'emplumado', label: 'Emplumadas' },
  { id: 'draconico', label: 'Dracônica' },
  { id: 'cibernetico', label: 'Cibernética' },
  { id: 'oculto', label: 'Oculta' },
];

export const AVATAR_HAIR_BACK: AvatarOption[] = [
  { id: 'nenhum', label: 'Careca' },
  // Crespo / Afro (Curto -> Médio -> Longo)
  { id: 'raspado_redondo', label: 'Raspado Suave', hairType: 'crespo', hairLength: 'curto' },
  { id: 'taper_fade', label: 'Degradê / Taper', hairType: 'crespo', hairLength: 'curto' },
  { id: 'waves_360', label: 'Waves 360°', hairType: 'crespo', hairLength: 'curto' },
  { id: 'high_top_fade', label: 'High Top Fade', hairType: 'crespo', hairLength: 'curto' },
  { id: 'sponge_twists', label: 'Nudred / Esponja', hairType: 'crespo', hairLength: 'curto' },
  { id: 'afro_curto', label: 'Afro Curto (TWA)', hairType: 'crespo', hairLength: 'curto' },
  { id: 'afro_definido', label: 'Afro Definido', hairType: 'crespo', hairLength: 'medio' },
  { id: 'afro_puff', label: 'Afro Puff Alto', hairType: 'crespo', hairLength: 'medio' },
  { id: 'afro', label: 'Black Power', hairType: 'crespo', hairLength: 'medio' },
  { id: 'afro_grande', label: 'Black Power Coroa', hairType: 'crespo', hairLength: 'longo', culture: 'afro' },
  { id: 'fade_geometrico', label: 'Fade Geométrico', hairType: 'crespo', hairLength: 'curto', culture: 'afro' },
  { id: 'coques_afro_baixos', label: 'Coques Afro Baixos', hairType: 'crespo', hairLength: 'medio', culture: 'afro' },
  // Tranças, Twists & Locs (Curto -> Médio -> Longo)
  { id: 'nago_trancas', label: 'Tranças Nagô', hairType: 'trancas', hairLength: 'curto', culture: 'afro' },
  { id: 'flat_twists', label: 'Flat Twists', hairType: 'trancas', hairLength: 'curto', culture: 'afro' },
  { id: 'wicks_locs', label: 'Wicks / Locs Grossos', hairType: 'trancas', hairLength: 'medio', culture: 'afro' },
  { id: 'passion_twists', label: 'Passion Twists', hairType: 'trancas', hairLength: 'longo', culture: 'afro' },
  { id: 'boho_braids', label: 'Boho Braids', hairType: 'trancas', hairLength: 'longo', culture: 'afro' },
  { id: 'trancas_americas', label: 'Tranças Américas', hairType: 'trancas', hairLength: 'longo', culture: 'indigena_latino' },
  { id: 'tranca_sul_asia', label: 'Trança Longa Ombro', hairType: 'trancas', hairLength: 'longo', culture: 'sul_oriente' },
  { id: 'trancas_guerreiras', label: 'Tranças Guerreiras', hairType: 'trancas', hairLength: 'longo', culture: 'fantasia' },
  { id: 'ondulado_trancas_finas', label: 'Ondulado c/ Tranças', hairType: 'ondulado', hairLength: 'longo', culture: 'fantasia' },
  { id: 'longo_indigena', label: 'Longo Tradicional', hairType: 'liso', hairLength: 'longo', culture: 'indigena_latino' },
  { id: 'raspado_faixa_longa', label: 'Raspado c/ Faixa Longa', hairType: 'liso', hairLength: 'longo', culture: 'indigena_latino' },
  { id: 'coque_kanzashi', label: 'Coque Kanzashi', hairType: 'preso', hairLength: 'medio', culture: 'asia' },
  { id: 'wuxia_hanfu', label: 'Meio-Preso Wuxia', hairType: 'preso', hairLength: 'longo', culture: 'asia' },
  { id: 'camadas_coreano', label: 'Camadas Coreano', hairType: 'liso', hairLength: 'medio', culture: 'asia' },
  { id: 'deathhawk', label: 'Deathhawk Gótico', hairType: 'ondulado', hairLength: 'medio', culture: 'alt_gotico' },
  { id: 'liberty_spikes', label: 'Liberty Spikes Punk', hairType: 'liso', hairLength: 'medio', culture: 'alt_gotico' },
  { id: 'mullet_cyber', label: 'Mullet Cyber Punk', hairType: 'ondulado', hairLength: 'medio', culture: 'alt_gotico' },
  { id: 'bantu_knots', label: 'Bantu Knots', hairType: 'trancas', hairLength: 'curto' },
  { id: 'box_braids_curtas', label: 'Box Braids Curtas', hairType: 'trancas', hairLength: 'curto' },
  { id: 'dreads_curtos', label: 'Locs Curtos', hairType: 'trancas', hairLength: 'curto' },
  { id: 'fulani_braids', label: 'Fulani c/ Contas', hairType: 'trancas', hairLength: 'medio' },
  { id: 'twists_senegaleses', label: 'Twists Médios', hairType: 'trancas', hairLength: 'medio' },
  { id: 'dreads', label: 'Dreadlocks Médios', hairType: 'trancas', hairLength: 'medio' },
  { id: 'freeform_locs', label: 'Locs Freeform', hairType: 'trancas', hairLength: 'medio' },
  { id: 'trancas_duplas_longas', label: 'Tranças Duplas', hairType: 'trancas', hairLength: 'longo' },
  { id: 'trancas_box', label: 'Box Braids Longas', hairType: 'trancas', hairLength: 'longo' },
  { id: 'dreads_longos', label: 'Dreadlocks Longos', hairType: 'trancas', hairLength: 'longo' },
  { id: 'tranca_longa', label: 'Trança Lateral', hairType: 'trancas', hairLength: 'longo' },
  { id: 'viking', label: 'Tranças Viking', hairType: 'trancas', hairLength: 'longo' },
  // Cacheado (Curto -> Médio -> Longo)
  { id: 'cacheado_curto', label: 'Cacheado Curto', hairType: 'cacheado', hairLength: 'curto' },
  { id: 'cachos', label: 'Cacheado Médio', hairType: 'cacheado', hairLength: 'medio' },
  { id: 'cacheado_ombro', label: 'Cachos no Ombro', hairType: 'cacheado', hairLength: 'medio' },
  { id: 'cacheado_volumoso', label: 'Cacheado Volumoso', hairType: 'cacheado', hairLength: 'longo' },
  { id: 'cachos_cascata', label: 'Cachos Cascata', hairType: 'cacheado', hairLength: 'longo' },
  // Ondulado (Curto -> Médio -> Longo)
  { id: 'pixie_baguncado', label: 'Pixie Bagunçado', hairType: 'ondulado', hairLength: 'curto' },
  { id: 'chanel_pontas', label: 'Chanel Pontas Viradas', hairType: 'ondulado', hairLength: 'curto' },
  { id: 'shag_curto', label: 'Shag Curto', hairType: 'ondulado', hairLength: 'curto' },
  { id: 'ondulado_curto', label: 'Ondulado Curto', hairType: 'ondulado', hairLength: 'curto' },
  { id: 'ondulado_medio', label: 'Ondulado Médio', hairType: 'ondulado', hairLength: 'medio' },
  { id: 'mullet', label: 'Mullet', hairType: 'ondulado', hairLength: 'medio' },
  { id: 'wolfcut', label: 'Wolf Cut', hairType: 'ondulado', hairLength: 'medio' },
  { id: 'longo_ondulado', label: 'Ondulado Longo', hairType: 'ondulado', hairLength: 'longo' },
  // Liso (Curto -> Médio -> Longo)
  { id: 'curto', label: 'Curto Clássico', hairType: 'liso', hairLength: 'curto' },
  { id: 'undercut', label: 'Undercut', hairType: 'liso', hairLength: 'curto' },
  { id: 'espetado', label: 'Espetado', hairType: 'liso', hairLength: 'curto' },
  { id: 'pixie_espetado', label: 'Pixie Espetado', hairType: 'liso', hairLength: 'curto' },
  { id: 'bob', label: 'Chanel / Bob', hairType: 'liso', hairLength: 'curto' },
  { id: 'chanel_arredondado', label: 'Chanel Arredondado', hairType: 'liso', hairLength: 'curto' },
  { id: 'medio', label: 'Médio Reto', hairType: 'liso', hairLength: 'medio' },
  { id: 'repicado_medio', label: 'Repicado Médio', hairType: 'liso', hairLength: 'medio' },
  { id: 'assimetrico', label: 'Assimétrico', hairType: 'liso', hairLength: 'medio' },
  { id: 'longo_liso', label: 'Liso Longo', hairType: 'liso', hairLength: 'longo' },
  { id: 'longo_camadas', label: 'Longo Camadas', hairType: 'liso', hairLength: 'longo' },
  { id: 'longo_v', label: 'Longo em V', hairType: 'liso', hairLength: 'longo' },
  // Preso (Curto -> Médio -> Longo)
  { id: 'coque_alto', label: 'Coque Alto', hairType: 'preso', hairLength: 'curto' },
  { id: 'coque_baguncado', label: 'Coque Bagunçado', hairType: 'preso', hairLength: 'curto' },
  { id: 'coques_duplos', label: 'Coques Duplos', hairType: 'preso', hairLength: 'curto' },
  { id: 'rabo_alto', label: 'Rabo Alto', hairType: 'preso', hairLength: 'medio' },
  { id: 'rabo_lateral', label: 'Rabo Lateral', hairType: 'preso', hairLength: 'medio' },
  { id: 'rabo_baixo', label: 'Rabo Baixo', hairType: 'preso', hairLength: 'longo' },
  { id: 'rabo_trancado', label: 'Rabo Trançado', hairType: 'preso', hairLength: 'longo' },
  { id: 'maria_chiquinha', label: 'Maria-Chiquinha', hairType: 'preso', hairLength: 'longo' },
];

export const AVATAR_HAIR_FRONT: AvatarOption[] = [
  { id: 'nenhum', label: 'Sem Franja' },
  // Crespo / Afro
  { id: 'buzz', label: 'Raspado / Fade', hairType: 'crespo', hairLength: 'curto' },
  { id: 'afro_linha', label: 'Linha Afro / Taper', hairType: 'crespo', hairLength: 'curto' },
  { id: 'baby_hair', label: 'Baby Hair / Edges', hairType: 'crespo', hairLength: 'curto' },
  { id: 'sponge_frente', label: 'Nudred / Esponja', hairType: 'crespo', hairLength: 'curto' },
  { id: 'afro_franja', label: 'Franja Crespa 4C', hairType: 'crespo', hairLength: 'medio' },
  // Tranças, Twists & Locs
  { id: 'nago_frontal', label: 'Raiz Nagô', hairType: 'trancas', hairLength: 'curto' },
  { id: 'tranca_tiara', label: 'Trança Tiara', hairType: 'trancas', hairLength: 'curto' },
  { id: 'locs_curtos_frente', label: 'Locs Curtos', hairType: 'trancas', hairLength: 'curto' },
  { id: 'fulani_frontal', label: 'Fulani c/ Contas', hairType: 'trancas', hairLength: 'medio' },
  { id: 'twists_frente', label: 'Franja Twists', hairType: 'trancas', hairLength: 'medio' },
  { id: 'box_braids_frente', label: 'Franja Box Braids', hairType: 'trancas', hairLength: 'longo' },
  { id: 'dreads_frente', label: 'Franja de Locs', hairType: 'trancas', hairLength: 'longo' },
  // Cacheado
  { id: 'cachinhos', label: 'Cachinhos Curtos', hairType: 'cacheado', hairLength: 'curto' },
  { id: 'franja_enrolada', label: 'Cachos na Testa', hairType: 'cacheado', hairLength: 'curto' },
  { id: 'cachos_franja', label: 'Cachos Volumosos', hairType: 'cacheado', hairLength: 'medio' },
  { id: 'cachos_cortina', label: 'Cachos Cortina', hairType: 'cacheado', hairLength: 'longo' },
  // Ondulado
  { id: 'ondas', label: 'Ondas Suaves', hairType: 'ondulado', hairLength: 'curto' },
  { id: 'cortina_curta', label: 'Cortina Curta', hairType: 'ondulado', hairLength: 'curto' },
  { id: 'topete_baguncado', label: 'Topete Bagunçado', hairType: 'ondulado', hairLength: 'curto' },
  { id: 'cortina', label: 'Cortina Fluida', hairType: 'ondulado', hairLength: 'medio' },
  { id: 'franja_pluma', label: 'Em Pluma', hairType: 'ondulado', hairLength: 'medio' },
  { id: 'baguncada', label: 'Despojada', hairType: 'ondulado', hairLength: 'medio' },
  { id: 'franja_lateral_suave', label: 'Lateral Suave', hairType: 'ondulado', hairLength: 'medio' },
  { id: 'franja_ondulada_longa', label: 'Ondas Longas', hairType: 'ondulado', hairLength: 'longo' },
  // Liso
  { id: 'penteado_tras', label: 'Para Trás', hairType: 'liso', hairLength: 'curto' },
  { id: 'entradas_marcadas', label: 'Puxado c/ Entradas', hairType: 'liso', hairLength: 'curto' },
  { id: 'topete', label: 'Topete', hairType: 'liso', hairLength: 'curto' },
  { id: 'curta_v', label: 'Curta em V', hairType: 'liso', hairLength: 'curto' },
  { id: 'franja_coracao', label: 'Em V / Coração', hairType: 'liso', hairLength: 'curto' },
  { id: 'arco', label: 'Micro Arqueada', hairType: 'liso', hairLength: 'curto' },
  { id: 'reta', label: 'Reta Clássica', hairType: 'liso', hairLength: 'medio' },
  { id: 'franja_rala', label: 'Rala / Wispy', hairType: 'liso', hairLength: 'medio' },
  { id: 'repartida', label: 'Repartida', hairType: 'liso', hairLength: 'medio' },
  { id: 'desfiada', label: 'Desfiada / Wolf', hairType: 'liso', hairLength: 'medio' },
  { id: 'espetada', label: 'Espetada', hairType: 'liso', hairLength: 'medio' },
  { id: 'mecha_central', label: 'Mecha Central', hairType: 'liso', hairLength: 'medio' },
  { id: 'dupla_ponta', label: 'Mechas em Gancho', hairType: 'liso', hairLength: 'medio' },
  { id: 'lateral_esq', label: 'Lateral Esq.', hairType: 'liso', hairLength: 'longo' },
  { id: 'lateral_dir', label: 'Lateral Dir.', hairType: 'liso', hairLength: 'longo' },
  { id: 'hime', label: 'Hime Cut', hairType: 'liso', hairLength: 'longo' },
  { id: 'emo', label: 'Longa sobre Olho', hairType: 'liso', hairLength: 'longo' },
  { id: 'mista', label: 'Assimétrica Longa', hairType: 'liso', hairLength: 'longo' },
];

export const AVATAR_HAIR_SIDE: AvatarOption[] = [
  { id: 'nenhum', label: 'Nenhum' },
  // Crespo / Afro
  { id: 'undercut_raspado', label: 'Fade / Raspado', hairType: 'crespo', hairLength: 'curto' },
  { id: 'baby_hair_lat', label: 'Edges Laterais', hairType: 'crespo', hairLength: 'curto' },
  { id: 'afro_lateral', label: 'Volume Afro', hairType: 'crespo', hairLength: 'curto' },
  // Tranças, Twists & Locs
  { id: 'twists_lat', label: 'Twists Laterais', hairType: 'trancas', hairLength: 'medio' },
  { id: 'fulani_lat', label: 'Fulani c/ Contas', hairType: 'trancas', hairLength: 'medio' },
  { id: 'dreads_lat', label: 'Locs Laterais', hairType: 'trancas', hairLength: 'longo' },
  { id: 'trancas', label: 'Box Braids', hairType: 'trancas', hairLength: 'longo' },
  { id: 'tranca_dupla_contas', label: 'Tranças Grossas', hairType: 'trancas', hairLength: 'longo' },
  // Cacheado
  { id: 'enrolado', label: 'Cachos Médios', hairType: 'cacheado', hairLength: 'medio' },
  { id: 'cachos_longos_lat', label: 'Cachos Longos', hairType: 'cacheado', hairLength: 'longo' },
  { id: 'espiral_lateral', label: 'Espirais Laterais', hairType: 'cacheado', hairLength: 'longo' },
  // Ondulado
  { id: 'pluma', label: 'Em Pluma', hairType: 'ondulado', hairLength: 'curto' },
  { id: 'ponta_virada', label: 'Pontas Viradas', hairType: 'ondulado', hairLength: 'curto' },
  { id: 'desfiado_lat', label: 'Repicado Wolf', hairType: 'ondulado', hairLength: 'medio' },
  { id: 'mecha_grossa_curva', label: 'Mechas Curvas', hairType: 'ondulado', hairLength: 'medio' },
  { id: 'ondulado_lat', label: 'Ondas Longas', hairType: 'ondulado', hairLength: 'longo' },
  // Liso
  { id: 'fio_fino_curto', label: 'Fios Finos Curtos', hairType: 'liso', hairLength: 'curto' },
  { id: 'curto_ponta', label: 'Chanel / Pontas', hairType: 'liso', hairLength: 'curto' },
  { id: 'hime_curto', label: 'Hime Curto', hairType: 'liso', hairLength: 'curto' },
  { id: 'fino', label: 'Mechas Finas', hairType: 'liso', hairLength: 'medio' },
  { id: 'hime', label: 'Corte Hime', hairType: 'liso', hairLength: 'medio' },
  { id: 'mecha_unica', label: 'Mecha Única', hairType: 'liso', hairLength: 'medio' },
  { id: 'aberto', label: 'Aberto', hairType: 'liso', hairLength: 'medio' },
  { id: 'volumoso', label: 'Volumoso', hairType: 'liso', hairLength: 'medio' },
  { id: 'assimetrico', label: 'Assimétrico', hairType: 'liso', hairLength: 'longo' },
  { id: 'assimetrico_unico_longo', label: 'Mecha Única Longa', hairType: 'liso', hairLength: 'longo' },
  { id: 'longo', label: 'Mechas Longas', hairType: 'liso', hairLength: 'longo' },
  { id: 'mecha_listrada', label: 'Mechas Listradas', hairType: 'liso', hairLength: 'longo' },
  // Preso
  { id: 'presilhas', label: 'Com Fitas', hairType: 'preso', hairLength: 'medio' },
];

export const AVATAR_HAIR_AHOGE: AvatarOption[] = [
  { id: 'nenhum', label: 'Nenhum' },
  // Crespo / Afro
  { id: 'afro_puff_topo', label: 'Afro Puff Topo', hairType: 'crespo', hairLength: 'medio' },
  { id: 'afro_puff_duplo', label: 'Afro Puffs Duplos', hairType: 'crespo', hairLength: 'medio' },
  // Tranças, Twists & Locs
  { id: 'bantu_topo', label: 'Bantu Knots Topo', hairType: 'trancas', hairLength: 'curto' },
  { id: 'tranca_coroa', label: 'Coroa de Trança', hairType: 'trancas', hairLength: 'curto' },
  { id: 'coques_trancados', label: 'Coques Trançados', hairType: 'trancas', hairLength: 'curto' },
  { id: 'locs_pineapple', label: 'Locs Pineapple', hairType: 'trancas', hairLength: 'medio' },
  { id: 'trancas_maria_chiquinha', label: 'Tranças Duplas Topo', hairType: 'trancas', hairLength: 'medio' },
  { id: 'trancao_baixo', label: 'Trança Grossa Baixa', hairType: 'trancas', hairLength: 'longo' },
  // Cacheado
  { id: 'maria_chiquinha_cacheada', label: 'Puffs Cacheados', hairType: 'cacheado', hairLength: 'longo' },
  // Ondulado
  { id: 'coroa_desfiada', label: 'Topo Desfiado', hairType: 'ondulado', hairLength: 'curto' },
  // Liso
  { id: 'curvo', label: 'Ahoge Curvo', hairType: 'liso', hairLength: 'curto' },
  { id: 'duplo', label: 'Ahoge Duplo', hairType: 'liso', hairLength: 'curto' },
  { id: 'coracao', label: 'Ahoge Coração', hairType: 'liso', hairLength: 'curto' },
  { id: 'raio', label: 'Ahoge Raio', hairType: 'liso', hairLength: 'curto' },
  { id: 'folha', label: 'Broto', hairType: 'liso', hairLength: 'curto' },
  { id: 'espiga', label: 'Espetado Topo', hairType: 'liso', hairLength: 'curto' },
  { id: 'antena', label: 'Fio Solto', hairType: 'liso', hairLength: 'curto' },
  // Preso
  { id: 'meio_coque', label: 'Meio-Coque', hairType: 'preso', hairLength: 'curto' },
  { id: 'coque_lateral', label: 'Coque Lateral', hairType: 'preso', hairLength: 'curto' },
  { id: 'coque_baguncado', label: 'Coque Bagunçado', hairType: 'preso', hairLength: 'medio' },
  { id: 'coques_duplos', label: 'Coques Duplos', hairType: 'preso', hairLength: 'medio' },
  { id: 'rabo_alto_topo', label: 'Rabo Alto Topo', hairType: 'preso', hairLength: 'medio' },
  { id: 'rabo_lateral_topo', label: 'Rabo Lateral Fluido', hairType: 'preso', hairLength: 'medio' },
  { id: 'rabo_baixo_topo', label: 'Rabo Baixo Solto', hairType: 'preso', hairLength: 'longo' },
  { id: 'maria_chiquinha_alta', label: 'Maria-Chiquinha Alta', hairType: 'preso', hairLength: 'longo' },
];

export const AVATAR_HAIR_COLOR_MODES: AvatarOption[] = [
  { id: 'solido', label: 'Cor Única' },
  { id: 'mechas_frontais', label: 'Mechas Frontais' },
  { id: 'ombre', label: 'Pontas Ombré' },
  { id: 'meio_a_meio', label: 'Meio a Meio' },
  { id: 'mechas_internas', label: 'Mechas Internas' },
];

export const AVATAR_HAIR_STREAKS: AvatarOption[] = [
  { id: 'nenhum', label: 'Nenhuma' },
  { id: 'mecha_esq', label: 'Mecha Esq.' },
  { id: 'mecha_dir', label: 'Mecha Dir.' },
  { id: 'frontal_dupla', label: 'Frontal Dupla' },
  { id: 'bicolor', label: 'Meio a Meio' },
  { id: 'grisalho', label: 'Têmporas' },
];

export const AVATAR_HYBRID_HORNS: AvatarOption[] = [
  { id: 'nenhum', label: 'Nenhum' },
  { id: 'chifres_demo', label: 'Demônio Curvos' },
  { id: 'chifres_oni', label: 'Chifres Retos / Oni' },
  { id: 'galhada', label: 'Galhada de Cervo' },
  { id: 'chifres_carneiro', label: 'Carneiro Espiralado' },
  { id: 'chifres_cristal', label: 'Cristal / Obsidiana' },
  { id: 'aureola_astral', label: 'Auréola Astral' },
  { id: 'coroa_metal', label: 'Coroa Metálica' },
  { id: 'coroa_espinhos', label: 'Coroa de Espinhos' },
];

export const AVATAR_HYBRID_WINGS: AvatarOption[] = [
  { id: 'nenhum', label: 'Nenhum' },
  { id: 'asas_anjo', label: 'Asas Ave / Anjo' },
  { id: 'asas_corvo', label: 'Asas Negras / Corvo' },
  { id: 'asas_morcego', label: 'Asas Morcego / Dragão' },
  { id: 'asas_fada', label: 'Asas Fada Translúcida' },
  { id: 'asas_inseto', label: 'Asas Inseto / Libélula' },
  { id: 'gola_plumas', label: 'Gola de Plumas' },
  { id: 'chamas_etereas', label: 'Chamas Etéreas' },
];

export const AVATAR_HYBRID_MARKS: AvatarOption[] = [
  { id: 'nenhum', label: 'Nenhum' },
  { id: 'terceiro_olho', label: 'Terceiro Olho' },
  { id: 'olhos_bochecha', label: 'Olhos nas Bochechas' },
  { id: 'runas_brilho', label: 'Runas Brilhantes' },
  { id: 'tribal_brilho', label: 'Tribal Luminoso' },
  { id: 'escamas_sutis', label: 'Escamas Faciais' },
  { id: 'sardas_estelares', label: 'Sardas Estelares' },
  { id: 'cicatriz_dupla', label: 'Cicatrizes Marcadas' },
];

export const AVATAR_HYBRID_FANGS: AvatarOption[] = [
  { id: 'nenhum', label: 'Sem Presas' },
  { id: 'presas', label: 'Presas Sutis' },
  { id: 'caninos_longos', label: 'Caninos Salientes' },
];

export const AVATAR_EYES: AvatarOption[] = [
  { id: 'realista', label: 'Amendoado' },
  { id: 'brilhante', label: 'Expressivo' },
  { id: 'suave', label: 'Suave' },
  { id: 'intenso', label: 'Intenso' },
  { id: 'encapuzado', label: 'Encapuzado' },
  { id: 'felino', label: 'Felino' },
  { id: 'determinado', label: 'Firme' },
  { id: 'duro', label: 'Afiado' },
  { id: 'sereno', label: 'Sereno' },
  { id: 'sonolento', label: 'Sonolento' },
  { id: 'melancolico', label: 'Melancólico' },
  { id: 'meigo', label: 'Doce' },
  { id: 'cilios', label: 'Cílios Longos' },
  { id: 'grande_gacha', label: 'Estilizado' },
  { id: 'estreito', label: 'Místico' },
  { id: 'surpreso', label: 'Surpreso' },
  { id: 'alegre', label: 'Sorridente' },
  { id: 'piscando', label: 'Piscando' },
  { id: 'fechado', label: 'Fechado' },
  { id: 'arco', label: 'Arqueado' },
  { id: 'vazio', label: 'Espectral' },
  { id: 'redondo', label: 'Botão' },
  { id: 'gacha_brilho', label: 'Gacha Brilhante' },
  { id: 'gacha_estrela', label: 'Gacha Radiante' },
  { id: 'anime_foco', label: 'Anime Focado' },
  { id: 'picrew_doce', label: 'Picrew Doce' },
  { id: 'fechado_feliz', label: 'Sorrindo Curvo' },
  { id: 'olho_clinico', label: 'Olho Clínico' },
  { id: 'hetero_brilho', label: 'Luminoso' },
  { id: 'semicerrado', label: 'Semicerrado' },
];

export const AVATAR_PUPILS: AvatarOption[] = [
  { id: 'padrao', label: 'Natural' },
  { id: 'brilho', label: 'Estrelado' },
  { id: 'gato', label: 'Fenda Felina' },
  { id: 'fenda_dragao', label: 'Dragão' },
  { id: 'estrela', label: 'Estrela' },
  { id: 'coracao', label: 'Coração' },
  { id: 'diamante', label: 'Losango' },
  { id: 'anel', label: 'Anel' },
  { id: 'duplo_anel', label: 'Duplo Anel' },
  { id: 'cruz', label: 'Cruz' },
  { id: 'mira', label: 'Mira Cyber' },
  { id: 'floral', label: 'Floral' },
  { id: 'espiral', label: 'Espiral' },
  { id: 'nenhum', label: 'Cego / Pálido' },
  { id: 'lua', label: 'Lua Crescente' },
  { id: 'sol', label: 'Sol Radiante' },
  { id: 'engrenagem', label: 'Engrenagem' },
  { id: 'infinito', label: 'Infinito' },
  { id: 'gota', label: 'Gota Cristalina' },
  { id: 'chama', label: 'Chama' },
];

export const AVATAR_EYEBROWS: AvatarOption[] = [
  { id: 'realista', label: 'Natural' },
  { id: 'suave', label: 'Suave' },
  { id: 'reta', label: 'Reta' },
  { id: 'arqueada', label: 'Arqueada' },
  { id: 'levantada', label: 'Cética' },
  { id: 'brava', label: 'Firme' },
  { id: 'triste', label: 'Preocupada' },
  { id: 'ondulada', label: 'Expressiva' },
  { id: 'grossa', label: 'Espessa' },
  { id: 'fina', label: 'Fina' },
  { id: 'curta', label: 'Curta' },
  { id: 'corte', label: 'Com Corte' },
  { id: 'duplo_corte', label: 'Duplo Corte' },
  { id: 'nenhuma', label: 'Oculta' },
  { id: 'picrew_curta', label: 'Picrew Curta' },
  { id: 'gacha_alta', label: 'Gacha Alta' },
  { id: 'dupla_fina', label: 'Elegante Fina' },
  { id: 'serena_reta', label: 'Serena Reta' },
  { id: 'dramatica', label: 'Dramática' },
  { id: 'corte_triplo', label: 'Triplo Corte' },
];

export const AVATAR_NOSES: AvatarOption[] = [
  { id: 'classico', label: 'Clássico' },
  { id: 'suave', label: 'Suave' },
  { id: 'fino', label: 'Afilado' },
  { id: 'curvo', label: 'Arrebitado' },
  { id: 'aquilino', label: 'Aquilino' },
  { id: 'romano', label: 'Marcante' },
  { id: 'largo', label: 'Largo' },
  { id: 'botao', label: 'Botão' },
  { id: 'sombra', label: 'Sombra' },
  { id: 'traco', label: 'Minimalista' },
  { id: 'ponto', label: 'Delicado' },
  { id: 'nenhum', label: 'Oculto' },
  { id: 'anime_sombra', label: 'Anime Sombra' },
  { id: 'gacha_min', label: 'Gacha Mínimo' },
  { id: 'sculpt_largo', label: 'Esculpido Largo' },
  { id: 'pontudo', label: 'Pontudo' },
];

export const AVATAR_MOUTHS: AvatarOption[] = [
  { id: 'meio_sorriso', label: 'Meio Sorriso' },
  { id: 'sorriso', label: 'Sorriso' },
  { id: 'confiante', label: 'Confiante' },
  { id: 'sereno_labios', label: 'Lábios Cheios' },
  { id: 'neutro', label: 'Neutro' },
  { id: 'calmo', label: 'Calmo' },
  { id: 'serio', label: 'Sério' },
  { id: 'determinado', label: 'Cerrado' },
  { id: 'ladino', label: 'De Lado' },
  { id: 'batom', label: 'Marcado' },
  { id: 'aberto', label: 'Radiante' },
  { id: 'risada', label: 'Gargalhada' },
  { id: 'presa', label: 'Com Presa' },
  { id: 'triste', label: 'Melancólico' },
  { id: 'surpreso', label: 'Surpreso' },
  { id: 'beicinho', label: 'Beicinho' },
  { id: 'gato', label: 'Gatinho :3' },
  { id: 'lingua', label: 'Língua' },
  { id: 'ondulado', label: 'Nervoso' },
  { id: 'assobio', label: 'Assobio' },
  { id: 'sorriso_gacha', label: 'Gacha Alegre' },
  { id: 'sorriso_dente', label: 'Sorriso Largo' },
  { id: 'beijo', label: 'Beijo' },
  { id: 'bocejo', label: 'Bocejo' },
  { id: 'sorriso_suave', label: 'Sorriso Suave' },
  { id: 'mordida', label: 'Mordendo Lábio' },
  { id: 'dupla_presa', label: 'Dupla Presa' },
  { id: 'chibi_o', label: 'Chibi Surpreso' },
];

export const AVATAR_FACIAL_HAIR: AvatarOption[] = [
  { id: 'nenhum', label: 'Nenhuma' },
  { id: 'por_fazer', label: 'Por Fazer' },
  { id: 'costeletas', label: 'Costeletas' },
  { id: 'bigode_fino', label: 'Bigode Fino' },
  { id: 'bigode_cheio', label: 'Bigode Cheio' },
  { id: 'cavanhaque', label: 'Cavanhaque' },
  { id: 'mosqueteiro', label: 'Mosqueteiro' },
  { id: 'barba_curta', label: 'Barba Curta' },
  { id: 'barba_cheia', label: 'Barba Cheia' },
  { id: 'barba_pontuda', label: 'Barba Real' },
  { id: 'barba_lenhador', label: 'Lenhador' },
  { id: 'tranca_barba', label: 'Barba Nórdica' },
  { id: 'bigode_curvo', label: 'Bigode Curvo' },
  { id: 'cavanhaque_duplo', label: 'Cavanhaque Duplo' },
  { id: 'costeletas_longas', label: 'Costeletas Longas' },
  { id: 'barba_aparada', label: 'Barba Aparada' },
];

export const AVATAR_MAKEUP: AvatarOption[] = [
  { id: 'nenhum', label: 'Nenhuma' },
  { id: 'delineado', label: 'Delineado' },
  { id: 'esfumado', label: 'Esfumado' },
  { id: 'sombra_suave', label: 'Sombra Suave' },
  { id: 'sombra_dourada', label: 'Iluminada' },
  { id: 'gotico', label: 'Gótico' },
  { id: 'glitter', label: 'Brilho Facial' },
  { id: 'pintura_guerra', label: 'Guerra' },
  { id: 'tribal', label: 'Tribal' },
  { id: 'teatral', label: 'Arlequim' },
  { id: 'lagrima_dourada', label: 'Lágrima Ouro' },
  { id: 'cyber_linhas', label: 'Implantes' },
  { id: 'blush_gacha', label: 'Blush Gacha' },
  { id: 'delineado_asa', label: 'Gatinho Longo' },
  { id: 'sombra_neon', label: 'Sombra Néon' },
  { id: 'estrela_olho', label: 'Estrela Orbital' },
];

export const AVATAR_FACE_MARKS: AvatarOption[] = [
  { id: 'nenhum', label: 'Nenhum' },
  { id: 'sardas', label: 'Sardas' },
  { id: 'cicatriz_olho', label: 'Cicatriz Olho' },
  { id: 'cicatriz_nariz', label: 'Cicatriz Nariz' },
  { id: 'cicatriz_labio', label: 'Cicatriz Lábio' },
  { id: 'cicatriz_bochecha', label: 'Cicatriz Rosto' },
  { id: 'cicatriz_x', label: 'Cicatriz X' },
  { id: 'bandaid', label: 'Curativo Nariz' },
  { id: 'vitiligo', label: 'Vitiligo Clássico', culture: 'moderno' },
  { id: 'vitiligo_suave', label: 'Vitiligo Suave', culture: 'moderno' },
  { id: 'vitiligo_rosto', label: 'Vitiligo Assimétrico', culture: 'moderno' },
  { id: 'vitiligo_corpo', label: 'Vitiligo Rosto & Corpo', culture: 'moderno' },
  { id: 'grafismo_indigena', label: 'Grafismo Jenipapo', culture: 'indigena_latino' },
  { id: 'bindi_tilak', label: 'Bindi / Tilak', culture: 'sul_oriente' },
  { id: 'henna_mehndi', label: 'Henna / Mehndi Mãos', culture: 'sul_oriente' },
  { id: 'pinta_olho', label: 'Pinta Olho' },
  { id: 'pinta_boca', label: 'Pinta Boca' },
  { id: 'runas', label: 'Runas Arcanas' },
  { id: 'lua_testa', label: 'Lua na Testa' },
  { id: 'olho_terceiro', label: 'Terceiro Olho' },
  { id: 'escamas', label: 'Escamas' },
  { id: 'rachaduras', label: 'Fissuras' },
  { id: 'coracao_bochecha', label: 'Coração' },
  { id: 'estrela_bochecha', label: 'Estrela' },
  { id: 'lagrimas', label: 'Lágrimas' },
  { id: 'blush_coracao', label: 'Adesivo Coração' },
  { id: 'blush_fita', label: 'Curativo Bochecha' },
  { id: 'tatuagem_tribo', label: 'Marca Tribal' },
  { id: 'garras', label: 'Marcas de Garra' },
  { id: 'estrelinhas', label: 'Constelação' },
  { id: 'borboleta', label: 'Símbolo Solar' },
];

export const AVATAR_FACE_DETAILS: AvatarOption[] = [
  { id: 'nenhum', label: 'Nenhum' },
  { id: 'sardas_leves', label: 'Sardas Leves' },
  { id: 'sardas_intensas', label: 'Sardas Cheias' },
  { id: 'rubor_nariz', label: 'Rubor Nariz' },
  { id: 'pinta_olho', label: 'Pinta Olho' },
  { id: 'pinta_boca', label: 'Pinta Lábio' },
  { id: 'pinta_pescoco', label: 'Pinta Pescoço' },
  { id: 'tatuagem_pescoco', label: 'Tattoo Pescoço' },
  { id: 'piercing_nariz', label: 'Piercing Nariz' },
  { id: 'piercing_septo', label: 'Septo' },
  { id: 'piercing_sobrancelha', label: 'Sobrancelha' },
  { id: 'piercing_labio', label: 'Piercing Lábio' },
  { id: 'sardas_douradas', label: 'Sardas Douradas' },
  { id: 'piercing_duplo', label: 'Labret Duplo' },
  { id: 'piercing_ponte', label: 'Bridge Nariz' },
  { id: 'pinta_testa', label: 'Bindi / Joia' },
  { id: 'rubor_bochecha', label: 'Brilho Bochecha' },
  { id: 'brilho_nariz', label: 'Iluminador Nariz', culture: 'moderno' },
  { id: 'aparelho_auditivo', label: 'Aparelho Auditivo', culture: 'moderno' },
  { id: 'bandaid_bochecha', label: 'Band-aid Bochecha', culture: 'moderno' },
];

export const AVATAR_OUTFITS: AvatarOption[] = [
  { id: 'nenhum', label: 'Sem roupa (Manequim)' },
  { id: 'camiseta', label: 'Camiseta Básica' },
  { id: 'camiseta_oversized', label: 'Camiseta Oversized' },
  { id: 'camiseta_estampada', label: 'Camiseta Estampada' },
  { id: 'regata', label: 'Regata Justa' },
  { id: 'regata_alcinha', label: 'Alcinha' },
  { id: 'cropped', label: 'Cropped Estilizado' },
  { id: 'gola_alta', label: 'Gola Alta' },
  { id: 'listrada_gola', label: 'Listrada Gola Alta' },
  { id: 'camisa_aberta', label: 'Camisa Social' },
  { id: 'camisa_vitoriana', label: 'Vitoriana c/ Babados' },
  { id: 'moletom', label: 'Moletom / Hoodie' },
  { id: 'sueter', label: 'Suéter Oversized' },
  { id: 'ombro_caido', label: 'Ombro Caído' },
  { id: 'corset', label: 'Corset Estruturado' },
  { id: 'tunica', label: 'Túnica RPG' },
  { id: 'peitoral_tatico', label: 'Peitoral Tático' },
  { id: 'decote_v', label: 'Decote V' },
  { id: 'gola_corrente', label: 'Gola c/ Corrente' },
  { id: 'jaqueta', label: 'Jaqueta' },
  { id: 'couro', label: 'Casaco Couro' },
  { id: 'trench', label: 'Sobretudo' },
  { id: 'blazer', label: 'Blazer' },
  { id: 'colegial', label: 'Colegial' },
  { id: 'esportivo', label: 'Esportivo' },
  { id: 'vestido', label: 'Vestido Casual' },
  { id: 'vestido_gotico', label: 'Vestido Gótico' },
  { id: 'vestido_longo', label: 'Vestido Longo Fluido' },
  { id: 'macacao_utilitario', label: 'Macacão Utilitário' },
  { id: 'mago', label: 'Robe / Manto Mago' },
  { id: 'gotico', label: 'Vitoriano' },
  { id: 'realeza', label: 'Realeza' },
  { id: 'sacerdote', label: 'Clérigo' },
  { id: 'armadura', label: 'Armadura' },
  { id: 'paladino', label: 'Paladino' },
  { id: 'assassino', label: 'Assassino' },
  { id: 'pirata', label: 'Corsário' },
  { id: 'militar', label: 'Oficial' },
  { id: 'kimono', label: 'Kimono / Yukata', culture: 'asia' },
  { id: 'samurai', label: 'Samurai', culture: 'asia' },
  { id: 'cyber', label: 'Cyber Tech', culture: 'alt_gotico' },
  // Expansão Cultural & Subculturas
  { id: 'dashiki', label: 'Dashiki Geométrico', culture: 'afro' },
  { id: 'agbada', label: 'Agbada / Boubou', culture: 'afro' },
  { id: 'bata_rendada', label: 'Bata Rendada Afro', culture: 'afro' },
  { id: 'kaftan_bordado', label: 'Kaftan Bordado', culture: 'afro' },
  { id: 'hanfu_fluido', label: 'Hanfu Fluido', culture: 'asia' },
  { id: 'qipao_cheongsam', label: 'Qipao / Cheongsam', culture: 'asia' },
  { id: 'hanbok_jeogori', label: 'Hanbok Jeogori', culture: 'asia' },
  { id: 'saree_choli', label: 'Saree Drapeado', culture: 'sul_oriente' },
  { id: 'kurta_sherwani', label: 'Kurta / Sherwani', culture: 'sul_oriente' },
  { id: 'abaya_fluida', label: 'Abaya Fluida', culture: 'sul_oriente' },
  { id: 'tunica_keffiyeh', label: 'Túnica c/ Keffiyeh', culture: 'sul_oriente' },
  { id: 'poncho_andino', label: 'Poncho Andino', culture: 'indigena_latino' },
  { id: 'huipil_bordado', label: 'Huipil Bordado', culture: 'indigena_latino' },
  { id: 'blusa_arrastao', label: 'Blusa Arrastão Alt', culture: 'alt_gotico' },
  { id: 'blusa_bufante_espartilho', label: 'Bufante Cottagecore', culture: 'fantasia' },
  { id: 'moletom_cropped', label: 'Moletom Cropped', culture: 'moderno' },
  { id: 'tunica_elfica', label: 'Túnica Élfica', culture: 'fantasia' },
];

export const AVATAR_FULL_PIECES: AvatarOption[] = [
  { id: 'nenhum', label: 'Nenhuma' },
  { id: 'vestido', label: 'Vestido Casual' },
  { id: 'vestido_gotico', label: 'Vestido Gótico' },
  { id: 'vestido_longo', label: 'Vestido Longo Fluido' },
  { id: 'macacao_utilitario', label: 'Macacão Utilitário' },
  { id: 'mago', label: 'Robe / Manto Mago' },
];

export const AVATAR_COLLARS: AvatarOption[] = [
  { id: 'nenhum', label: 'Nenhum' },
  { id: 'cardiga', label: 'Cardigã Aberto' },
  { id: 'blazer_floral', label: 'Blazer Floral' },
  { id: 'blazer_aberto', label: 'Blazer Liso' },
  { id: 'jaqueta_gola', label: 'Jaqueta Gola' },
  { id: 'flanela', label: 'Flanela Xadrez' },
  { id: 'moletom_bicolor', label: 'Moletom Bicolor' },
  { id: 'moletom_ziper', label: 'Moletom Zíper' },
  { id: 'moletom_ombro', label: 'Moletom Aberto' },
  { id: 'camada_decote', label: 'Blusa Sobreposta' },
  { id: 'colete_floral', label: 'Colete Floral' },
  { id: 'colete_trico', label: 'Colete Tricô' },
  { id: 'suspensorios', label: 'Suspensórios' },
  { id: 'cinto_cintura', label: 'Faixa / Cinto' },
  { id: 'ombro_unico', label: 'Ombro Único' },
  { id: 'avental_babado', label: 'Avental Babado' },
  { id: 'uniforme_botoes', label: 'Uniforme Botões' },
  { id: 'capa', label: 'Capa Longa' },
  { id: 'corrente_capa', label: 'Capa c/ Broche' },
  { id: 'capuz', label: 'Capuz Baixo' },
  { id: 'manto_pele', label: 'Gola de Pele' },
  { id: 'manto_dragao', label: 'Gola Alta Real' },
  { id: 'cachecol', label: 'Cachecol' },
  { id: 'cachecol_tricot', label: 'Cachecol Grosso' },
  { id: 'xale', label: 'Xale' },
  { id: 'estola', label: 'Estola Rúnica' },
  { id: 'cinto_peito', label: 'Bandoleira' },
  { id: 'ombreira', label: 'Ombreiras' },
  { id: 'gargantilha_laco', label: 'Jabô' },
  { id: 'laco', label: 'Laço' },
  { id: 'gravata', label: 'Gravata' },
  { id: 'bandana', label: 'Bandana' },
];

export const AVATAR_ARM_POSES: AvatarOption[] = [
  { id: 'solto', label: 'Solto' },
  { id: 'cintura', label: 'Na Cintura' },
  { id: 'peito', label: 'No Peito' },
  { id: 'aceno', label: 'Acenando' },
  { id: 'pensativo', label: 'No Queixo' },
  { id: 'apontando', label: 'Estendido' },
  { id: 'saudacao', label: 'Saudação' },
  { id: 'magia', label: 'Conjurando' },
  { id: 'guarda', label: 'Em Guarda' },
  { id: 'oculto', label: 'Atrás / Oculto' },
];

export const AVATAR_HAND_POSES: AvatarOption[] = [
  { id: 'aberta', label: 'Aberta' },
  { id: 'punho', label: 'Punho' },
  { id: 'paz', label: 'Paz (V)' },
  { id: 'apontando', label: 'Apontando' },
  { id: 'garra', label: 'Garra' },
  { id: 'segurando', label: 'Segurando' },
  { id: 'joia', label: 'Joinha' },
  { id: 'coracao', label: 'Coração' },
];

export const AVATAR_ARM_POSE_PRESETS: Array<{
  id: string;
  label: string;
  patch: Partial<CharacterAvatarConfig>;
}> = [
  { id: 'natural', label: 'Natural', patch: { armPoseLeft: 'solto', armPoseRight: 'solto', handPoseLeft: 'aberta', handPoseRight: 'aberta' } },
  { id: 'cintura', label: 'Confiante', patch: { armPoseLeft: 'cintura', armPoseRight: 'cintura', handPoseLeft: 'aberta', handPoseRight: 'aberta' } },
  { id: 'aceno', label: 'Aceno', patch: { armPoseLeft: 'solto', armPoseRight: 'aceno', handPoseLeft: 'aberta', handPoseRight: 'aberta' } },
  { id: 'paz', label: 'Paz & Amor', patch: { armPoseLeft: 'cintura', armPoseRight: 'aceno', handPoseLeft: 'aberta', handPoseRight: 'paz' } },
  { id: 'pensativo', label: 'Pensativo', patch: { armPoseLeft: 'peito', armPoseRight: 'pensativo', handPoseLeft: 'aberta', handPoseRight: 'apontando' } },
  { id: 'guarda', label: 'Em Guarda', patch: { armPoseLeft: 'cintura', armPoseRight: 'guarda', handPoseLeft: 'punho', handPoseRight: 'segurando' } },
  { id: 'magia', label: 'Arcano', patch: { armPoseLeft: 'magia', armPoseRight: 'magia', handPoseLeft: 'garra', handPoseRight: 'garra' } },
  { id: 'saudacao', label: 'Saudação', patch: { armPoseLeft: 'peito', armPoseRight: 'saudacao', handPoseLeft: 'punho', handPoseRight: 'aberta' } },
];

export const AVATAR_ARM_SLEEVES: AvatarOption[] = [
  { id: 'padrao_roupa', label: 'Padrão Roupa' },
  { id: 'sem_manga', label: 'Sem Manga' },
  { id: 'curta', label: 'Curta' },
  { id: 'bufante', label: 'Bufante' },
  { id: 'tres_quartos', label: 'Manga 3/4' },
  { id: 'longa', label: 'Longa' },
  { id: 'sino', label: 'Manga Sino' },
  { id: 'rasgada', label: 'Rasgada' },
  { id: 'armadura', label: 'Braçadeira' },
  { id: 'kimono', label: 'Kimono Larga' },
];

export const AVATAR_GLOVES: AvatarOption[] = [
  { id: 'nenhuma', label: 'Nenhuma' },
  { id: 'curta', label: 'Luva Curta' },
  { id: 'sem_dedos', label: 'Sem Dedos' },
  { id: 'longa', label: 'Luva Longa' },
  { id: 'ataduras', label: 'Ataduras' },
  { id: 'manopla', label: 'Manopla' },
  { id: 'garras_luva', label: 'Com Garras' },
  { id: 'rendada', label: 'Rendada' },
];

export const AVATAR_WRIST_ACCESSORIES: AvatarOption[] = [
  { id: 'nenhum', label: 'Nenhum' },
  { id: 'pulseira', label: 'Pulseira' },
  { id: 'relogio', label: 'Relógio' },
  { id: 'bracelete_metal', label: 'Bracelete' },
  { id: 'faixas', label: 'Faixas' },
  { id: 'correntes', label: 'Correntes' },
  { id: 'espinhos', label: 'Espinhos' },
  { id: 'couro', label: 'Couro' },
];

export const AVATAR_NAIL_STYLES: AvatarOption[] = [
  { id: 'naturais', label: 'Naturais' },
  { id: 'longas', label: 'Longas' },
  { id: 'garras', label: 'Garras' },
  { id: 'pintadas', label: 'Pintadas' },
];

export const AVATAR_ARM_DETAILS: AvatarOption[] = [
  { id: 'nenhum', label: 'Nenhum' },
  { id: 'cicatrizes', label: 'Cicatrizes' },
  { id: 'ataduras_braco', label: 'Ataduras Braço' },
  { id: 'tatuagem_tribal', label: 'Tattoo Tribal' },
  { id: 'tatuagem_floral', label: 'Tattoo Floral' },
  { id: 'runas_braco', label: 'Runas' },
  { id: 'vitiligo_braco', label: 'Vitiligo' },
  { id: 'protese_cyber', label: 'Prótese Cyber' },
];

export const AVATAR_HAND_PROP_SIDES: AvatarOption[] = [
  { id: 'direita', label: 'Mão Direita' },
  { id: 'esquerda', label: 'Mão Esquerda' },
  { id: 'ambas', label: 'Ambas' },
];

export const AVATAR_HAND_PROPS: AvatarOption[] = [
  { id: 'nenhum', label: 'Nenhum' },
  { id: 'espada', label: 'Espada' },
  { id: 'adaga', label: 'Adaga' },
  { id: 'foice', label: 'Lâmina Lunar' },
  { id: 'arco', label: 'Arco' },
  { id: 'cajado', label: 'Cajado' },
  { id: 'pistola_arcane', label: 'Pistola Arcana' },
  { id: 'livro', label: 'Grimório' },
  { id: 'orbe', label: 'Orbe Mágico' },
  { id: 'cristal', label: 'Cristal' },
  { id: 'lanterna', label: 'Lanterna' },
  { id: 'mascara', label: 'Máscara' },
  { id: 'carta', label: 'Carta Tarô' },
  { id: 'flor', label: 'Rosa' },
  { id: 'cafe', label: 'Xícara' },
  { id: 'violino', label: 'Flauta' },
  { id: 'pincel', label: 'Pincel' },
  { id: 'corvo', label: 'Corvo' },
];

export const AVATAR_GLASSES: AvatarOption[] = [
  { id: 'nenhum', label: 'Nenhum' },
  { id: 'redondo_fino', label: 'Redondo Fino' },
  { id: 'redondo', label: 'Redondo' },
  { id: 'retangular', label: 'Retangular' },
  { id: 'octagonal', label: 'Octagonal' },
  { id: 'meia_armacao', label: 'Meia Armação' },
  { id: 'gatinho', label: 'Gatinho' },
  { id: 'aviador', label: 'Aviador' },
  { id: 'escuro', label: 'Sol Escuro' },
  { id: 'monoculo', label: 'Monóculo' },
  { id: 'oculos_testa', label: 'Goggles Testa', culture: 'alt_gotico' },
  { id: 'goggles_olhos', label: 'Goggles Steampunk', culture: 'alt_gotico' },
  { id: 'visor', label: 'Visor Cyber', culture: 'alt_gotico' },
  { id: 'viseira_cyberpunk', label: 'Viseira Cyberpunk', culture: 'alt_gotico' },
  { id: 'tapa_olho', label: 'Tapa-Olho' },
  { id: 'meia_mascara', label: 'Meia Máscara' },
  { id: 'coracao', label: 'Coração' },
];

export const AVATAR_HEADGEAR: AvatarOption[] = [
  { id: 'nenhum', label: 'Nenhum' },
  { id: 'touca_pompom', label: 'Touca Pompom' },
  { id: 'touca', label: 'Touca Dobrada' },
  { id: 'ushanka', label: 'Ushanka' },
  { id: 'boina_jornaleiro', label: 'Boina Jornaleiro' },
  { id: 'quepe_plano', label: 'Quepe Plano' },
  { id: 'chapeu_vaqueiro', label: 'Chapéu Cowboy' },
  { id: 'chapeu_palha', label: 'Chapéu de Palha' },
  { id: 'boina', label: 'Boina' },
  { id: 'bone_6painel', label: 'Boné 6 Painéis' },
  { id: 'hijab', label: 'Hijab Drapeado', culture: 'sul_oriente' },
  { id: 'hijab_justo', label: 'Hijab Clássico', culture: 'sul_oriente' },
  { id: 'khimar', label: 'Khimar Longo', culture: 'sul_oriente' },
  { id: 'veu_mantilha', label: 'Mantilha / Véu Renda', culture: 'alt_gotico' },
  { id: 'lenco_queixo', label: 'Lenço Amarrado', culture: 'indigena_latino' },
  { id: 'turbante_oja', label: 'Turbante / Ojá', culture: 'afro' },
  { id: 'gele_festivo', label: 'Gele Estruturado', culture: 'afro' },
  { id: 'durag', label: 'Durag Clássico', culture: 'afro' },
  { id: 'bandana_topo', label: 'Bandana Topo', culture: 'moderno' },
  { id: 'kasa_conico', label: 'Chapéu Kasa Cônico', culture: 'asia' },
  { id: 'faixa_penas', label: 'Faixa Grafismo & Penas', culture: 'indigena_latino' },
  { id: 'cartola_steampunk', label: 'Cartola Steampunk', culture: 'alt_gotico' },
  { id: 'bone_virado', label: 'Boné Virado', culture: 'moderno' },
  { id: 'flores', label: 'Coroa Flores' },
  { id: 'flor_lateral', label: 'Flor Lateral' },
  { id: 'faixa_larga', label: 'Faixa Larga' },
  { id: 'laco_topo', label: 'Laço Alto' },
  { id: 'lacinhos_duplos', label: 'Lacinhos Duplos' },
  { id: 'broto_flor', label: 'Flor Broto' },
  { id: 'cogumelo', label: 'Cogumelo' },
  { id: 'fitas_laterais', label: 'Fitas Laterais' },
  { id: 'laco_largo', label: 'Laço Largo' },
  { id: 'tiara', label: 'Diadema Lunar' },
  { id: 'coroa', label: 'Coroa Real' },
  { id: 'coroa_espinhos', label: 'Coroa Espinhos' },
  { id: 'aureola', label: 'Auréola' },
  { id: 'veus', label: 'Véu Etéreo' },
  { id: 'chifres_demo', label: 'Chifres Curvos' },
  { id: 'chifres_oni', label: 'Chifres Oni' },
  { id: 'chifres_cervo', label: 'Galhada' },
  { id: 'capuz_erguido', label: 'Capuz' },
  { id: 'elmo_aberto', label: 'Elmo Aberto' },
  { id: 'chapeu_bruxa', label: 'Chapéu Bruxa' },
  { id: 'cartola', label: 'Cartola' },
  { id: 'bandana_testa', label: 'Faixa Testa' },
  { id: 'fone', label: 'Headphone' },
  { id: 'orelhas_cyber', label: 'Antenas Cyber' },
  { id: 'presas_presilha', label: 'Presilhas X' },
];

export const AVATAR_EARRINGS: AvatarOption[] = [
  { id: 'nenhum', label: 'Nenhum' },
  { id: 'argola', label: 'Argolas' },
  { id: 'argola_dupla', label: 'Argola Dupla' },
  { id: 'ponto', label: 'Pérolas' },
  { id: 'gota', label: 'Gota' },
  { id: 'cristal', label: 'Cristais' },
  { id: 'ear_cuff', label: 'Ear Cuff' },
  { id: 'estrela', label: 'Estrelas' },
  { id: 'lua', label: 'Luas' },
  { id: 'cruz', label: 'Cruzes' },
  { id: 'pena', label: 'Penas' },
  { id: 'corrente', label: 'Piercings', culture: 'alt_gotico' },
  { id: 'argolas_grandes', label: 'Argolas Grandes', culture: 'afro' },
  { id: 'brinco_penas', label: 'Pendentes de Pena', culture: 'indigena_latino' },
];

export const AVATAR_NECKLACES: AvatarOption[] = [
  { id: 'nenhum', label: 'Nenhum' },
  { id: 'gravata', label: 'Gravata' },
  { id: 'laco_borboleta', label: 'Gravata Borboleta' },
  { id: 'choker', label: 'Choker' },
  { id: 'lenco_pescoco', label: 'Lenço Pescoço' },
  { id: 'choker_laco', label: 'Choker c/ Laço' },
  { id: 'xale_fino', label: 'Bandana Drapeada' },
  { id: 'perolas', label: 'Pérolas' },
  { id: 'gola_marinheiro', label: 'Gola Marinheiro' },
  { id: 'corrente_elos', label: 'Corrente Escura' },
  { id: 'cordao_fino', label: 'Cordão Fino' },
  { id: 'corrente_dupla', label: 'Correntes em Camadas' },
  { id: 'pingente_coracao', label: 'Pingente Coração' },
  { id: 'camafeu', label: 'Camafeu Oval' },
  { id: 'laco_fita', label: 'Fita Amarrada' },
  { id: 'gargantilha_renda', label: 'Renda' },
  { id: 'pingente', label: 'Pingente Gema' },
  { id: 'medalhao', label: 'Medalhão' },
  { id: 'runa', label: 'Pedra Rúnica' },
  { id: 'lua', label: 'Amuleto Lunar' },
  { id: 'corrente', label: 'Corrente Prata' },
  { id: 'dogtag', label: 'Dog Tag' },
  { id: 'colar_presas', label: 'Presas' },
  { id: 'gravata_bolo', label: 'Bolo Tie', culture: 'indigena_latino' },
  { id: 'guias_micangas', label: 'Guias de Miçangas', culture: 'afro' },
  { id: 'choker_spikes', label: 'Choker Spikes', culture: 'alt_gotico' },
  { id: 'colar_medalhoes', label: 'Colar Medalhões', culture: 'sul_oriente' },
  { id: 'fones_pescoco', label: 'Fones no Pescoço', culture: 'moderno' },
];

export const AVATAR_BACK_ACCESSORIES: AvatarOption[] = [
  { id: 'nenhum', label: 'Nenhum' },
  { id: 'asas_anjo', label: 'Asas de Anjo' },
  { id: 'asas_corvo', label: 'Asas de Corvo' },
  { id: 'asas_demo', label: 'Asas Morcego' },
  { id: 'asas_dragao', label: 'Asas Dragão' },
  { id: 'asas_fada', label: 'Asas de Fada' },
  { id: 'asas_cyber', label: 'Asas Cyber' },
  { id: 'cauda_gato', label: 'Cauda Gato' },
  { id: 'cauda_raposa', label: 'Caudas Raposa' },
  { id: 'cauda_demo', label: 'Cauda Demon' },
  { id: 'capa_esvoacante', label: 'Manto ao Vento' },
  { id: 'estante_armas', label: 'Espada Costas' },
  { id: 'circulo_magico', label: 'Círculo Arcano' },
  { id: 'halo_solar', label: 'Halo Solar' },
  { id: 'lua_crescente', label: 'Lua Crescente' },
  { id: 'espadas_flutuantes', label: 'Lâminas' },
  { id: 'galhos', label: 'Galhos Místicos' },
  { id: 'chamas', label: 'Aura Etérea' },
];

export const AVATAR_BACKDROPS: AvatarOption[] = [
  { id: 'estudio', label: 'Estúdio' },
  { id: 'gradiente', label: 'Gradiente' },
  { id: 'solido', label: 'Sólido' },
  { id: 'estrelas', label: 'Céu Estrelado' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'lua_cheia', label: 'Lua Cheia' },
  { id: 'sol_poente', label: 'Horizonte' },
  { id: 'nevoa', label: 'Névoa Suave' },
  { id: 'montanhas', label: 'Montanhas' },
  { id: 'floresta', label: 'Bosque' },
  { id: 'catedral', label: 'Catedral' },
  { id: 'vitral', label: 'Vitral' },
  { id: 'pergaminho', label: 'Pergaminho' },
  { id: 'neon_cidade', label: 'Cidade Neon' },
  { id: 'grade_cyber', label: 'Grade Cyber' },
  { id: 'nuvens', label: 'Nuvens' },
  { id: 'circulos', label: 'Bokeh' },
  { id: 'raios', label: 'Raios' },
  { id: 'xadrez', label: 'Xadrez' },
  { id: 'listras', label: 'Diagonais' },
  { id: 'transparente', label: 'Transparente' },
];

export const AVATAR_EFFECTS: AvatarOption[] = [
  { id: 'nenhum', label: 'Nenhum' },
  { id: 'poeira_luz', label: 'Poeira de Luz' },
  { id: 'luz_lateral', label: 'Feixe de Luz' },
  { id: 'vinheta', label: 'Vinheta' },
  { id: 'brilhos', label: 'Brilhos' },
  { id: 'brasas', label: 'Brasas' },
  { id: 'petalas', label: 'Pétalas' },
  { id: 'folhas', label: 'Folhas' },
  { id: 'neve', label: 'Neve' },
  { id: 'chuva', label: 'Chuva' },
  { id: 'raios_energia', label: 'Faíscas' },
  { id: 'bolhas', label: 'Bolhas' },
  { id: 'coracoes', label: 'Corações' },
];

export const AVATAR_FRAMES: AvatarOption[] = [
  { id: 'nenhum', label: 'Sem Moldura' },
  { id: 'fina', label: 'Linha Fina' },
  { id: 'retrato_ouro', label: 'Retrato Nobre' },
  { id: 'carta', label: 'Carta Arcana' },
  { id: 'cantos', label: 'Cantos Dourados' },
  { id: 'moldura_rpg', label: 'Token RPG' },
  { id: 'circular', label: 'Medalhão' },
  { id: 'cinema', label: 'Cinemático' },
  { id: 'hq', label: 'Quadrinho' },
  { id: 'polaroid', label: 'Polaroid' },
];

export const EXPRESSION_PRESETS: Array<{
  id: string;
  label: string;
  patch: Partial<CharacterAvatarConfig>;
}> = [
  {
    id: 'sereno',
    label: 'Sereno',
    patch: { eyes: 'realista', eyebrows: 'realista', mouth: 'meio_sorriso', eyebrowOffsetY: 0, eyebrowTilt: 0, eyeTilt: 0 },
  },
  {
    id: 'alegre',
    label: 'Alegre',
    patch: { eyes: 'brilhante', eyebrows: 'suave', mouth: 'aberto', eyebrowOffsetY: -2, eyebrowTilt: -2, eyeTilt: 0 },
  },
  {
    id: 'confiante',
    label: 'Confiante',
    patch: { eyes: 'intenso', eyebrows: 'levantada', mouth: 'confiante', eyebrowOffsetY: -1, eyebrowTilt: 2, eyeTilt: -2 },
  },
  {
    id: 'serio',
    label: 'Sério',
    patch: { eyes: 'determinado', eyebrows: 'brava', mouth: 'serio', eyebrowOffsetY: 2, eyebrowTilt: 4, eyeTilt: -2 },
  },
  {
    id: 'melancolico',
    label: 'Triste',
    patch: { eyes: 'melancolico', eyebrows: 'triste', mouth: 'triste', eyebrowOffsetY: -1, eyebrowTilt: -4, eyeTilt: 3 },
  },
  {
    id: 'surpreso',
    label: 'Surpreso',
    patch: { eyes: 'surpreso', eyebrows: 'arqueada', mouth: 'surpreso', eyebrowOffsetY: -5, eyebrowTilt: 0, eyeTilt: 0 },
  },
  {
    id: 'mistico',
    label: 'Místico',
    patch: { eyes: 'sereno', eyebrows: 'suave', mouth: 'calmo', eyebrowOffsetY: 0, eyebrowTilt: 0, eyeTilt: 0 },
  },
  {
    id: 'piscando',
    label: 'Piscando',
    patch: { eyes: 'piscando', eyebrows: 'arqueada', mouth: 'ladino', eyebrowOffsetY: -1, eyebrowTilt: 0, eyeTilt: 0 },
  },
  {
    id: 'apaixonado',
    label: 'Apaixonado',
    patch: { eyes: 'gacha_estrela', eyebrows: 'suave', mouth: 'sorriso_suave', blushIntensity: 0.45, eyebrowOffsetY: -1, eyebrowTilt: -2, eyeTilt: 2 },
  },
  {
    id: 'travesso',
    label: 'Travesso',
    patch: { eyes: 'felino', eyebrows: 'levantada', mouth: 'gato', eyebrowOffsetY: -1, eyebrowTilt: 3, eyeTilt: -3 },
  },
  {
    id: 'sonolento',
    label: 'Sonolento',
    patch: { eyes: 'sonolento', eyebrows: 'reta', mouth: 'bocejo', eyebrowOffsetY: 1, eyebrowTilt: -2, eyeTilt: 3 },
  },
  {
    id: 'determinado',
    label: 'Determinado',
    patch: { eyes: 'anime_foco', eyebrows: 'dramatica', mouth: 'determinado', eyebrowOffsetY: 2, eyebrowTilt: 5, eyeTilt: -3 },
  },
  {
    id: 'timido',
    label: 'Tímido',
    patch: { eyes: 'meigo', eyebrows: 'triste', mouth: 'ondulado', blushIntensity: 0.38, eyebrowOffsetY: -1, eyebrowTilt: -3, eyeTilt: 2 },
  },
  {
    id: 'furioso',
    label: 'Furioso',
    patch: { eyes: 'duro', eyebrows: 'brava', mouth: 'presa', eyebrowOffsetY: 3, eyebrowTilt: 7, eyeTilt: -5 },
  },
  {
    id: 'radiante',
    label: 'Radiante',
    patch: { eyes: 'fechado_feliz', eyebrows: 'gacha_alta', mouth: 'sorriso_dente', eyebrowOffsetY: -3, eyebrowTilt: -2, eyeTilt: 0 },
  },
  {
    id: 'desconfiado',
    label: 'Desconfiado',
    patch: { eyes: 'semicerrado', eyebrows: 'corte', mouth: 'serio', eyebrowOffsetY: 1, eyebrowTilt: 4, eyeTilt: -1 },
  },
];

export const SKIN_PALETTE: Array<{ skin: string; shade: string; label?: string; fantasy?: boolean }> = [
  // Realistic undertones (porcelain -> warm peach Picrew -> olive -> warm brown -> deep espresso)
  { skin: '#fcf0e8', shade: '#e2c2b2', label: 'Porcelana' },
  { skin: '#f7dfd0', shade: '#d9b098', label: 'Marfim' },
  { skin: '#f0c6a0', shade: '#cc8761', label: 'Pêssego Quente' },
  { skin: '#f2cfa9', shade: '#d19b70', label: 'Pêssego' },
  { skin: '#e8bc96', shade: '#c48d65', label: 'Mel Claro' },
  { skin: '#dfb186', shade: '#b88255', label: 'Dourado' },
  { skin: '#d19e73', shade: '#a66f46', label: 'Oliva Quente' },
  { skin: '#c0875c', shade: '#925b37', label: 'Bronze' },
  { skin: '#a96f47', shade: '#7b4829', label: 'Caramelo' },
  { skin: '#8d5736', shade: '#63381f', label: 'Castanho' },
  { skin: '#724227', shade: '#4c2916', label: 'Cacau' },
  { skin: '#57311d', shade: '#371d10', label: 'Ébano Quente' },
  { skin: '#3d2215', shade: '#24120a', label: 'Espresso' },
  // Fantasy & mystical skins (Lunar, Azulado, Lilás, Esmeralda, Obsidiana, etc.)
  { skin: '#edf2fa', shade: '#b8c7e0', label: 'Lunar', fantasy: true },
  { skin: '#b9daf8', shade: '#78a9dc', label: 'Azulado', fantasy: true },
  { skin: '#d8ccf6', shade: '#9f8cd6', label: 'Lilás', fantasy: true },
  { skin: '#a7e8cc', shade: '#5cb892', label: 'Esmeralda', fantasy: true },
  { skin: '#2a2e3d', shade: '#161926', label: 'Obsidiana', fantasy: true },
  { skin: '#f2d3e2', shade: '#c797b0', label: 'Rosa Etéreo', fantasy: true },
  { skin: '#e08e88', shade: '#ad5855', label: 'Carmesim', fantasy: true },
  { skin: '#fde68a', shade: '#d4ad55', label: 'Solar', fantasy: true },
  { skin: '#94a3b8', shade: '#475569', label: 'Gárgula', fantasy: true },
  { skin: '#4b5568', shade: '#2d3544', label: 'Cinza Sombra', fantasy: true },
  { skin: '#67e8f9', shade: '#0891b2', label: 'Ciano Abissal', fantasy: true },
  { skin: '#1e293b', shade: '#0f172a', label: 'Noite Profunda', fantasy: true },
];

export const HAIR_PALETTE = [
  '#9e5631', '#14151a', '#242329', '#2e1d14', '#462819', '#5e341e', '#7c4524', '#ba7a3e',
  '#d4a059', '#e8c78b', '#efe8dc', '#d5dbe3', '#8b95a5', '#525b6b',
  '#4c161d', '#7f1d27', '#a82a34', '#c95050', '#d97b8a', '#be4b7a',
  '#2d1d4f', '#4e2d7f', '#7246a8', '#9f7be0',
  '#162447', '#1f3f7a', '#2d68b0', '#5ca9d6',
  '#14403c', '#1e6b5c', '#3d8f6d', '#789e5c',
  '#ffffff', '#f472b6', '#ec4899', '#fb7185', '#f97316', '#facc15', '#a3e635', '#22d3ee',
  '#38bdf8', '#818cf8', '#c084fc', '#e879f9', '#2dd4bf', '#34d399', '#94a3b8', '#475569',
];

export const EYE_PALETTE = [
  '#8a4e2d', '#1e2430', '#382215', '#5c361f', '#b87d32', '#d9a441',
  '#3e6b48', '#2d8a64', '#2e8b82', '#338fa8', '#469ad4', '#3165b8',
  '#4f59b8', '#7358c7', '#9c68d4', '#c75b91', '#c94959', '#b5282e',
  '#d7e0eb', '#f1e5c8',
  '#22d3ee', '#34d399', '#f472b6', '#facc15', '#fb923c', '#a855f7',
  '#e11d48', '#2563eb', '#14b8a6', '#84cc16', '#f8fafc', '#475569',
];

export const LIP_PALETTE = [
  '#b86d67', '#a65352', '#8f393e', '#6e2329', '#c97b74', '#d48d84',
  '#9e4b66', '#6b2944', '#7a4a3a', '#593327', '#3b242a', '#241b24',
  '#f43f5e', '#ec4899', '#d946ef', '#8b5cf6', '#ef4444', '#f97316',
  '#38bdf8', '#10b981',
];

export const OUTFIT_PALETTE = [
  '#efe6d4', '#b5aba4', '#d8cfc0', '#7e736b', '#4f3222', '#12151e', '#1d2432',
  '#2f394a', '#525f75', '#8c99ad', '#d8dfe8', '#f0ede6',
  '#361217', '#611922', '#8f242c', '#b34232', '#995224', '#b88332', '#d4ad55',
  '#163024', '#1f4d3a', '#1b5755', '#1b496b', '#1e3a6e', '#262b5c',
  '#392259', '#5a2e7d', '#6e2448',
  '#0f172a', '#334155', '#64748b', '#991b1b', '#c2410c', '#b45309', '#15803d', '#0f766e',
  '#0369a1', '#1d4ed8', '#6d28d9', '#a21caf', '#be185d', '#f43f5e', '#10b981', '#eab308',
];

export const RIM_LIGHT_PALETTE = [
  '#93c5fd', '#7dd3fc', '#fde68a', '#fdba74', '#fda4af', '#c4b5fd', '#86efac', '#f8fafc',
  '#22d3ee', '#f472b6', '#facc15', '#fb7185', '#a78bfa', '#34d399',
];

export function createDefaultAvatarConfig(): CharacterAvatarConfig {
  return {
    pose: 'neutro',
    bodyScale: 1,
    headScale: 1,
    skinColor: '#fcf0e8',
    skinShadeColor: '#e2c2b2',
    blushColor: '#EA8C6B',
    blushIntensity: 0,
    faceShape: 'suave',
    ears: 'humano',
    hairBack: 'nenhum',
    hairFront: 'nenhum',
    hairSide: 'nenhum',
    hairAhoge: 'nenhum',
    hairColor: '#9E5631',
    hairTipColor: '#9E5631',
    hairHighlightColor: '#B87246',
    hairUseGradient: false,
    hairOffsetY: 0,
    eyes: 'realista',
    pupil: 'padrao',
    eyeColorLeft: '#7C4124',
    eyeColorRight: '#7C4124',
    heterochromia: false,
    eyeOffsetY: 0,
    eyeSpacing: 0,
    eyeScale: 1,
    eyeTilt: 0,
    eyebrows: 'suave',
    eyebrowColor: '#2B1811',
    eyebrowOffsetY: 0,
    nose: 'traco',
    mouth: 'meio_sorriso',
    mouthOffsetY: 0,
    mouthColor: '#C46858',
    faceMark: 'nenhum',
    faceMarkColor: '#EA8C6B',
    outfit: 'nenhum',
    outfitColor: '#EFE6D4',
    outfitAccent: '#B5ABA4',
    collar: 'nenhum',
    collarColor: '#EFE6D4',
    handProp: 'nenhum',
    handPropColor: '#B5ABA4',
    glasses: 'nenhum',
    glassesColor: '#2D1C14',
    headgear: 'nenhum',
    headgearColor: '#EFE6D4',
    earrings: 'nenhum',
    earringsColor: '#D4AD55',
    necklace: 'nenhum',
    necklaceColor: '#EFE6D4',
    backAccessory: 'nenhum',
    backAccessoryColor: '#B5ABA4',
    backdrop: 'pergaminho',
    backdropColorA: '#ECE4D4',
    backdropColorB: '#E3DAC8',
    effect: 'nenhum',
    frame: 'nenhum',
    speechBubble: '',
    nameplate: false,
    outlineColor: '#2E1B16',
    outlineWidth: 2.2,
    shadowIntensity: 0.42,
    renderStyle: 'ilustrado',
    bodyType: 'padrao',
    jawWidth: 0,
    faceLength: 0,
    ageDetail: 'nenhum',
    lightDir: 'esquerda',
    rimLight: false,
    rimLightColor: '#FDE68A',
    rimLightIntensity: 0,
    eyeGaze: 'centro',
    eyebrowTilt: 0,
    noseScale: 1,
    noseOffsetY: 0,
    mouthScale: 1,
    lipIntensity: 0.08,
    facialHair: 'nenhum',
    facialHairColor: '#9E5631',
    makeup: 'nenhum',
    makeupColor: '#2D1C14',
    makeupIntensity: 0,
    faceDetail: 'nenhum',
    faceDetailColor: '#EA8C6B',
    hairShine: 0,
    hairStreak: 'nenhum',
    hairStreakColor: '#B87246',
    hairTop: 'nenhum',
    hairSecondaryColor: '#9E5631',
    hairColorMode: 'solido',
    eyebrowScale: 1,
    mouthTilt: 0,
    accessoryOffsetY: 0,
    accessoryScale: 1,
    accessoryTilt: 0,
    hybridHorns: 'nenhum',
    hybridHornsColor: '#d4ad55',
    hybridWings: 'nenhum',
    hybridWingsColor: '#f0ede6',
    hybridMark: 'nenhum',
    hybridMarkColor: '#7dd3fc',
    hybridFangs: 'nenhum',
    armPoseLeft: 'solto',
    armPoseRight: 'solto',
    handPoseLeft: 'aberta',
    handPoseRight: 'aberta',
    armSleeves: 'padrao_roupa',
    gloves: 'nenhuma',
    glovesColor: '#1d2432',
    wristAccessory: 'nenhum',
    wristAccessoryColor: '#d4ad55',
    nailStyle: 'naturais',
    nailColor: '#b86d67',
    armDetail: 'nenhum',
    armDetailColor: '#7dd3fc',
    handPropSide: 'direita',
    armThickness: 1,
    armLength: 1,
    torsoShape: 'padrao',
    torsoWidth: 1,
    pelvisShape: 'padrao',
    hipWidth: 1,
    legLength: 1,
    legThickness: 1,
    footStyle: 'tenis',
    handSize: 1,
    outerwear: 'nenhum',
    outerwearColor: '#334155',
    outerwearAccent: '#94a3b8',
    bottomOutfit: 'calca_reta',
    bottomColor: '#1e293b',
    bottomAccent: '#64748b',
    footwear: 'tenis',
    footwearColor: '#f8fafc',
    footwearAccent: '#334155',
    legDetail: 'nenhum',
    legDetailColor: '#e2e8f0',
    beltStyle: 'nenhum',
    beltColor: '#3b241a',
    hybridTail: 'nenhum',
    hybridTailColor: '#f59e0b',
    rigPose: createNeutralRigPose(),
    zoom: 1,
    offsetY: 0,
    flipX: false,
  };
}

/**
 * Merge any legacy/partial avatar config safely with all current defaults.
 * Retrocompatibilidade 360°: se o objeto salvo vier com `baseAttributes` ou `angleOverrides`/`activeAngle`,
 * extrai os atributos frontais limpos sem perda de dados.
 */
export function normalizeAvatarConfig(
  rawInput: Partial<CharacterAvatarConfig> & { baseAttributes?: Partial<CharacterAvatarConfig> }
): CharacterAvatarConfig {
  const def = createDefaultAvatarConfig();
  const mergedLegacy: Partial<CharacterAvatarConfig> = rawInput?.baseAttributes
    ? { ...rawInput.baseAttributes, ...rawInput }
    : { ...rawInput };
  const {
    activeAngle: _legacyAngle,
    angleOverrides: _legacyOverrides,
    ...raw
  } = mergedLegacy as Partial<CharacterAvatarConfig> & { baseAttributes?: unknown };
  delete (raw as { baseAttributes?: unknown }).baseAttributes;
  const legacyMode = raw.hairColorMode
    ? raw.hairColorMode
    : raw.hairStreak === 'bicolor'
      ? 'meio_a_meio'
      : raw.hairStreak === 'frontal_dupla'
        ? 'mechas_frontais'
        : raw.hairUseGradient
          ? 'ombre'
          : 'solido';
  const secondary = raw.hairSecondaryColor || raw.hairTipColor || raw.hairStreakColor || def.hairSecondaryColor;
  const topLayer = raw.hairTop ?? raw.hairAhoge ?? def.hairAhoge;
  return {
    ...def,
    ...raw,
    ...(raw.gachaNebula ? { gachaNebula: normalizeGachaNebulaConfig(raw.gachaNebula) } : {}),
    rigPose: normalizeRigPose(raw.rigPose),
    outfit: raw.outfit || def.outfit,
    collar: raw.collar || def.collar,
    outlineWidth: raw.outlineWidth ?? def.outlineWidth,
    shadowIntensity: raw.shadowIntensity ?? def.shadowIntensity,
    renderStyle: raw.renderStyle || def.renderStyle,
    bodyType: raw.bodyType || def.bodyType,
    jawWidth: raw.jawWidth ?? 0,
    faceLength: raw.faceLength ?? 0,
    ageDetail: raw.ageDetail || def.ageDetail,
    lightDir: raw.lightDir || 'esquerda',
    rimLight: raw.rimLight ?? def.rimLight,
    rimLightColor: raw.rimLightColor || def.rimLightColor,
    rimLightIntensity: raw.rimLightIntensity ?? def.rimLightIntensity,
    eyeGaze: raw.eyeGaze || 'centro',
    eyebrowTilt: raw.eyebrowTilt ?? 0,
    eyebrowScale: raw.eyebrowScale ?? 1,
    noseScale: raw.noseScale ?? 1,
    noseOffsetY: raw.noseOffsetY ?? 0,
    mouthScale: raw.mouthScale ?? 1,
    mouthTilt: raw.mouthTilt ?? 0,
    accessoryOffsetY: raw.accessoryOffsetY ?? 0,
    accessoryScale: raw.accessoryScale ?? 1,
    accessoryTilt: raw.accessoryTilt ?? 0,
    lipIntensity: raw.lipIntensity ?? def.lipIntensity,
    facialHair: raw.facialHair || 'nenhum',
    facialHairColor: raw.facialHairColor || raw.hairColor || def.hairColor,
    makeup: raw.makeup || 'nenhum',
    makeupColor: raw.makeupColor || '#2D1C14',
    makeupIntensity: raw.makeupIntensity ?? def.makeupIntensity,
    faceDetail: raw.faceDetail || def.faceDetail,
    hairTop: topLayer,
    hairAhoge: topLayer,
    hairSecondaryColor: secondary,
    hairColorMode: legacyMode,
    hairUseGradient: legacyMode === 'ombre',
    hybridHorns: raw.hybridHorns || 'nenhum',
    hybridHornsColor: raw.hybridHornsColor || '#d4ad55',
    hybridWings: raw.hybridWings || 'nenhum',
    hybridWingsColor: raw.hybridWingsColor || '#f0ede6',
    hybridMark: raw.hybridMark || 'nenhum',
    hybridMarkColor: raw.hybridMarkColor || '#7dd3fc',
    hybridFangs: raw.hybridFangs || 'nenhum',
    faceDetailColor: raw.faceDetailColor || def.faceDetailColor,
    hairShine: raw.hairShine ?? def.hairShine,
    hairStreak: raw.hairStreak || 'nenhum',
    hairStreakColor: raw.hairStreakColor || raw.hairTipColor || def.hairTipColor,
    necklaceColor: raw.necklaceColor || def.necklaceColor,
    armPoseLeft: raw.armPoseLeft || def.armPoseLeft,
    armPoseRight: raw.armPoseRight || def.armPoseRight,
    handPoseLeft: raw.handPoseLeft || def.handPoseLeft,
    handPoseRight: raw.handPoseRight || def.handPoseRight,
    armSleeves: raw.armSleeves || def.armSleeves,
    gloves: raw.gloves || def.gloves,
    glovesColor: raw.glovesColor || def.glovesColor,
    wristAccessory: raw.wristAccessory || def.wristAccessory,
    wristAccessoryColor: raw.wristAccessoryColor || def.wristAccessoryColor,
    nailStyle: raw.nailStyle || def.nailStyle,
    nailColor: raw.nailColor || def.nailColor,
    armDetail: raw.armDetail || def.armDetail,
    armDetailColor: raw.armDetailColor || def.armDetailColor,
    handPropSide: raw.handPropSide || def.handPropSide,
    armThickness: raw.armThickness ?? 1,
    armLength: raw.armLength ?? 1,
    torsoShape: raw.torsoShape || def.torsoShape,
    torsoWidth: raw.torsoWidth ?? def.torsoWidth,
    pelvisShape: raw.pelvisShape || def.pelvisShape,
    hipWidth: raw.hipWidth ?? def.hipWidth,
    legLength: raw.legLength ?? def.legLength,
    legThickness: raw.legThickness ?? def.legThickness,
    footStyle: raw.footStyle || def.footStyle,
    handSize: raw.handSize ?? def.handSize,
    outerwear: raw.outerwear || def.outerwear,
    outerwearColor: raw.outerwearColor || def.outerwearColor,
    bottomOutfit: raw.bottomOutfit || def.bottomOutfit,
    bottomColor: raw.bottomColor || def.bottomColor,
    bottomAccent: raw.bottomAccent || def.bottomAccent,
    footwear: raw.footwear || def.footwear,
    footwearColor: raw.footwearColor || def.footwearColor,
    legDetail: raw.legDetail || def.legDetail,
    legDetailColor: raw.legDetailColor || def.legDetailColor,
    hybridTail: raw.hybridTail || def.hybridTail,
    hybridTailColor: raw.hybridTailColor || def.hybridTailColor,
    zoom: raw.zoom ?? 1,
    offsetY: raw.offsetY ?? 0,
    flipX: Boolean(raw.flipX),
  };
}

export const AVATAR_STYLE_PRESETS: Array<{
  id: string;
  label: string;
  patch: Partial<CharacterAvatarConfig>;
}> = [
  {
    id: 'arcano',
    label: 'Arcana',
    patch: {
      skinColor: '#F0C6A0',
      skinShadeColor: '#CC8761',
      blushIntensity: 0.62,
      faceShape: 'suave',
      hairBack: 'ondulado_curto',
      hairFront: 'cortina',
      hairSide: 'pluma',
      hairTop: 'nenhum',
      hairAhoge: 'nenhum',
      hairColor: '#9E5631',
      eyes: 'picrew_doce',
      eyebrows: 'curta',
      eyebrowColor: '#2D1C14',
      nose: 'traco',
      mouth: 'meio_sorriso',
      outfit: 'camiseta',
      outfitColor: '#EFE6D4',
      outfitAccent: '#B5ABA4',
      collar: 'cardiga',
      collarColor: '#EFE6D4',
      faceDetail: 'rubor_nariz',
      outlineColor: '#2D1C14',
    },
  },
  {
    id: 'paladino',
    label: 'Paladino',
    patch: {
      bodyType: 'atletico',
      faceShape: 'angular',
      jawWidth: 4,
      ears: 'humano',
      skinColor: '#d19e73',
      skinShadeColor: '#a66f46',
      blushIntensity: 0.14,
      hairBack: 'curto',
      hairFront: 'penteado_tras',
      hairSide: 'curto_ponta',
      hairAhoge: 'nenhum',
      hairColor: '#462819',
      hairUseGradient: false,
      hairStreak: 'grisalho',
      hairStreakColor: '#d5dbe3',
      eyes: 'intenso',
      pupil: 'padrao',
      eyeColorLeft: '#b87d32',
      eyebrows: 'grossa',
      eyebrowColor: '#3a2013',
      nose: 'romano',
      mouth: 'serio',
      lipIntensity: 0.22,
      facialHair: 'barba_curta',
      facialHairColor: '#462819',
      ageDetail: 'sulco_suave',
      faceMark: 'cicatriz_nariz',
      makeup: 'nenhum',
      outfit: 'paladino',
      outfitColor: '#2f394a',
      outfitAccent: '#d4ad55',
      collar: 'manto_pele',
      collarColor: '#f0ede6',
      headgear: 'nenhum',
      earrings: 'nenhum',
      necklace: 'medalhao',
      backAccessory: 'halo_solar',
      backAccessoryColor: '#d4ad55',
      handProp: 'espada',
      handPropColor: '#d8dfe8',
      backdrop: 'montanhas',
      backdropColorA: '#1d2432',
      backdropColorB: '#7a5230',
      rimLightColor: '#fde68a',
      rimLightIntensity: 0.68,
      effect: 'luz_lateral',
      frame: 'retrato_ouro',
    },
  },
  {
    id: 'cyber',
    label: 'Cyberpunk',
    patch: {
      bodyType: 'esguio',
      faceShape: 'diamante',
      ears: 'cibernetico',
      skinColor: '#f2cfa9',
      skinShadeColor: '#d19b70',
      hairBack: 'wolfcut',
      hairFront: 'mista',
      hairSide: 'desfiado_lat',
      hairAhoge: 'raio',
      hairColor: '#14151a',
      hairTipColor: '#338fa8',
      hairUseGradient: true,
      hairStreak: 'mecha_esq',
      hairStreakColor: '#be4b7a',
      eyes: 'determinado',
      pupil: 'mira',
      eyeColorLeft: '#469ad4',
      eyeColorRight: '#c75b91',
      heterochromia: true,
      eyebrows: 'corte',
      nose: 'fino',
      mouth: 'confiante',
      mouthColor: '#8f393e',
      lipIntensity: 0.65,
      makeup: 'cyber_linhas',
      makeupColor: '#7dd3fc',
      makeupIntensity: 0.8,
      faceMark: 'bandaid',
      faceDetail: 'piercing_labio',
      outfit: 'cyber',
      outfitColor: '#12151e',
      outfitAccent: '#c75b91',
      collar: 'bandana',
      collarColor: '#1b5755',
      glasses: 'visor',
      glassesColor: '#7dd3fc',
      headgear: 'fone',
      headgearColor: '#be4b7a',
      earrings: 'ear_cuff',
      earringsColor: '#7dd3fc',
      necklace: 'dogtag',
      backAccessory: 'asas_cyber',
      backAccessoryColor: '#7dd3fc',
      handProp: 'pistola_arcane',
      handPropColor: '#7dd3fc',
      backdrop: 'neon_cidade',
      backdropColorA: '#0b0e18',
      backdropColorB: '#1b3b5a',
      lightDir: 'direita',
      rimLightColor: '#fda4af',
      rimLightIntensity: 0.78,
      effect: 'chuva',
      frame: 'cinema',
    },
  },
  {
    id: 'celestial',
    label: 'Celestial',
    patch: {
      bodyType: 'esguio',
      faceShape: 'oval',
      skinColor: '#fcf0e8',
      skinShadeColor: '#e2c2b2',
      ears: 'elfo_longo',
      hairBack: 'longo_camadas',
      hairFront: 'ondas',
      hairSide: 'longo',
      hairAhoge: 'nenhum',
      hairColor: '#efe8dc',
      hairTipColor: '#e8c78b',
      hairUseGradient: true,
      eyes: 'sereno',
      pupil: 'brilho',
      eyeColorLeft: '#d9a441',
      eyebrows: 'suave',
      eyebrowColor: '#ba7a3e',
      nose: 'suave',
      mouth: 'calmo',
      mouthColor: '#c97b74',
      lipIntensity: 0.55,
      makeup: 'sombra_dourada',
      makeupColor: '#d4ad55',
      faceMark: 'lua_testa',
      faceMarkColor: '#d4ad55',
      outfit: 'realeza',
      outfitColor: '#f0ede6',
      outfitAccent: '#d4ad55',
      collar: 'xale',
      collarColor: '#d8dfe8',
      headgear: 'aureola',
      headgearColor: '#fde68a',
      earrings: 'pena',
      earringsColor: '#d4ad55',
      necklace: 'perolas',
      backAccessory: 'asas_anjo',
      backAccessoryColor: '#f0ede6',
      handProp: 'cajado',
      handPropColor: '#d4ad55',
      backdrop: 'aurora',
      backdropColorA: '#171c36',
      backdropColorB: '#6b4e2e',
      lightDir: 'topo',
      rimLightColor: '#fde68a',
      rimLightIntensity: 0.72,
      effect: 'poeira_luz',
      frame: 'cantos',
    },
  },
  {
    id: 'sombrio',
    label: 'Vampiro',
    patch: {
      bodyType: 'esguio',
      faceShape: 'anime',
      skinColor: '#c4ccd6',
      skinShadeColor: '#8d99a8',
      blushIntensity: 0.1,
      ears: 'elfo',
      hairBack: 'medio',
      hairFront: 'lateral_esq',
      hairSide: 'fino',
      hairAhoge: 'nenhum',
      hairColor: '#14151a',
      hairTipColor: '#7f1d27',
      hairUseGradient: true,
      eyes: 'felino',
      pupil: 'gato',
      eyeColorLeft: '#b5282e',
      eyebrows: 'arqueada',
      eyebrowColor: '#14151a',
      nose: 'fino',
      mouth: 'presa',
      mouthColor: '#6e2329',
      lipIntensity: 0.65,
      ageDetail: 'olheiras',
      makeup: 'gotico',
      makeupColor: '#361217',
      faceMark: 'cicatriz_olho',
      outfit: 'gotico',
      outfitColor: '#12151e',
      outfitAccent: '#8f242c',
      collar: 'gargantilha_laco',
      collarColor: '#611922',
      headgear: 'chifres_demo',
      headgearColor: '#2a1216',
      earrings: 'cruz',
      earringsColor: '#d8dfe8',
      necklace: 'gargantilha_renda',
      backAccessory: 'asas_corvo',
      backAccessoryColor: '#191b24',
      handProp: 'flor',
      handPropColor: '#8f242c',
      backdrop: 'vitral',
      backdropColorA: '#0b0a10',
      backdropColorB: '#3f1219',
      rimLightColor: '#fda4af',
      rimLightIntensity: 0.62,
      effect: 'brasas',
      frame: 'carta',
    },
  },
  {
    id: 'corsario',
    label: 'Corsária',
    patch: {
      bodyType: 'atletico',
      faceShape: 'coracao',
      ears: 'humano',
      skinColor: '#a96f47',
      skinShadeColor: '#7b4829',
      hairBack: 'dreads',
      hairFront: 'dreads_frente',
      hairSide: 'dreads_lat',
      hairAhoge: 'nenhum',
      hairColor: '#242329',
      hairTipColor: '#b88332',
      hairUseGradient: true,
      eyes: 'duro',
      pupil: 'padrao',
      eyeColorLeft: '#2d8a64',
      eyebrows: 'duplo_corte',
      eyebrowColor: '#1b1615',
      nose: 'largo',
      mouth: 'ladino',
      mouthColor: '#7a4a3a',
      lipIntensity: 0.45,
      makeup: 'esfumado',
      makeupColor: '#2e1d14',
      faceDetail: 'piercing_septo',
      faceMark: 'cicatriz_bochecha',
      outfit: 'pirata',
      outfitColor: '#611922',
      outfitAccent: '#d4ad55',
      collar: 'cinto_peito',
      collarColor: '#4f3222',
      glasses: 'tapa_olho',
      glassesColor: '#241b16',
      headgear: 'bandana_testa',
      headgearColor: '#611922',
      earrings: 'argola_dupla',
      earringsColor: '#d4ad55',
      necklace: 'corrente',
      backAccessory: 'capa_esvoacante',
      backAccessoryColor: '#1d2432',
      handProp: 'adaga',
      handPropColor: '#d8dfe8',
      backdrop: 'sol_poente',
      backdropColorA: '#1f1621',
      backdropColorB: '#8f4726',
      rimLightColor: '#fdba74',
      rimLightIntensity: 0.7,
      effect: 'vinheta',
      frame: 'moldura_rpg',
    },
  },
  {
    id: 'druida',
    label: 'Druida',
    patch: {
      bodyType: 'padrao',
      faceShape: 'suave',
      ears: 'elfo',
      skinColor: '#8d5736',
      skinShadeColor: '#63381f',
      hairBack: 'afro',
      hairFront: 'cachinhos',
      hairSide: 'enrolado',
      hairAhoge: 'folha',
      hairColor: '#2e1d14',
      hairTipColor: '#3d8f6d',
      hairUseGradient: false,
      eyes: 'meigo',
      pupil: 'floral',
      eyeColorLeft: '#3d8f6d',
      eyebrows: 'suave',
      eyebrowColor: '#241710',
      nose: 'largo',
      mouth: 'sereno_labios',
      mouthColor: '#8f4a45',
      lipIntensity: 0.5,
      faceMark: 'runas',
      faceMarkColor: '#86efac',
      faceDetail: 'sardas_leves',
      makeup: 'glitter',
      makeupColor: '#fde68a',
      outfit: 'tunica',
      outfitColor: '#1f4d3a',
      outfitAccent: '#b88332',
      collar: 'xale',
      collarColor: '#4f3222',
      headgear: 'chifres_cervo',
      headgearColor: '#5e341e',
      earrings: 'pena',
      earringsColor: '#86efac',
      necklace: 'runa',
      backAccessory: 'galhos',
      backAccessoryColor: '#3e6b48',
      handProp: 'lanterna',
      handPropColor: '#fde68a',
      backdrop: 'floresta',
      backdropColorA: '#0d1f18',
      backdropColorB: '#285240',
      rimLightColor: '#86efac',
      rimLightIntensity: 0.65,
      effect: 'folhas',
      frame: 'circular',
    },
  },
  {
    id: 'detetive',
    label: 'Noir',
    patch: {
      renderStyle: 'hq',
      bodyType: 'padrao',
      faceShape: 'quadrado',
      jawWidth: 3,
      ears: 'humano',
      skinColor: '#f7dfd0',
      skinShadeColor: '#d9b098',
      blushIntensity: 0.08,
      hairBack: 'undercut',
      hairFront: 'baguncada',
      hairSide: 'curto_ponta',
      hairAhoge: 'nenhum',
      hairColor: '#242329',
      hairUseGradient: false,
      eyes: 'encapuzado',
      pupil: 'padrao',
      eyeColorLeft: '#525f75',
      eyebrows: 'reta',
      eyebrowColor: '#1b1a1f',
      nose: 'aquilino',
      mouth: 'neutro',
      lipIntensity: 0.18,
      facialHair: 'por_fazer',
      facialHairColor: '#242329',
      ageDetail: 'olheiras',
      makeup: 'nenhum',
      faceMark: 'nenhum',
      outfit: 'trench',
      outfitColor: '#4f3222',
      outfitAccent: '#1d2432',
      collar: 'gravata',
      collarColor: '#611922',
      glasses: 'redondo_fino',
      glassesColor: '#d4ad55',
      headgear: 'chapeu_vaqueiro',
      headgearColor: '#2f221b',
      earrings: 'nenhum',
      necklace: 'nenhum',
      backAccessory: 'nenhum',
      handProp: 'cafe',
      handPropColor: '#f0ede6',
      backdrop: 'nevoa',
      backdropColorA: '#111319',
      backdropColorB: '#2f394a',
      lightDir: 'esquerda',
      rimLightColor: '#fdba74',
      rimLightIntensity: 0.52,
      effect: 'chuva',
      frame: 'hq',
    },
  },
  {
    id: 'samurai',
    label: 'Ronin',
    patch: {
      bodyType: 'atletico',
      faceShape: 'alongado',
      ears: 'humano',
      skinColor: '#dfb186',
      skinShadeColor: '#b88255',
      blushIntensity: 0.12,
      hairBack: 'rabo_baixo',
      hairFront: 'desfiada',
      hairSide: 'mecha_unica',
      hairAhoge: 'nenhum',
      hairColor: '#14151a',
      hairUseGradient: false,
      eyes: 'estreito',
      pupil: 'padrao',
      eyeColorLeft: '#382215',
      eyebrows: 'brava',
      eyebrowColor: '#14151a',
      nose: 'classico',
      mouth: 'determinado',
      lipIntensity: 0.25,
      facialHair: 'cavanhaque',
      facialHairColor: '#14151a',
      ageDetail: 'maduro',
      faceMark: 'cicatriz_olho',
      makeup: 'nenhum',
      outfit: 'samurai',
      outfitColor: '#1d2432',
      outfitAccent: '#8f242c',
      collar: 'cachecol',
      collarColor: '#8f242c',
      headgear: 'nenhum',
      earrings: 'nenhum',
      necklace: 'nenhum',
      backAccessory: 'lua_crescente',
      backAccessoryColor: '#f0ede6',
      handProp: 'foice',
      handPropColor: '#d8dfe8',
      backdrop: 'sol_poente',
      backdropColorA: '#171115',
      backdropColorB: '#6e2329',
      rimLightColor: '#fda4af',
      rimLightIntensity: 0.65,
      effect: 'petalas',
      frame: 'fina',
    },
  },
  {
    id: 'kitsune',
    label: 'Kitsune',
    patch: {
      bodyType: 'esguio',
      faceShape: 'coracao',
      skinColor: '#f7dfd0',
      skinShadeColor: '#d9b098',
      ears: 'raposa',
      hairBack: 'rabo_alto',
      hairFront: 'hime',
      hairSide: 'trancas',
      hairColor: '#a82a34',
      hairTipColor: '#e8c78b',
      hairUseGradient: true,
      eyes: 'felino',
      pupil: 'estrela',
      eyeColorLeft: '#d9a441',
      eyebrows: 'suave',
      eyebrowColor: '#7f1d27',
      nose: 'botao',
      mouth: 'meio_sorriso',
      mouthColor: '#a82a34',
      lipIntensity: 0.72,
      makeup: 'delineado',
      makeupColor: '#8f242c',
      faceMark: 'runas',
      faceMarkColor: '#a82a34',
      outfit: 'kimono',
      outfitColor: '#611922',
      outfitAccent: '#d4ad55',
      collar: 'laco',
      collarColor: '#f0ede6',
      headgear: 'flores',
      headgearColor: '#d97b8a',
      earrings: 'lua',
      earringsColor: '#d4ad55',
      necklace: 'lua',
      backAccessory: 'cauda_raposa',
      backAccessoryColor: '#a82a34',
      handProp: 'mascara',
      handPropColor: '#f0ede6',
      backdrop: 'lua_cheia',
      backdropColorA: '#1f1017',
      backdropColorB: '#7a2f1d',
      rimLightColor: '#fde68a',
      rimLightIntensity: 0.6,
      effect: 'petalas',
      frame: 'circular',
    },
  },
  {
    id: 'nobre',
    label: 'Nobre',
    patch: {
      bodyType: 'robusto',
      faceShape: 'quadrado',
      jawWidth: 4,
      ears: 'humano',
      skinColor: '#57311d',
      skinShadeColor: '#371d10',
      blushIntensity: 0.12,
      hairBack: 'trancas_box',
      hairFront: 'penteado_tras',
      hairSide: 'nenhum',
      hairAhoge: 'nenhum',
      hairColor: '#14151a',
      hairUseGradient: false,
      eyes: 'realista',
      pupil: 'padrao',
      eyeColorLeft: '#8a5429',
      eyebrows: 'realista',
      eyebrowColor: '#14151a',
      nose: 'largo',
      mouth: 'confiante',
      mouthColor: '#593327',
      lipIntensity: 0.4,
      facialHair: 'barba_pontuda',
      facialHairColor: '#14151a',
      ageDetail: 'maduro',
      makeup: 'lagrima_dourada',
      makeupColor: '#d4ad55',
      outfit: 'realeza',
      outfitColor: '#392259',
      outfitAccent: '#d4ad55',
      collar: 'manto_dragao',
      collarColor: '#392259',
      headgear: 'coroa',
      headgearColor: '#d4ad55',
      earrings: 'argola',
      earringsColor: '#d4ad55',
      necklace: 'medalhao',
      backAccessory: 'capa_esvoacante',
      backAccessoryColor: '#262b5c',
      handProp: 'livro',
      handPropColor: '#d4ad55',
      backdrop: 'estudio',
      backdropColorA: '#161124',
      backdropColorB: '#392259',
      rimLightColor: '#fde68a',
      rimLightIntensity: 0.68,
      effect: 'poeira_luz',
      frame: 'retrato_ouro',
    },
  },
  {
    id: 'gacha_cozy',
    label: 'Estudante',
    patch: {
      renderStyle: 'suave',
      bodyType: 'padrao',
      faceShape: 'redondo',
      skinColor: '#c0875c',
      skinShadeColor: '#925b37',
      blushIntensity: 0.36,
      ears: 'humano',
      hairBack: 'cachos',
      hairFront: 'cachinhos',
      hairSide: 'enrolado',
      hairAhoge: 'curvo',
      hairColor: '#462819',
      hairTipColor: '#9e5c2b',
      hairUseGradient: true,
      eyes: 'brilhante',
      pupil: 'brilho',
      eyeColorLeft: '#2d8a64',
      eyebrows: 'suave',
      eyebrowColor: '#3a2013',
      nose: 'botao',
      mouth: 'aberto',
      mouthColor: '#a65352',
      lipIntensity: 0.45,
      faceMark: 'sardas',
      faceDetail: 'rubor_nariz',
      makeup: 'nenhum',
      outfit: 'sueter',
      outfitColor: '#1b5755',
      outfitAccent: '#d4ad55',
      collar: 'cachecol_tricot',
      collarColor: '#b88332',
      glasses: 'octagonal',
      glassesColor: '#d4ad55',
      headgear: 'boina',
      headgearColor: '#4f3222',
      earrings: 'ponto',
      earringsColor: '#f0ede6',
      necklace: 'nenhum',
      backAccessory: 'nenhum',
      handProp: 'cafe',
      handPropColor: '#f0ede6',
      backdrop: 'nuvens',
      backdropColorA: '#1d2432',
      backdropColorB: '#1b5755',
      rimLightColor: '#fde68a',
      rimLightIntensity: 0.5,
      effect: 'poeira_luz',
      frame: 'polaroid',
    },
  },
  {
    id: 'fada_astral',
    label: 'Fada Astral',
    patch: {
      renderStyle: 'anime_nitido',
      bodyType: 'esguio',
      faceShape: 'coracao',
      skinColor: '#d8ccf6',
      skinShadeColor: '#9f8cd6',
      blushColor: '#c084fc',
      blushIntensity: 0.34,
      ears: 'caido',
      hairBack: 'longo_ondulado',
      hairFront: 'cortina',
      hairSide: 'ondulado_lat',
      hairAhoge: 'coques_duplos',
      hairTop: 'coques_duplos',
      hairColor: '#4e2d7f',
      hairSecondaryColor: '#7dd3fc',
      hairTipColor: '#7dd3fc',
      hairColorMode: 'ombre',
      hairUseGradient: true,
      eyes: 'gacha_estrela',
      pupil: 'lua',
      eyeColorLeft: '#22d3ee',
      eyeColorRight: '#f472b6',
      heterochromia: true,
      eyebrows: 'suave',
      eyebrowColor: '#3b1d68',
      nose: 'gacha_min',
      mouth: 'sorriso_suave',
      mouthColor: '#a855f7',
      hybridHorns: 'aureola_astral',
      hybridHornsColor: '#fde68a',
      hybridWings: 'asas_fada',
      hybridWingsColor: '#7dd3fc',
      hybridMark: 'sardas_estelares',
      hybridMarkColor: '#fde68a',
      hybridFangs: 'nenhum',
      outfit: 'mago',
      outfitColor: '#262b5c',
      outfitAccent: '#fde68a',
      collar: 'laco',
      collarColor: '#7dd3fc',
      headgear: 'nenhum',
      backAccessory: 'nenhum',
      backdrop: 'aurora',
      backdropColorA: '#130d26',
      backdropColorB: '#2d1d59',
      rimLightColor: '#7dd3fc',
      rimLightIntensity: 0.72,
      effect: 'brilhos',
      frame: 'circular',
    },
  },
  {
    id: 'demonio_obsidiana',
    label: 'Oni Obsidiana',
    patch: {
      renderStyle: 'hq',
      bodyType: 'atletico',
      faceShape: 'felino_afiado',
      skinColor: '#2a2e3d',
      skinShadeColor: '#161926',
      blushColor: '#f43f5e',
      blushIntensity: 0.22,
      ears: 'morcego',
      hairBack: 'wolfcut',
      hairFront: 'desfiada',
      hairSide: 'desfiado_lat',
      hairAhoge: 'espiga',
      hairTop: 'espiga',
      hairColor: '#efe8dc',
      hairSecondaryColor: '#e11d48',
      hairTipColor: '#e11d48',
      hairColorMode: 'mechas_frontais',
      eyes: 'felino',
      pupil: 'fenda_dragao',
      eyeColorLeft: '#f43f5e',
      eyeColorRight: '#facc15',
      heterochromia: true,
      eyebrows: 'brava',
      eyebrowColor: '#d5dbe3',
      nose: 'fino',
      mouth: 'ladino',
      mouthColor: '#9f1239',
      hybridHorns: 'chifres_cristal',
      hybridHornsColor: '#e11d48',
      hybridWings: 'chamas_etereas',
      hybridWingsColor: '#f43f5e',
      hybridMark: 'terceiro_olho',
      hybridMarkColor: '#facc15',
      hybridFangs: 'caninos_longos',
      outfit: 'jaqueta',
      outfitColor: '#12151e',
      outfitAccent: '#e11d48',
      collar: 'gola_alta',
      collarColor: '#361217',
      headgear: 'nenhum',
      backAccessory: 'nenhum',
      backdrop: 'lua_cheia',
      backdropColorA: '#120810',
      backdropColorB: '#4c1220',
      rimLightColor: '#fb7185',
      rimLightIntensity: 0.78,
      effect: 'brasas',
      frame: 'carta',
    },
  },
  {
    id: 'sereia_lunar',
    label: 'Sereia Lunar',
    patch: {
      renderStyle: 'ilustrado',
      bodyType: 'esguio',
      faceShape: 'suave',
      skinColor: '#b9daf8',
      skinShadeColor: '#78a9dc',
      blushColor: '#38bdf8',
      blushIntensity: 0.28,
      ears: 'aquatico',
      hairBack: 'longo_liso',
      hairFront: 'ondas',
      hairSide: 'longo',
      hairAhoge: 'tranca_coroa',
      hairTop: 'tranca_coroa',
      hairColor: '#14403c',
      hairSecondaryColor: '#67e8f9',
      hairTipColor: '#67e8f9',
      hairColorMode: 'mechas_internas',
      eyes: 'brilhante',
      pupil: 'gota',
      eyeColorLeft: '#22d3ee',
      eyeColorRight: '#34d399',
      heterochromia: true,
      eyebrows: 'arqueada',
      eyebrowColor: '#14403c',
      nose: 'suave',
      mouth: 'sereno_labios',
      mouthColor: '#0284c7',
      hybridHorns: 'coroa_metal',
      hybridHornsColor: '#e2e8f0',
      hybridWings: 'gola_plumas',
      hybridWingsColor: '#67e8f9',
      hybridMark: 'escamas_sutis',
      hybridMarkColor: '#22d3ee',
      hybridFangs: 'nenhum',
      outfit: 'realeza',
      outfitColor: '#1b496b',
      outfitAccent: '#67e8f9',
      collar: 'corrente_capa',
      collarColor: '#e2e8f0',
      headgear: 'nenhum',
      backAccessory: 'nenhum',
      backdrop: 'estrelas',
      backdropColorA: '#091526',
      backdropColorB: '#155e75',
      rimLightColor: '#67e8f9',
      rimLightIntensity: 0.68,
      effect: 'bolhas',
      frame: 'retrato_ouro',
    },
  },
];

export type AvatarCategoryKey =
  | 'corpo'
  | 'cabelo'
  | 'hibrido'
  | 'rosto'
  | 'detalhes'
  | 'acessorios'
  | 'cena';

function pick<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
}

function pickMaybeNone(arr: readonly AvatarOption[], noneChance: number, rng: () => number): string {
  if (rng() < noneChance && arr.some((o) => o.id === 'nenhum')) return 'nenhum';
  const nonNone = arr.filter((o) => o.id !== 'nenhum');
  return pick(nonNone.length ? nonNone : arr, rng).id;
}

const HARMONIOUS_THEMES = [
  { a: '#1d2432', b: '#d4ad55', rim: '#fde68a', bgA: '#0f1420', bgB: '#263452' },
  { a: '#611922', b: '#d4ad55', rim: '#fda4af', bgA: '#140b0e', bgB: '#3f1620' },
  { a: '#1f4d3a', b: '#b88332', rim: '#86efac', bgA: '#0c1c16', bgB: '#234a3a' },
  { a: '#262b5c', b: '#5ca9d6', rim: '#7dd3fc', bgA: '#0e1124', bgB: '#26315e' },
  { a: '#392259', b: '#d4ad55', rim: '#c4b5fd', bgA: '#130d1f', bgB: '#352254' },
  { a: '#4f3222', b: '#d8dfe8', rim: '#fdba74', bgA: '#17110e', bgB: '#3d2a1f' },
  { a: '#12151e', b: '#c75b91', rim: '#7dd3fc', bgA: '#0a0c14', bgB: '#1b354d' },
  { a: '#f0ede6', b: '#b88332', rim: '#fde68a', bgA: '#1c1f2e', bgB: '#594531' },
];

export function randomizeAvatarConfig(
  current: CharacterAvatarConfig,
  locked: Partial<Record<AvatarCategoryKey, boolean>> = {},
  onlyCategory?: AvatarCategoryKey,
  rng: () => number = Math.random
): CharacterAvatarConfig {
  const next = normalizeAvatarConfig(current);
  const should = (cat: AvatarCategoryKey) =>
    onlyCategory ? onlyCategory === cat : !locked[cat];
  const palette = pick(HARMONIOUS_THEMES, rng);

  if (should('corpo')) {
    const tone = pick(SKIN_PALETTE.slice(0, rng() < 0.78 ? 12 : SKIN_PALETTE.length), rng);
    next.pose = 'neutro';
    next.bodyType = pick(AVATAR_BODY_TYPES, rng).id as CharacterAvatarConfig['bodyType'];
    next.faceShape = pick(AVATAR_FACE_SHAPES, rng).id;
    next.skinColor = tone.skin;
    next.skinShadeColor = tone.shade;
    next.blushIntensity = Number((0.12 + rng() * 0.34).toFixed(2));
    next.jawWidth = Math.round((rng() - 0.5) * 10);
    next.faceLength = Math.round((rng() - 0.5) * 8);
    next.ageDetail = rng() < 0.55 ? 'jovem' : pick(AVATAR_AGE_DETAILS, rng).id;
  }

  if (should('cabelo')) {
    const naturalPool = HAIR_PALETTE.slice(0, 14);
    const hc = pick(rng() < 0.6 ? naturalPool : HAIR_PALETTE, rng);
    const sec = pick(HAIR_PALETTE, rng);
    const mode = pick(AVATAR_HAIR_COLOR_MODES, rng).id as NonNullable<CharacterAvatarConfig['hairColorMode']>;
    next.hairBack = pick(AVATAR_HAIR_BACK, rng).id;
    next.hairFront = pick(AVATAR_HAIR_FRONT, rng).id;
    next.hairSide = pickMaybeNone(AVATAR_HAIR_SIDE, 0.22, rng);
    const topPick = pickMaybeNone(AVATAR_HAIR_AHOGE, 0.45, rng);
    next.hairAhoge = topPick;
    next.hairTop = topPick;
    next.hairColor = hc;
    next.hairTipColor = sec;
    next.hairSecondaryColor = sec;
    next.hairColorMode = mode;
    next.hairUseGradient = mode === 'ombre';
    next.hairStreak = pickMaybeNone(AVATAR_HAIR_STREAKS, 0.72, rng);
    next.hairStreakColor = sec;
    next.eyebrowColor = hc;
    next.facialHairColor = hc;
  }

  if (should('hibrido')) {
    const isFantasyRoll = onlyCategory === 'hibrido' || rng() < 0.45;
    if (isFantasyRoll) {
      next.ears = pick(AVATAR_EARS.filter((e) => e.id !== 'oculto'), rng).id;
      next.hybridHorns = pickMaybeNone(AVATAR_HYBRID_HORNS, onlyCategory === 'hibrido' ? 0.15 : 0.55, rng);
      next.hybridHornsColor = pick(['#d4ad55', '#e2e8f0', '#e11d48', '#22d3ee', '#7246a8', '#3d2215'], rng);
      next.hybridWings = pickMaybeNone(AVATAR_HYBRID_WINGS, onlyCategory === 'hibrido' ? 0.2 : 0.65, rng);
      next.hybridWingsColor = pick(['#f0ede6', '#7dd3fc', '#c084fc', '#f43f5e', '#1e293b', '#fde68a'], rng);
      next.hybridMark = pickMaybeNone(AVATAR_HYBRID_MARKS, onlyCategory === 'hibrido' ? 0.25 : 0.65, rng);
      next.hybridMarkColor = pick(['#fde68a', '#22d3ee', '#f472b6', '#a855f7', '#34d399', '#e11d48'], rng);
      next.hybridFangs = pick(AVATAR_HYBRID_FANGS, rng).id as NonNullable<CharacterAvatarConfig['hybridFangs']>;
      if (onlyCategory === 'hibrido' && rng() < 0.55) {
        const fantasySkins = SKIN_PALETTE.filter((s) => s.fantasy);
        if (fantasySkins.length > 0) {
          const ft = pick(fantasySkins, rng);
          next.skinColor = ft.skin;
          next.skinShadeColor = ft.shade;
        }
      }
    } else {
      next.ears = rng() < 0.65 ? 'humano' : pick(AVATAR_EARS.filter((e) => e.id !== 'oculto'), rng).id;
      next.hybridHorns = 'nenhum';
      next.hybridWings = 'nenhum';
      next.hybridMark = 'nenhum';
      next.hybridFangs = 'nenhum';
    }
  }

  if (should('rosto')) {
    const realisticEyes = AVATAR_EYES.filter((e) => e.id !== 'redondo' && e.id !== 'fechado');
    next.eyes = pick(realisticEyes, rng).id;
    next.pupil = rng() < 0.52 ? pick(['padrao', 'brilho'], rng) : pick(AVATAR_PUPILS, rng).id;
    next.eyeColorLeft = pick(EYE_PALETTE, rng);
    next.eyeColorRight = pick(EYE_PALETTE, rng);
    next.heterochromia = rng() < 0.22;
    next.eyeGaze = rng() < 0.72 ? 'centro' : (pick(AVATAR_EYE_GAZES, rng).id as CharacterAvatarConfig['eyeGaze']);
    next.eyebrows = pick(AVATAR_EYEBROWS.filter((b) => b.id !== 'nenhuma'), rng).id;
    next.nose = pick(AVATAR_NOSES.filter((n) => n.id !== 'nenhum'), rng).id;
    next.mouth = pick(AVATAR_MOUTHS, rng).id;
    next.mouthColor = pick(LIP_PALETTE, rng);
    next.lipIntensity = Number((0.2 + rng() * 0.55).toFixed(2));
  }

  if (should('detalhes')) {
    next.facialHair = pickMaybeNone(AVATAR_FACIAL_HAIR, 0.7, rng);
    next.facialHairColor = next.hairColor;
    next.makeup = pickMaybeNone(AVATAR_MAKEUP, 0.58, rng);
    next.makeupColor = pick(['#1d2432', '#611922', '#392259', '#d4ad55', '#2e1d14', '#7dd3fc'], rng);
    next.makeupIntensity = Number((0.35 + rng() * 0.45).toFixed(2));
    next.faceMark = pickMaybeNone(AVATAR_FACE_MARKS, 0.52, rng);
    next.faceMarkColor = pick(['#d4ad55', '#a82a34', '#7dd3fc', '#86efac', '#e8c78b'], rng);
    next.faceDetail = pickMaybeNone(AVATAR_FACE_DETAILS, 0.55, rng);
  }

  if (should('acessorios')) {
    const clothesPool = AVATAR_OUTFITS.filter((o) => o.id !== 'nenhum');
    next.outfit = pick(clothesPool, rng).id;
    next.outfitColor = rng() < 0.4 ? pick(['#efe6d4', '#d8cfc0', '#2f394a', '#4f3222'], rng) : palette.a;
    next.outfitAccent = palette.b;
    next.collar = pickMaybeNone(AVATAR_COLLARS, 0.32, rng);
    next.collarColor = rng() < 0.5 ? '#efe6d4' : palette.a;
    next.glasses = pickMaybeNone(AVATAR_GLASSES, 0.68, rng);
    next.glassesColor = pick(['#2D1C14', '#d4ad55', '#d8dfe8', '#1d2432', '#4f3222'], rng);
    next.headgear = pickMaybeNone(AVATAR_HEADGEAR, 0.55, rng);
    next.headgearColor = rng() < 0.45 ? '#efe6d4' : rng() < 0.55 ? palette.b : palette.a;
    next.earrings = pickMaybeNone(AVATAR_EARRINGS, 0.48, rng);
    next.earringsColor = pick(['#d4ad55', '#d8dfe8', '#d97b8a', '#7dd3fc'], rng);
    next.necklace = pickMaybeNone(AVATAR_NECKLACES, 0.52, rng);
    next.necklaceColor = rng() < 0.5 ? '#efe6d4' : next.earringsColor;
    next.backAccessory = pickMaybeNone(AVATAR_BACK_ACCESSORIES, 0.72, rng);
    next.backAccessoryColor = rng() < 0.5 ? palette.b : palette.a;
  }

  if (should('cena')) {
    next.backdrop = rng() < 0.35 ? 'pergaminho' : pick(AVATAR_BACKDROPS.filter((b) => b.id !== 'transparente'), rng).id;
    next.backdropColorA = next.backdrop === 'pergaminho' ? '#EFE7D8' : palette.bgA;
    next.backdropColorB = next.backdrop === 'pergaminho' ? '#E5D8C1' : palette.bgB;
    next.lightDir = pick(AVATAR_LIGHT_DIRS, rng).id as CharacterAvatarConfig['lightDir'];
    next.rimLight = rng() < 0.45;
    next.rimLightColor = palette.rim;
    next.rimLightIntensity = Number((0.35 + rng() * 0.35).toFixed(2));
    next.effect = pickMaybeNone(AVATAR_EFFECTS, 0.45, rng);
    next.frame = pickMaybeNone(AVATAR_FRAMES, 0.55, rng);
  }

  return next;
}

export function countTotalAvatarOptions(): number {
  return (
    AVATAR_RENDER_STYLES.length +
    AVATAR_BODY_TYPES.length +
    AVATAR_LIGHT_DIRS.length +
    AVATAR_EYE_GAZES.length +
    AVATAR_AGE_DETAILS.length +
    AVATAR_POSES.length +
    AVATAR_FACE_SHAPES.length +
    AVATAR_EARS.length +
    AVATAR_HAIR_BACK.length +
    AVATAR_HAIR_FRONT.length +
    AVATAR_HAIR_SIDE.length +
    AVATAR_HAIR_AHOGE.length +
    AVATAR_HAIR_COLOR_MODES.length +
    AVATAR_HAIR_STREAKS.length +
    AVATAR_HYBRID_HORNS.length +
    AVATAR_HYBRID_WINGS.length +
    AVATAR_HYBRID_MARKS.length +
    AVATAR_HYBRID_FANGS.length +
    AVATAR_EYES.length +
    AVATAR_PUPILS.length +
    AVATAR_EYEBROWS.length +
    AVATAR_NOSES.length +
    AVATAR_MOUTHS.length +
    AVATAR_FACIAL_HAIR.length +
    AVATAR_MAKEUP.length +
    AVATAR_FACE_MARKS.length +
    AVATAR_FACE_DETAILS.length +
    AVATAR_OUTFITS.length +
    AVATAR_COLLARS.length +
    AVATAR_GLASSES.length +
    AVATAR_HEADGEAR.length +
    AVATAR_EARRINGS.length +
    AVATAR_NECKLACES.length +
    AVATAR_BACK_ACCESSORIES.length +
    AVATAR_TORSO_SHAPES.length +
    AVATAR_PELVIS_SHAPES.length +
    AVATAR_FOOT_STYLES.length +
    AVATAR_OUTERWEAR.length +
    AVATAR_BOTTOM_OUTFITS.length +
    AVATAR_LEG_DETAILS.length +
    AVATAR_HYBRID_TAILS.length +
    AVATAR_BACKDROPS.length +
    AVATAR_EFFECTS.length +
    AVATAR_FRAMES.length +
    EXPRESSION_PRESETS.length +
    AVATAR_STYLE_PRESETS.length +
    SKIN_PALETTE.length +
    HAIR_PALETTE.length +
    EYE_PALETTE.length +
    LIP_PALETTE.length +
    OUTFIT_PALETTE.length +
    RIM_LIGHT_PALETTE.length
  );
}

