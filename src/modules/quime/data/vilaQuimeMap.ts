import type { QuimeMapData } from '../types';
import rawVillage from './defaultVillage.json';

/**
 * Garante que a Vila Centro (`vila-quime-pracinha`) possua a trilha e o portal validado a Oeste
 * conectando ao mapa exterior `pizzeria_forest` (preservando quaisquer edições do Admin).
 */
export function ensureVilaWestPizzeriaPortal(village: QuimeMapData): QuimeMapData {
  if (village.id !== 'vila-quime-pracinha') return village;

  const hasWestPortal = (village.portals ?? []).some(
    (p) => p.id === 'west-pizzeria-forest' || p.targetMapId === 'pizzeria_forest'
  );
  if (hasWestPortal) return village;

  const nextDetails = village.groundDetails.map((row) => (row ? [...row] : []));
  if (nextDetails[9]) {
    for (let x = 0; x <= 5; x++) {
      if (!nextDetails[9][x]) {
        nextDetails[9][x] = { sheet: 'Outside_B', tx: 12, ty: 1 };
      }
    }
  }

  const hasWestSign = village.propsYSort.some((p) => p.id === 'west-pizzeria-sign');
  const nextProps = hasWestSign
    ? village.propsYSort
    : [
        ...village.propsYSort,
        {
          id: 'west-pizzeria-sign',
          sheet: 'Outside_B',
          tx: 9,
          ty: 1,
          tw: 1,
          th: 1,
          x: 2.2,
          y: 7.75,
          hue: 335,
          shadow: true,
          objectAction: 'sign' as const,
          description:
            "← TRILHA DO BOSQUE OESTE: Floresta da Pizzaria · Freddy Fazbear's Pizza.",
          collision: { ox: 10, oy: 20, w: 28, h: 22 },
        },
      ];

  const nextInteractables = [
    ...(village.interactables ?? []),
    ...(hasWestSign
      ? []
      : [
          {
            id: 'int-west-pizzeria-sign',
            label: 'Placa do Bosque Oeste',
            tx: 2.7,
            ty: 8.25,
            radiusPx: 68,
            objectAction: 'sign' as const,
            linkedPropId: 'west-pizzeria-sign',
            lines: [
              "← TRILHA DO BOSQUE OESTE: Floresta da Pizzaria · Freddy Fazbear's Pizza.",
            ],
          },
        ]),
  ];

  return {
    ...village,
    groundDetails: nextDetails,
    propsYSort: nextProps,
    interactables: nextInteractables,
    portals: [
      ...(village.portals ?? []),
      {
        id: 'west-pizzeria-forest',
        tx: 0.08,
        ty: 8.2,
        tw: 0.85,
        th: 1.8,
        targetMapId: 'pizzeria_forest',
        targetTx: 33.2,
        targetTy: 11.6,
        targetDirection: 'left',
        label: 'Ir para Floresta da Pizzaria',
      },
    ],
  };
}

export const VILA_QUIME_MAP: QuimeMapData = ensureVilaWestPizzeriaPortal(
  structuredClone(rawVillage as unknown as QuimeMapData)
);
