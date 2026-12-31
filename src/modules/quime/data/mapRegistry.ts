import type { QuimeMapData } from '../types';
import { CABANA_INTERIOR_MAP } from './cabanaInteriorMap';
import { VILA_QUIME_MAP } from './vilaQuimeMap';

export const QUIME_MAPS: Record<string, QuimeMapData> = {
  [VILA_QUIME_MAP.id]: VILA_QUIME_MAP,
  [CABANA_INTERIOR_MAP.id]: CABANA_INTERIOR_MAP,
};

export function getQuimeMapById(id: string): QuimeMapData | undefined {
  return QUIME_MAPS[id];
}
