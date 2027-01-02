import type { FnafCustomPropPlacement } from '../fnaf/fnafTypes';
import type { QuimeMapData } from '../types';
import rawFnafPizzeria from './fnafPizzeria.json';

/**
 * Mantido vazio para fnaf_pizzeria porque todos os props vivem nativamente em `propsYSort`
 * usando `Fazbear_B`, permitindo editar tudo diretamente no Editor de Mapas do Quimê.
 */
export const FNAF_PIZZERIA_CUSTOM_PROPS: ReadonlyArray<FnafCustomPropPlacement> = [];

export const FNAF_PIZZERIA_MAP: QuimeMapData = structuredClone(
  rawFnafPizzeria as unknown as QuimeMapData
);
