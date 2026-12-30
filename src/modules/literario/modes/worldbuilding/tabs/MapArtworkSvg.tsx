import type {
  MapDrawing,
  MapPalette,
  MapPreset,
  MapShape,
  MapStamp,
  MapTerrainKind,
} from '../../../../../core/types/vault';

interface MapArtworkSvgProps {
  preset: MapPreset;
  showGrid: boolean;
  darkMode: boolean;
  scaleUnit: string;
  scaleFactor: number;
  showCompass?: boolean;
  showScaleBar?: boolean;
  forGlobeTexture?: boolean;
  drawing?: MapDrawing;
  liveShape?: { kind: MapTerrainKind; points: Array<{ x: number; y: number }>; closed: boolean } | null;
  eraserActive?: boolean;
  onEraseShape?: (id: string) => void;
  onEraseStamp?: (id: string) => void;
  onEraseLabel?: (id: string) => void;
  svgId?: string;
}

function getPaletteTokens(palette: MapPalette | undefined, darkMode: boolean) {
  const effective: MapPalette = palette || (darkMode ? 'noturno' : 'nautico');
  switch (effective) {
    case 'pergaminho':
      return {
        seaBg: '#EDE3CF',
        seaDeep: '#E0D2B6',
        shelf: '#F5EFE1',
        land: '#FBF7EE',
        landHigh: '#EADEC6',
        forest: '#CAD6B8',
        desert: '#EED39C',
        snow: '#F9FAF8',
        river: '#7E9AA8',
        road: '#8A5A2B',
        borderLine: '#9F2A2A',
        coast: '#5B4631',
        contour: '#B9A384',
        ink: '#4D3B28',
        gridColor: 'rgba(91,70,49,0.14)',
      };
    case 'botanico':
      return {
        seaBg: '#DAE7E1',
        seaDeep: '#C9DBD3',
        shelf: '#E8F0EC',
        land: '#F4F7F1',
        landHigh: '#E0E8DA',
        forest: '#A9C8A6',
        desert: '#E7DAB4',
        snow: '#F6FAF7',
        river: '#5C939A',
        road: '#7C6346',
        borderLine: '#9F2A3E',
        coast: '#2E4C3E',
        contour: '#8FA899',
        ink: '#294437',
        gridColor: 'rgba(46,76,62,0.13)',
      };
    case 'noturno':
      return {
        seaBg: '#101824',
        seaDeep: '#0B121C',
        shelf: '#182436',
        land: '#222D3D',
        landHigh: '#2E3C52',
        forest: '#1E3A2F',
        desert: '#473B27',
        snow: '#526074',
        river: '#4C799B',
        road: '#A9824D',
        borderLine: '#DC6B6B',
        coast: '#7A8CA5',
        contour: '#3B4B63',
        ink: '#A6B6CC',
        gridColor: 'rgba(148,163,184,0.13)',
      };
    default:
      return {
        seaBg: '#E3EAF0',
        seaDeep: '#D5E0E9',
        shelf: '#ECF1F5',
        land: '#F4F3EE',
        landHigh: '#E7E5DC',
        forest: '#BFD4B9',
        desert: '#EFE0B9',
        snow: '#FAFCFD',
        river: '#6C96B8',
        road: '#8D673A',
        borderLine: '#B91C1C',
        coast: '#475569',
        contour: '#B8C0C8',
        ink: '#475569',
        gridColor: 'rgba(51,65,85,0.14)',
      };
  }
}

