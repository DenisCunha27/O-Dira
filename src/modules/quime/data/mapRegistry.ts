import type { QuimeMapData } from '../types';
import { AREA_RESIDENCIAL_MAP } from './areaResidencialMap';
import { CABANA_INTERIOR_MAP } from './cabanaInteriorMap';
import { CASA_PADRAO_INTERIOR_MAP } from './casaPadraoInteriorMap';
import { CASA_PERSONAGEM_MAP } from './casaPersonagemMap';
import { FNAF_PIZZERIA_MAP } from './fnafPizzeriaMap';
import { PIZZERIA_FOREST_MAP } from './pizzeriaForestMap';
import { VILA_QUIME_MAP } from './vilaQuimeMap';

export const QUIME_MAPS: Record<string, QuimeMapData> = {
  [VILA_QUIME_MAP.id]: VILA_QUIME_MAP,
  [CASA_PERSONAGEM_MAP.id]: CASA_PERSONAGEM_MAP,
  [CABANA_INTERIOR_MAP.id]: CABANA_INTERIOR_MAP,
  [AREA_RESIDENCIAL_MAP.id]: AREA_RESIDENCIAL_MAP,
  [CASA_PADRAO_INTERIOR_MAP.id]: CASA_PADRAO_INTERIOR_MAP,
  [PIZZERIA_FOREST_MAP.id]: PIZZERIA_FOREST_MAP,
  [FNAF_PIZZERIA_MAP.id]: FNAF_PIZZERIA_MAP,
};

export function getQuimeMapById(id: string): QuimeMapData | undefined {
  return QUIME_MAPS[id];
}