export function buildSmoothPath(points: Array<{ x: number; y: number }>, closed: boolean): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) {
    return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}${closed ? ' Z' : ''}`;
  }
  const cmds: string[] = [];
  if (closed) {
    const startMidX = (points[points.length - 1].x + points[0].x) / 2;
    const startMidY = (points[points.length - 1].y + points[0].y) / 2;
    cmds.push(`M ${startMidX.toFixed(1)} ${startMidY.toFixed(1)}`);
    for (let i = 0; i < points.length; i++) {
      const curr = points[i];
      const next = points[(i + 1) % points.length];
      const midX = (curr.x + next.x) / 2;
      const midY = (curr.y + next.y) / 2;
      cmds.push(`Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`);
    }
    cmds.push('Z');
  } else {
    cmds.push(`M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`);
    for (let i = 1; i < points.length - 1; i++) {
      const curr = points[i];
      const next = points[i + 1];
      const midX = (curr.x + next.x) / 2;
      const midY = (curr.y + next.y) / 2;
      cmds.push(`Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`);
    }
    const last = points[points.length - 1];
    cmds.push(`L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`);
  }
  return cmds.join(' ');
}

function renderStampGlyph(stamp: MapStamp, coast: string, land: string, ink: string) {
  const scale = stamp.size === 'sm' ? 0.72 : stamp.size === 'lg' ? 1.45 : 1.05;
  return (
    <g transform={`translate(${stamp.x}, ${stamp.y}) scale(${scale})`}>
      {stamp.kind === 'montanha' && (
        <g stroke={coast} strokeWidth="1.6" strokeLinejoin="round">
          <path d="M-20,10 L-4,-14 L12,10 Z" fill={land} />
          <path d="M-4,-14 L2,10 L12,10 Z" fill={coast} opacity="0.22" stroke="none" />
          <path d="M2,10 L12,-7 L22,10 Z" fill={land} />
        </g>
      )}
      {stamp.kind === 'pico' && (
        <g stroke={coast} strokeWidth="1.7" strokeLinejoin="round">
          <path d="M-16,12 L0,-18 L16,12 Z" fill={land} />
          <path d="M-5,-8 L0,-18 L5,-8 L2,-5 L-2,-6 Z" fill="#FFFFFF" opacity="0.85" />
          <path d="M0,-18 L4,12 L16,12 Z" fill={coast} opacity="0.2" stroke="none" />
        </g>
      )}
      {stamp.kind === 'floresta' && (
        <g stroke={coast} strokeWidth="1.2" strokeLinejoin="round">
          <path d="M-11,9 L-6,-6 L-1,9 Z" fill="#5F8D65" opacity="0.85" />
          <path d="M1,9 L6,-8 L11,9 Z" fill="#4E7C55" opacity="0.9" />
          <path d="M-5,11 L0,-12 L5,11 Z" fill="#6F9F74" />
          <line x1="0" y1="11" x2="0" y2="15" strokeWidth="1.6" />
        </g>
      )}
      {stamp.kind === 'cidade' && (
        <g stroke={coast} strokeWidth="1.3" fill={land}>
          <rect x="-14" y="-2" width="8" height="12" />
          <rect x="-5" y="-10" width="10" height="20" />
          <rect x="6" y="-4" width="8" height="14" />
          <polygon points="-5,-10 0,-16 5,-10" fill={coast} opacity="0.7" />
          <polygon points="-14,-2 -10,-6 -6,-2" fill={coast} opacity="0.55" />
        </g>
      )}
      {stamp.kind === 'castelo' && (
        <g stroke={coast} strokeWidth="1.4" fill={land}>
          <rect x="-14" y="-6" width="28" height="17" />
          <rect x="-16" y="-12" width="6" height="23" />
          <rect x="10" y="-12" width="6" height="23" />
          <path d="M-4,11 L-4,3 A4,4 0 0 1 4,3 L4,11 Z" fill={coast} opacity="0.55" />
          <line x1="0" y1="-6" x2="0" y2="-16" />
          <polygon points="0,-16 7,-13 0,-10" fill={coast} />
        </g>
      )}
      {stamp.kind === 'porto' && (
        <g stroke={coast} strokeWidth="1.6" fill="none" strokeLinecap="round">
          <circle cx="0" cy="-10" r="3" />
          <line x1="0" y1="-7" x2="0" y2="11" />
          <line x1="-7" y1="-2" x2="7" y2="-2" />
          <path d="M-11,4 C-10,12 10,12 11,4" />
        </g>
      )}
      {stamp.kind === 'farol' && (
        <g stroke={coast} strokeWidth="1.4">
          <polygon points="-6,12 -3,-9 3,-9 6,12" fill={land} />
          <rect x="-4" y="-14" width="8" height="5" fill="#FDE68A" />
          <polygon points="-5,-14 0,-19 5,-14" fill={coast} />
          <line x1="-13" y1="-12" x2="-7" y2="-11" strokeDasharray="2 2" />
          <line x1="7" y1="-11" x2="13" y2="-12" strokeDasharray="2 2" />
        </g>
      )}
      {stamp.kind === 'ruina' && (
        <g stroke={coast} strokeWidth="1.4" fill={land}>
          <rect x="-13" y="-6" width="5" height="16" />
          <rect x="-3" y="-2" width="5" height="12" />
          <rect x="7" y="-10" width="5" height="20" />
          <line x1="-15" y1="10" x2="15" y2="10" strokeWidth="1.8" />
          <path d="M-14,-6 L1,-8" strokeDasharray="3 2" />
        </g>
      )}
      {stamp.kind === 'vulcao' && (
        <g stroke={coast} strokeWidth="1.5" strokeLinejoin="round">
          <polygon points="-18,12 -5,-10 5,-10 18,12" fill={land} />
          <path d="M-5,-10 Q0,-6 5,-10" fill="#DC2626" stroke="#B91C1C" />
          <path d="M-2,-13 C-6,-20 4,-22 0,-27" fill="none" stroke={ink} opacity="0.7" />
        </g>
      )}
      {stamp.kind === 'navio' && (
        <g stroke={coast} strokeWidth="1.3" strokeLinejoin="round">
          <path d="M-14,5 L14,5 L9,12 L-9,12 Z" fill={coast} opacity="0.75" />
          <line x1="0" y1="5" x2="0" y2="-14" strokeWidth="1.6" />
          <path d="M0,-12 Q11,-4 0,3 Z" fill={land} />
          <path d="M-1,-9 Q-9,-3 -1,2 Z" fill={land} opacity="0.85" />
        </g>
      )}
      {stamp.kind === 'estrela' && (
        <polygon
          points="0,-13 3.5,-3.5 13,0 3.5,3.5 0,13 -3.5,3.5 -13,0 -3.5,-3.5"
          fill={ink}
          opacity="0.8"
        />
      )}
    </g>
  );
}

export function MapArtworkSvg({
  preset,
  showGrid,
  darkMode,
  scaleUnit,
  scaleFactor,
  showCompass = true,
  showScaleBar = true,
  forGlobeTexture = false,
  drawing,
  liveShape,
  eraserActive = false,
  onEraseShape,
  onEraseStamp,
  onEraseLabel,
  svgId,
}: MapArtworkSvgProps) {
  const t = getPaletteTokens(drawing?.palette, darkMode);

  const shapeStyle = (shape: Pick<MapShape, 'kind' | 'closed' | 'strokeWidth'>) => {
    switch (shape.kind) {
      case 'terra':
        return { fill: t.land, stroke: t.coast, strokeWidth: 2.2, opacity: 1, dash: undefined };
      case 'planalto':
        return { fill: t.landHigh, stroke: t.contour, strokeWidth: 1.3, opacity: 0.92, dash: undefined };
      case 'floresta':
        return { fill: t.forest, stroke: t.coast, strokeWidth: 1, opacity: 0.72, dash: '3 3' };
      case 'deserto':
        return { fill: t.desert, stroke: t.contour, strokeWidth: 1, opacity: 0.85, dash: undefined };
      case 'neve':
        return { fill: t.snow, stroke: t.contour, strokeWidth: 1, opacity: 0.9, dash: undefined };
      case 'agua':
        return { fill: t.seaBg, stroke: t.coast, strokeWidth: 1.5, opacity: 1, dash: undefined };
      case 'rio':
        return {
          fill: 'none',
          stroke: t.river,
          strokeWidth: shape.strokeWidth || 3.2,
          opacity: 0.92,
          dash: undefined,
        };
      case 'estrada':
        return {
          fill: 'none',
          stroke: t.road,
          strokeWidth: shape.strokeWidth || 2.1,
          opacity: 0.85,
          dash: '6 4',
        };
      case 'fronteira':
        return {
          fill: 'none',
          stroke: t.borderLine,
          strokeWidth: shape.strokeWidth || 2.2,
          opacity: 0.78,
          dash: '10 5 2 5',
        };
    }
  };

  return (
    <svg
      id={svgId}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1200 760"
      className="w-full h-full block select-none"
      preserveAspectRatio="none"
    >
      <defs>
        <radialGradient id="seaVignette" cx="50%" cy="48%" r="65%">
          <stop offset="0%" stopColor={t.seaBg} />
          <stop offset="100%" stopColor={t.seaDeep} />
        </radialGradient>
      </defs>

      {/* Ocean / Parchment backdrop */}
      <rect x="0" y="0" width="1200" height="760" fill="url(#seaVignette)" />

      {/* Optional Latitude / Longitude Cartographic Grid */}
      {showGrid && (
        <g stroke={t.gridColor} strokeWidth="1" pointerEvents="none">
          {[120, 240, 360, 480, 600, 720, 840, 960, 1080].map((x) => (
            <line key={`gx-${x}`} x1={x} y1="24" x2={x} y2="736" />
          ))}
          {[110, 220, 330, 440, 550, 660].map((y) => (
            <line key={`gy-${y}`} x1="24" y1={y} x2="1176" y2={y} />
          ))}
          <line x1="1085" y1="640" x2="140" y2="110" strokeDasharray="3 7" />
          <line x1="1085" y1="640" x2="380" y2="24" strokeDasharray="3 7" />
          <line x1="1085" y1="640" x2="24" y2="410" strokeDasharray="3 7" />
        </g>
      )}

      {/* Preset procedural starter maps */}
      {preset === 'archipelago' && (
        <g pointerEvents="none">
          <path
            d="M210,160 C290,95 435,98 495,180 C540,245 480,320 390,330 C300,340 190,280 210,160 Z"
            fill={t.shelf}
            opacity="0.7"
          />
          <path
            d="M590,320 C690,275 820,305 875,400 C915,470 840,565 730,555 C625,545 545,420 590,320 Z"
            fill={t.shelf}
            opacity="0.7"
          />
          <path
            d="M365,455 C450,415 565,445 595,525 C615,590 525,655 430,635 C340,615 315,495 365,455 Z"
            fill={t.shelf}
            opacity="0.65"
          />
          <path
            d="M845,155 C915,120 1020,165 1030,245 C1038,305 960,340 895,305 C830,270 805,180 845,155 Z"
            fill={t.shelf}
            opacity="0.68"
          />
          <path
            d="M115,310 C185,275 290,315 305,390 C318,455 245,515 170,490 C100,465 80,350 115,310 Z"
            fill={t.shelf}
            opacity="0.65"
          />
          <path
            d="M250,185 L290,145 L355,132 L418,148 L458,196 L444,242 L405,268 L352,292 L292,286 L246,246 L236,210 Z"
            fill={t.land}
            stroke={t.coast}
            strokeWidth="2"
          />
          <path
            d="M285,180 L345,162 L402,182 L416,225 L368,255 L302,248 L272,216 Z"
            fill={t.landHigh}
            stroke={t.contour}
            strokeWidth="1"
          />
          <path
            d="M302,195 L322,175 L342,198 M334,192 L356,168 L378,195 M364,205 L385,186 L402,208"
            fill="none"
            stroke={t.coast}
            strokeWidth="1.2"
          />
          <path
            d="M150,350 L205,322 L262,340 L276,388 L248,438 L192,448 L148,415 Z"
            fill={t.land}
            stroke={t.coast}
            strokeWidth="1.8"
          />
          <path
            d="M640,362 L712,332 L788,350 L832,402 L826,462 L772,508 L705,512 L646,472 L628,418 Z"
            fill={t.land}
            stroke={t.coast}
            strokeWidth="2"
          />
          <path
            d="M675,382 L742,366 L788,402 L776,458 L715,472 L668,438 Z"
            fill={t.landHigh}
            stroke={t.contour}
            strokeWidth="1"
          />
          <path
            d="M748,378 C735,402 722,422 695,436 C672,448 652,444 636,434"
            fill="none"
            stroke={t.river}
            strokeWidth="2"
          />
          <path
            d="M425,495 L488,472 L542,496 L556,544 L518,582 L456,578 L416,540 Z"
            fill={t.land}
            stroke={t.coast}
            strokeWidth="1.6"
          />
          <path
            d="M882,198 C912,165 972,175 992,218 C1006,250 976,292 930,288 C884,284 858,228 882,198 Z"
            fill={t.land}
            stroke={t.coast}
            strokeWidth="1.8"
          />
          <circle cx="936" cy="234" r="22" fill={t.seaBg} stroke={t.coast} strokeWidth="1.2" />
          <ellipse cx="548" cy="242" rx="18" ry="10" fill={t.land} stroke={t.coast} strokeWidth="1.2" />
          <ellipse cx="322" cy="596" rx="22" ry="12" fill={t.land} stroke={t.coast} strokeWidth="1.2" />
          <ellipse cx="892" cy="542" rx="16" ry="9" fill={t.land} stroke={t.coast} strokeWidth="1.2" />
        </g>
      )}

      {preset === 'citadel' && (
        <g pointerEvents="none">
          <path
            d="M120,680 C160,510 260,170 600,140 C940,170 1040,510 1080,680 L840,680 C820,585 740,545 600,545 C460,545 380,585 360,680 Z"
            fill={t.land}
            stroke={t.coast}
            strokeWidth="2.5"
          />
          <path d="M360,655 L520,655 M680,655 L840,655" stroke={t.coast} strokeWidth="7" strokeLinecap="round" />
          <circle cx="600" cy="340" r="220" fill="none" stroke={t.contour} strokeWidth="2" />
          <circle cx="600" cy="340" r="150" fill={t.landHigh} stroke={t.coast} strokeWidth="2" />
          <circle cx="600" cy="340" r="78" fill={t.land} stroke={t.coast} strokeWidth="2.4" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <line
                key={deg}
                x1={600 + Math.cos(rad) * 78}
                y1={340 + Math.sin(rad) * 78}
                x2={600 + Math.cos(rad) * 220}
                y2={340 + Math.sin(rad) * 220}
                stroke={t.contour}
                strokeWidth="1.5"
              />
            );
          })}
          <circle cx="600" cy="340" r="26" fill={t.shelf} stroke={t.coast} strokeWidth="2" />
        </g>
      )}

      {preset === 'continent' && (
        <g pointerEvents="none">
          <path
            d="M170,220 C270,115 510,95 690,150 C880,120 1040,235 1010,390 C980,540 830,640 650,620 C490,655 290,595 210,480 C130,390 120,295 170,220 Z"
            fill={t.shelf}
            opacity="0.6"
          />
          <path
            d="M210,245 L335,165 L520,152 L675,190 L835,172 L955,255 L970,385 L885,515 L745,575 L595,560 L435,590 L285,525 L195,410 Z"
            fill={t.land}
            stroke={t.coast}
            strokeWidth="2.2"
          />
          <path
            d="M360,255 L520,220 L710,260 L795,380 L650,470 L450,455 L345,355 Z"
            fill={t.landHigh}
            stroke={t.contour}
            strokeWidth="1"
          />
          <path
            d="M420,275 L450,235 L480,278 M475,272 L512,226 L548,275 M540,280 L575,240 L608,282 M610,295 L645,258 L678,298"
            fill="none"
            stroke={t.coast}
            strokeWidth="1.5"
          />
          <path
            d="M520,280 C535,345 510,405 465,455 C420,505 390,535 375,565"
            fill="none"
            stroke={t.river}
            strokeWidth="2.4"
          />
        </g>
      )}

      {preset === 'world' && (
        <g pointerEvents="none">
          {/* Equator & Tropics subtle reference */}
          <line x1="0" y1="380" x2="1200" y2="380" stroke={t.gridColor} strokeWidth="1.2" strokeDasharray="8 6" />
          <line x1="0" y1="225" x2="1200" y2="225" stroke={t.gridColor} strokeWidth="0.8" strokeDasharray="4 8" />
          <line x1="0" y1="535" x2="1200" y2="535" stroke={t.gridColor} strokeWidth="0.8" strokeDasharray="4 8" />

          {/* Polar ice caps (seamless across X=0..1200) */}
          <path
            d="M0,0 L1200,0 L1200,54 Q1050,74 900,50 Q750,34 600,58 Q450,76 300,48 Q150,32 0,54 Z"
            fill={t.snow}
            stroke={t.contour}
            strokeWidth="1.2"
            opacity="0.92"
          />
          <path
            d="M0,760 L1200,760 L1200,706 Q1050,688 900,712 Q750,726 600,698 Q450,682 300,710 Q150,728 0,706 Z"
            fill={t.snow}
            stroke={t.contour}
            strokeWidth="1.2"
            opacity="0.92"
          />

          {/* Western Continent (North & South) */}
          <path
            d="M95,145 C175,98 295,108 355,175 C405,232 372,315 305,342 C275,356 262,385 288,418 C345,455 375,542 325,612 C282,668 210,645 190,565 C172,492 182,425 142,372 C85,320 55,212 95,145 Z"
            fill={t.shelf}
            opacity="0.6"
          />
          <path
            d="M118,162 L195,124 L288,136 L342,192 L322,265 L268,318 L242,366 L265,412 L328,468 L345,548 L296,625 L235,612 L212,525 L196,422 L152,354 L102,272 Z"
            fill={t.land}
            stroke={t.coast}
            strokeWidth="2"
          />
          <path
            d="M162,185 L232,162 L286,204 L256,265 L182,258 Z"
            fill={t.forest}
            opacity="0.68"
          />
          <path
            d="M150,210 L172,182 L194,212 M186,225 L208,195 L230,226 M252,475 L274,448 L296,478 M276,515 L298,488 L318,518"
            fill="none"
            stroke={t.coast}
            strokeWidth="1.3"
          />
          <path
            d="M235,442 C255,478 272,518 258,568"
            fill="none"
            stroke={t.river}
            strokeWidth="2"
          />

          {/* Central & Eastern Supercontinent */}
          <path
            d="M465,135 C595,88 785,95 925,152 C1048,202 1085,335 1025,432 C972,515 860,545 775,495 C725,465 695,492 652,542 C585,592 482,562 455,468 C432,385 415,210 465,135 Z"
            fill={t.shelf}
            opacity="0.6"
          />
          <path
            d="M495,158 L625,118 L772,126 L908,176 L1015,268 L1002,382 L918,468 L815,475 L735,425 L665,455 L615,532 L528,518 L482,425 L478,285 Z"
            fill={t.land}
            stroke={t.coast}
            strokeWidth="2.1"
          />
          <path
            d="M555,215 L685,185 L815,222 L862,315 L745,358 L585,335 L535,265 Z"
            fill={t.landHigh}
            stroke={t.contour}
            strokeWidth="1"
          />
          <path
            d="M695,285 C748,275 812,302 848,348 C812,385 735,392 688,358 Z"
            fill={t.desert}
            opacity="0.72"
          />
          <path
            d="M555,175 C605,152 678,158 725,192 C692,228 605,232 555,198 Z"
            fill={t.forest}
            opacity="0.65"
          />
          <path
            d="M615,248 L642,216 L668,250 M662,254 L692,220 L720,256 M715,260 L744,228 L772,262"
            fill="none"
            stroke={t.coast}
            strokeWidth="1.4"
          />
          <path
            d="M652,258 C668,312 642,375 598,425 C568,458 552,485 546,512"
            fill="none"
            stroke={t.river}
            strokeWidth="2.2"
          />
          <path
            d="M785,265 C835,295 885,335 928,395"
            fill="none"
            stroke={t.river}
            strokeWidth="1.9"
          />

          {/* Southern Archipelago / Island Continent */}
          <path
            d="M845,545 C925,512 1035,532 1075,595 C1102,638 1052,682 965,672 C882,662 812,592 845,545 Z"
            fill={t.shelf}
            opacity="0.6"
          />
          <path
            d="M875,565 L958,542 L1042,575 L1052,628 L985,654 L902,642 L864,602 Z"
            fill={t.land}
            stroke={t.coast}
            strokeWidth="1.8"
          />
          <ellipse cx="412" cy="488" rx="22" ry="12" fill={t.land} stroke={t.coast} strokeWidth="1.3" />
          <ellipse cx="1125" cy="412" rx="20" ry="11" fill={t.land} stroke={t.coast} strokeWidth="1.3" />
          <ellipse cx="48" cy="412" rx="18" ry="10" fill={t.land} stroke={t.coast} strokeWidth="1.3" />
        </g>
      )}

      {/* User Visual Map Creator Layer: Drawn Terrain Shapes & Paths */}
      {drawing?.shapes.map((shape) => {
        const st = shapeStyle(shape);
        const d = buildSmoothPath(shape.points, shape.closed);
        if (!d) return null;
        return (
          <g
            key={shape.id}
            onClick={(e) => {
              if (eraserActive && onEraseShape) {
                e.stopPropagation();
                onEraseShape(shape.id);
              }
            }}
            className={eraserActive ? 'cursor-pointer hover:opacity-35 transition-opacity' : ''}
          >
            {shape.kind === 'terra' && shape.closed && (
              <path
                d={d}
                fill={t.shelf}
                stroke={t.shelf}
                strokeWidth="16"
                strokeLinejoin="round"
                opacity="0.55"
              />
            )}
            <path
              d={d}
              fill={st.fill}
              stroke={st.stroke}
              strokeWidth={st.strokeWidth}
              strokeDasharray={st.dash}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={st.opacity}
            />
          </g>
        );
      })}

      {/* Live Preview Shape while painting */}
      {liveShape && liveShape.points.length > 1 && (
        <path
          d={buildSmoothPath(liveShape.points, liveShape.closed)}
          fill={liveShape.closed ? shapeStyle(liveShape).fill : 'none'}
          stroke={shapeStyle(liveShape).stroke}
          strokeWidth={shapeStyle(liveShape).strokeWidth}
          strokeDasharray="6 4"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.72"
          pointerEvents="none"
        />
      )}

      {/* User Visual Map Creator Layer: Vector Cartographic Stamps */}
      {drawing?.stamps.map((stamp) => (
        <g
          key={stamp.id}
          onClick={(e) => {
            if (eraserActive && onEraseStamp) {
              e.stopPropagation();
              onEraseStamp(stamp.id);
            }
          }}
          className={eraserActive ? 'cursor-pointer hover:opacity-30 transition-opacity' : ''}
        >
          {eraserActive && (
            <circle cx={stamp.x} cy={stamp.y} r="20" fill="transparent" />
          )}
          {renderStampGlyph(stamp, t.coast, t.land, t.ink)}
        </g>
      ))}

      {/* User Visual Map Creator Layer: Region Cartographic Labels */}
      {drawing?.labels.map((lbl) => {
        const fontSize = lbl.size === 'sm' ? 13 : lbl.size === 'lg' ? 24 : 17;
        return (
          <text
            key={lbl.id}
            x={lbl.x}
            y={lbl.y}
            textAnchor="middle"
            fill={t.ink}
            stroke={t.seaBg}
            strokeWidth={4}
            strokeLinejoin="round"
            style={{ paintOrder: 'stroke' }}
            fontSize={fontSize}
            fontFamily="Fraunces, Georgia, serif"
            fontStyle={lbl.italic !== false ? 'italic' : 'normal'}
            letterSpacing={lbl.size === 'lg' ? 3 : 0.8}
            opacity="0.88"
            onClick={(e) => {
              if (eraserActive && onEraseLabel) {
                e.stopPropagation();
                onEraseLabel(lbl.id);
              }
            }}
            className={eraserActive ? 'cursor-pointer hover:opacity-30 transition-opacity' : ''}
          >
            {lbl.text}
          </text>
        );
      })}

      {/* Decorative Archival Double Border Neatline */}
      {!forGlobeTexture && (
        <>
          <rect
            x="16"
            y="16"
            width="1168"
            height="728"
            fill="none"
            stroke={t.coast}
            strokeWidth="1.6"
            opacity="0.65"
            pointerEvents="none"
          />
          <rect
            x="22"
            y="22"
            width="1156"
            height="716"
            fill="none"
            stroke={t.coast}
            strokeWidth="0.7"
            opacity="0.5"
            pointerEvents="none"
          />
        </>
      )}

      {/* Compass Rose (Bottom Right) */}
      {showCompass && !forGlobeTexture && (
        <g transform="translate(1085, 640)" opacity="0.82" pointerEvents="none">
          <circle r="38" fill="none" stroke={t.coast} strokeWidth="0.9" />
          <circle r="31" fill="none" stroke={t.coast} strokeWidth="0.6" strokeDasharray="2 3" />
          <polygon points="0,-46 7,-7 0,-12 -7,-7" fill={t.coast} />
          <polygon points="0,46 6,7 0,12 -6,7" fill="none" stroke={t.coast} strokeWidth="1" />
          <polygon points="46,0 7,6 12,0 7,-6" fill="none" stroke={t.coast} strokeWidth="1" />
          <polygon points="-46,0 -7,6 -12,0 -7,-6" fill="none" stroke={t.coast} strokeWidth="1" />
          <text x="0" y="-52" textAnchor="middle" fontSize="11" fontFamily="IBM Plex Mono, monospace" fill={t.ink} fontWeight="600">
            N
          </text>
          <text x="0" y="61" textAnchor="middle" fontSize="9" fontFamily="IBM Plex Mono, monospace" fill={t.ink}>
            S
          </text>
          <text x="56" y="3" textAnchor="middle" fontSize="9" fontFamily="IBM Plex Mono, monospace" fill={t.ink}>
            L
          </text>
          <text x="-56" y="3" textAnchor="middle" fontSize="9" fontFamily="IBM Plex Mono, monospace" fill={t.ink}>
            O
          </text>
        </g>
      )}

      {/* Scale Bar (Bottom Left) */}
      {showScaleBar && !forGlobeTexture && (
        <g transform="translate(52, 690)" opacity="0.85" pointerEvents="none">
          <line x1="0" y1="0" x2="180" y2="0" stroke={t.coast} strokeWidth="2" />
          <line x1="0" y1="-5" x2="0" y2="5" stroke={t.coast} strokeWidth="1.5" />
          <line x1="90" y1="-4" x2="90" y2="4" stroke={t.coast} strokeWidth="1.2" />
          <line x1="180" y1="-5" x2="180" y2="5" stroke={t.coast} strokeWidth="1.5" />
          <text x="0" y="17" textAnchor="start" fontSize="10" fontFamily="IBM Plex Mono, monospace" fill={t.ink}>
            0
          </text>
          <text x="90" y="17" textAnchor="middle" fontSize="10" fontFamily="IBM Plex Mono, monospace" fill={t.ink}>
            {Math.round(scaleFactor / 2)}
          </text>
          <text x="180" y="17" textAnchor="end" fontSize="10" fontFamily="IBM Plex Mono, monospace" fill={t.ink}>
            {scaleFactor} {scaleUnit}
          </text>
        </g>
      )}
    </svg>
  );
}
