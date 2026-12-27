/**
 * GachaInclusiveVectors — Pure procedural SVG components for Gacha Nebula's inclusive
 * character system: continuous joint bridges, decoupled body/bust diversity contours,
 * curly/coily/afro hairstyles (3A-4C, locs, box braids, twists), wheelchairs, prostheses,
 * mobility aids, hearing aids, vitiligo patterns, braces/fangs, rings, and expanded
 * procedural capes, tails, and wings.
 *
 * Pure React + SVG, strict TypeScript (zero `any`), zero external dependencies.
 */

import type { ReactElement } from 'react';
import {
  deriveDarkOutline,
  deriveLightTint,
  type GachaAfroHairId,
  type GachaBodyType,
  type GachaBustContour,
  type GachaExtraCapeId,
  type GachaExtraTailId,
  type GachaExtraWingsId,
  type GachaFangsStyle,
  type GachaMobilityAidStyle,
  type GachaProsthesisStyle,
  type GachaSlotColors,
  type GachaVitiligoPattern,
  type GachaWheelchairStyle,
} from '../../../../../../shared/utils/gachaNebulaTypes';

// ============================================================================
// 1. CONTINUOUS JOINT BRIDGES
// ============================================================================

export interface ContinuousJointBridgeProps {
  partName: string;
  skinColor: string;
  skinOutline: string;
  coverColor?: string;
  coverOutline?: string;
  enabled: boolean;
}

/**
 * Smooth rounded anatomical joint caps positioned in each bone's Flash local space
 * so poses and body morphs never reveal detached gaps at pelvis, shoulders, elbows,
 * hips, knees, or neck.
 */
export function ContinuousJointBridge({
  partName,
  skinColor,
  skinOutline,
  coverColor,
  coverOutline,
  enabled,
}: ContinuousJointBridgeProps): ReactElement | null {
  if (!enabled) return null;

  const fill = coverColor ?? skinColor;
  const stroke = coverOutline ?? skinOutline;

  switch (partName) {
    case 'body':
      return (
        <g data-inclusive-joint="body" pointerEvents="none">
          {/* Shoulder socket fill bridges */}
          <circle cx={-15.5} cy={-14.5} r={6.2} fill={fill} />
          <circle cx={11.5} cy={-13.5} r={5.8} fill={fill} />
          {/* Pelvis / hip saddle eliminating torso-to-thigh seam */}
          <path
            d="M -18.5 23.5 Q -20.5 34.5 -11.5 40 Q 0 43.2 11.8 39.8 Q 20.6 34.2 19.2 23.5 Q 9.5 28.5 0 28.5 Q -9.5 28.5 -18.5 23.5 Z"
            fill={fill}
          />
          <path
            d="M -17.8 33.2 Q -10.5 41.2 0 41.8 Q 11 41 18.2 32.8"
            fill="none"
            stroke={stroke}
            strokeWidth={1.6}
            strokeLinecap="round"
          />
        </g>
      );

    case 'shoulder':
    case 'backshoulder':
      return (
        <g data-inclusive-joint={partName} pointerEvents="none">
          {/* Top deltoid ball cap */}
          <ellipse cx={4.2} cy={-13.8} rx={6.4} ry={5.6} fill={fill} />
          <path
            d="M -1.5 -15.5 Q 4.2 -20.4 9.6 -14.6"
            fill="none"
            stroke={stroke}
            strokeWidth={1.55}
            strokeLinecap="round"
          />
          {/* Lower elbow ball cap */}
          <circle cx={-3.8} cy={14.4} r={5.4} fill={fill} />
        </g>
      );

    case 'handx':
    case 'backhand':
      return (
        <g data-inclusive-joint={partName} pointerEvents="none">
          {/* Upper elbow socket cap */}
          <ellipse cx={4.0} cy={-15.4} rx={5.6} ry={4.8} fill={fill} />
          <path
            d="M -1.2 -16.8 Q 4.0 -20.8 9.2 -16.2"
            fill="none"
            stroke={stroke}
            strokeWidth={1.4}
            strokeLinecap="round"
          />
        </g>
      );

    case 'thigh':
    case 'backthigh':
      return (
        <g data-inclusive-joint={partName} pointerEvents="none">
          {/* Upper hip ball socket */}
          <ellipse cx={-0.6} cy={-21.0} rx={9.8} ry={7.4} fill={fill} />
          {/* Lower knee ball cap */}
          <ellipse cx={-0.6} cy={22.2} rx={8.6} ry={6.2} fill={fill} />
          <path
            d="M -8.6 24.4 Q -0.6 29.2 7.6 24.2"
            fill="none"
            stroke={stroke}
            strokeWidth={1.45}
            strokeLinecap="round"
          />
        </g>
      );

    case 'foot':
    case 'backfoot':
      return (
        <g data-inclusive-joint={partName} pointerEvents="none">
          {/* Knee joint dome cap eliminating bend gap */}
          <ellipse cx={0.4} cy={-22.2} rx={9.4} ry={6.4} fill={fill} />
          <path
            d="M -8.8 -22.6 Q 0.4 -29.2 9.6 -22.6"
            fill="none"
            stroke={stroke}
            strokeWidth={1.5}
            strokeLinecap="round"
          />
        </g>
      );

    case 'head':
      return (
        <g data-inclusive-joint="head" pointerEvents="none">
          {/* Smooth neck collar bridge below chin */}
          <ellipse cx={-3.0} cy={4.6} rx={7.4} ry={5.8} fill={skinColor} />
          <path
            d="M -9.8 2.8 Q -10.2 8.2 -6.5 10.2 M 3.8 2.8 Q 4.4 8.0 1.2 10.2"
            fill="none"
            stroke={skinOutline}
            strokeWidth={1.45}
            strokeLinecap="round"
          />
        </g>
      );

    default:
      return null;
  }
}

// ============================================================================
// 2. BODY DIVERSITY & DECOUPLED BUST CONTOUR OVERLAY
// ============================================================================

export interface BodyDiversityOverlayProps {
  bodyType: GachaBodyType;
  bustContour: GachaBustContour;
  skinColor: string;
  skinOutline: string;
  hasShirt: boolean;
  shirtColor?: string;
  shirtOutline?: string;
}

/**
 * Renders decoupled bust contours (`suave` | `medio` | `acentuado`) and subtle
 * anatomical shading/linework for body diversity profiles in `body` local Flash space.
 */
export function BodyDiversityOverlay({
  bodyType,
  bustContour,
  skinColor,
  skinOutline,
  hasShirt,
  shirtColor,
  shirtOutline,
}: BodyDiversityOverlayProps): ReactElement | null {
  if (bustContour === 'nenhum' && bodyType === 'medio') return null;

  const contourLine = hasShirt ? (shirtOutline ?? skinOutline) : skinOutline;
  const baseFill = hasShirt ? (shirtColor ?? skinColor) : skinColor;
  const softShade = deriveDarkOutline(baseFill, 0.78);
  const softLight = deriveLightTint(baseFill, 0.42);

  return (
    <g data-inclusive-body-overlay="true" pointerEvents="none">
      {/* Subtle anatomical body-type contours */}
      {bodyType === 'atletico' && (
        <g opacity={hasShirt ? 0.34 : 0.52}>
          {/* Clavicle & athletic chest line */}
          {!hasShirt && (
            <>
              <path
                d="M -11.5 -19.5 Q -5.8 -17.6 -2.2 -19.4 M 1.4 -19.4 Q 5.4 -17.6 9.8 -19.2"
                fill="none"
                stroke={skinOutline}
                strokeWidth={1.15}
                strokeLinecap="round"
              />
              {bustContour === 'nenhum' && (
                <path
                  d="M -11.2 -7.2 Q -5.8 -4.4 -1.4 -6.8 M 1.4 -6.8 Q 6.2 -4.2 10.6 -7.2"
                  fill="none"
                  stroke={skinOutline}
                  strokeWidth={1.15}
                  strokeLinecap="round"
                />
              )}
              {/* Core / abdominal subtle definition */}
              <path
                d="M -1.2 1.2 L -1.0 13.8 M -6.8 3.2 Q -7.2 9.5 -5.4 15.2 M 5.2 3.2 Q 5.6 9.5 3.8 15.2"
                fill="none"
                stroke={skinOutline}
                strokeWidth={1.0}
                strokeLinecap="round"
                opacity={0.72}
              />
            </>
          )}
          {hasShirt && (
            <path
              d="M -11.5 -14 Q -10.5 -3 -8.2 7.5 M 10.2 -13.5 Q 9.4 -2.5 7.2 7.5"
              fill="none"
              stroke={contourLine}
              strokeWidth={1.1}
              strokeLinecap="round"
            />
          )}
        </g>
      )}

      {bodyType === 'curvilineo' && (
        <g opacity={hasShirt ? 0.28 : 0.42}>
          <path
            d="M -14.2 4.5 Q -12.2 11.2 -15.4 19.5 M 13.4 4.8 Q 11.6 11.4 15.6 19.6"
            fill="none"
            stroke={contourLine}
            strokeWidth={1.2}
            strokeLinecap="round"
          />
          <ellipse cx={-12.5} cy={22.5} rx={3.6} ry={6.5} fill={softLight} opacity={0.28} />
        </g>
      )}

      {bodyType === 'plus_size' && (
        <g opacity={hasShirt ? 0.3 : 0.44}>
          <path
            d="M -12.6 14.5 Q 0 21.8 13.2 14.2"
            fill="none"
            stroke={contourLine}
            strokeWidth={1.2}
            strokeLinecap="round"
          />
          <path
            d="M -11.4 15.4 Q 0 22.8 12.0 15.2 Q 0 25.4 -11.4 15.4 Z"
            fill={softShade}
            opacity={0.35}
          />
          {!hasShirt && (
            <path
              d="M -10.2 -19.2 Q -5.5 -17.6 -2.2 -19.2 M 2.0 -19.2 Q 5.4 -17.6 9.2 -19.0"
              fill="none"
              stroke={skinOutline}
              strokeWidth={1.0}
              strokeLinecap="round"
              opacity={0.55}
            />
          )}
        </g>
      )}

      {bodyType === 'esguio' && !hasShirt && (
        <path
          d="M -10.5 -19.4 Q -5.6 -17.9 -2.2 -19.5 M 1.4 -19.5 Q 5.2 -17.9 9.0 -19.3"
          fill="none"
          stroke={skinOutline}
          strokeWidth={1.05}
          strokeLinecap="round"
          opacity={0.48}
        />
      )}

      {/* Decoupled bust contour (independent of shirt style) */}
      {bustContour === 'suave' && (
        <g>
          {/* Soft under-bust crescent shading */}
          <path
            d="M -13.0 -3.2 Q -7.2 1.8 -1.4 -1.6 Q -6.8 3.6 -13.0 -3.2 Z"
            fill={softShade}
            opacity={hasShirt ? 0.36 : 0.28}
          />
          <path
            d="M 1.8 -2.0 Q 7.4 1.6 12.8 -3.0 Q 7.6 3.2 1.8 -2.0 Z"
            fill={softShade}
            opacity={hasShirt ? 0.34 : 0.26}
          />
          <path
            d="M -12.8 -3.2 Q -7.2 1.4 -1.8 -1.8 M 2.0 -2.0 Q 7.4 1.4 12.5 -3.0"
            fill="none"
            stroke={contourLine}
            strokeWidth={1.25}
            strokeLinecap="round"
            opacity={hasShirt ? 0.72 : 0.6}
          />
        </g>
      )}

      {bustContour === 'medio' && (
        <g>
          {/* Upper soft volume sheen */}
          <ellipse
            cx={-6.4}
            cy={-6.8}
            rx={4.6}
            ry={2.2}
            fill={softLight}
            opacity={hasShirt ? 0.22 : 0.28}
          />
          <ellipse
            cx={7.4}
            cy={-6.8}
            rx={4.0}
            ry={2.0}
            fill={softLight}
            opacity={hasShirt ? 0.2 : 0.24}
          />
          {/* Balanced under-bust shadow & clean contour */}
          <path
            d="M -14.2 -2.6 Q -7.2 4.2 -0.6 -0.8 Q -6.8 6.4 -14.2 -2.6 Z"
            fill={softShade}
            opacity={hasShirt ? 0.44 : 0.34}
          />
          <path
            d="M 1.2 -1.2 Q 7.6 3.8 14.0 -2.6 Q 8.0 5.8 1.2 -1.2 Z"
            fill={softShade}
            opacity={hasShirt ? 0.42 : 0.32}
          />
          <path
            d="M -14.0 -3.4 Q -13.6 3.6 -5.8 3.2 Q -1.2 2.6 -0.2 -1.6 M 0.8 -1.8 Q 2.4 2.4 7.4 2.8 Q 13.8 3.0 13.8 -3.4"
            fill="none"
            stroke={contourLine}
            strokeWidth={1.45}
            strokeLinecap="round"
            opacity={hasShirt ? 0.82 : 0.72}
          />
        </g>
      )}

      {bustContour === 'acentuado' && (
        <g>
          {/* Full rounded bust volume with soft highlight */}
          <path
            d="M -15.6 -5.2 Q -16.8 5.2 -6.2 5.4 Q -0.6 5.2 0.2 -1.2 Q 1.8 5.0 7.8 5.0 Q 16.4 4.6 15.2 -5.0 Q 8.4 -11.6 0.2 -7.4 Q -8.4 -11.8 -15.6 -5.2 Z"
            fill={baseFill}
            opacity={hasShirt ? 0.92 : 0.88}
          />
          <ellipse
            cx={-6.8}
            cy={-6.6}
            rx={5.2}
            ry={2.5}
            fill={softLight}
            opacity={hasShirt ? 0.28 : 0.34}
          />
          <ellipse
            cx={7.8}
            cy={-6.6}
            rx={4.5}
            ry={2.3}
            fill={softLight}
            opacity={hasShirt ? 0.24 : 0.3}
          />
          {/* Deep under-bust shadow crescent */}
          <path
            d="M -15.4 -1.6 Q -7.2 7.2 0.0 0.6 Q 7.8 6.8 15.0 -1.6 Q 8.2 9.4 0.0 3.6 Q -7.8 9.8 -15.4 -1.6 Z"
            fill={softShade}
            opacity={hasShirt ? 0.46 : 0.36}
          />
          {/* Crisp anatomical contour + center sternum notch */}
          <path
            d="M -15.6 -5.0 Q -16.6 5.2 -6.2 5.4 Q -0.8 5.2 0.2 -1.4 M 0.4 -1.4 Q 1.6 4.8 7.8 5.0 Q 16.2 4.6 15.2 -4.8"
            fill="none"
            stroke={contourLine}
            strokeWidth={1.65}
            strokeLinecap="round"
          />
          <path
            d="M 0.2 -5.8 L 0.2 -0.6"
            fill="none"
            stroke={contourLine}
            strokeWidth={1.15}
            strokeLinecap="round"
            opacity={hasShirt ? 0.62 : 0.72}
          />
        </g>
      )}
    </g>
  );
}

// ============================================================================
// 3. CURLY, COILY & AFRO HAIR LIBRARY (7 STYLES, BACK + FRONT LAYERS)
// ============================================================================

export interface AfroHairLayerProps {
  style: GachaAfroHairId;
  colors: GachaSlotColors;
  fadeOpacity: number;
}

/**
 * Back hair layer rendered behind the head/torso in head-bone Flash coordinate space
 * (head center ≈ (-2, -48), crown ≈ y: -95, chin ≈ y: -11, shoulders ≈ y: +15..+55).
 */
export function AfroHairBackLayer({
  style,
  colors,
  fadeOpacity,
}: AfroHairLayerProps): ReactElement | null {
  if (style === 'nenhum') return null;

  const base = colors.c1;
  const outline = colors.c2;
  const highlight = colors.c3;
  const accent = colors.c4 ?? colors.c3;
  const fade = colors.c5 ?? colors.c3;
  const fadeOp = Math.max(0, Math.min(1, fadeOpacity));

  switch (style) {
    case 'cachos_3a':
      return (
        <g data-afro-hair-back="cachos_3a">
          {/* Cascading loose S-curl cloud framing neck and shoulders */}
          <path
            d="M -46 -68 C -64 -58 -68 -36 -58 -20 C -72 -8 -70 14 -56 26 C -64 38 -52 54 -34 48 C -22 56 -6 56 6 50 C 20 58 40 54 48 40 C 64 32 68 10 56 -6 C 68 -24 62 -52 44 -66 C 28 -94 -28 -94 -46 -68 Z"
            fill={base}
            stroke={outline}
            strokeWidth={2.6}
            strokeLinejoin="round"
          />
          {/* Fade tips along lower curls */}
          {fadeOp > 0.02 && (
            <path
              d="M -58 14 C -64 34 -50 52 -32 46 C -20 55 -4 55 8 48 C 22 56 42 52 49 38 C 58 28 60 12 52 2 C 36 20 14 26 -6 26 C -28 26 -46 22 -58 14 Z"
              fill={fade}
              opacity={fadeOp * 0.65}
            />
          )}
          {/* Inner S-curl rib lines */}
          <g fill="none" stroke={outline} strokeWidth={1.8} strokeLinecap="round" opacity={0.62}>
            <path d="M -54 -26 Q -44 -14 -52 2 Q -60 16 -46 30" />
            <path d="M -38 -10 Q -28 6 -36 24 Q -42 36 -28 44" />
            <path d="M 46 -22 Q 56 -6 46 10 Q 38 24 44 36" />
            <path d="M 30 -6 Q 38 10 28 26 Q 20 38 28 46" />
          </g>
          {/* Glossy curl highlights */}
          <g fill="none" stroke={highlight} strokeWidth={2.1} strokeLinecap="round" opacity={0.5}>
            <path d="M -58 -12 Q -52 -2 -56 8" />
            <path d="M 52 -10 Q 58 2 50 14" />
            <path d="M -42 28 Q -32 38 -20 38" />
          </g>
        </g>
      );

    case 'cachos_3c':
      return (
        <g data-afro-hair-back="cachos_3c">
          {/* Dense bouncy ringlet halo with tight scalloped corkscrew silhouette */}
          <path
            d="M -42 -84 C -54 -92 -68 -80 -64 -66 C -78 -60 -80 -40 -68 -30 C -80 -18 -78 2 -64 10 C -72 24 -58 38 -42 32 C -34 44 -14 44 -4 36 C 8 46 28 44 36 32 C 52 38 68 24 60 8 C 74 -2 76 -22 64 -32 C 74 -44 70 -64 56 -68 C 60 -82 44 -94 32 -84 C 20 -100 -24 -100 -42 -84 Z"
            fill={base}
            stroke={outline}
            strokeWidth={2.7}
            strokeLinejoin="round"
          />
          {fadeOp > 0.02 && (
            <path
              d="M -66 -4 C -72 16 -58 36 -42 30 C -32 42 -12 42 -2 34 C 10 44 28 42 36 30 C 52 36 66 20 58 4 C 40 16 14 20 -6 20 C -30 20 -52 12 -66 -4 Z"
              fill={fade}
              opacity={fadeOp * 0.6}
            />
          )}
          {/* Corkscrew ringlet spiral curls */}
          <g fill="none" stroke={outline} strokeWidth={1.7} strokeLinecap="round" opacity={0.55}>
            <path d="M -62 -46 C -52 -52 -46 -40 -54 -34 C -60 -30 -64 -38 -58 -42" />
            <path d="M -62 -10 C -50 -16 -46 -2 -56 4 C -62 8 -66 0 -58 -4" />
            <path d="M -48 16 C -38 10 -34 22 -42 28" />
            <path d="M 56 -44 C 46 -50 42 -38 50 -32 C 56 -28 60 -36 54 -40" />
            <path d="M 54 -6 C 44 -12 40 2 50 8 C 56 12 60 4 52 0" />
            <path d="M 42 18 C 32 12 28 24 38 30" />
          </g>
          {/* Ringlet sheen arcs */}
          <g fill="none" stroke={highlight} strokeWidth={1.9} strokeLinecap="round" opacity={0.48}>
            <path d="M -64 -54 Q -56 -64 -46 -58" />
            <path d="M 42 -60 Q 54 -64 60 -52" />
            <path d="M -64 6 Q -56 18 -44 16" />
            <path d="M 58 6 Q 52 18 40 16" />
          </g>
        </g>
      );

    case 'afro_4c_volumoso':
      return (
        <g data-afro-hair-back="afro_4c_volumoso">
          {/* Iconic voluminous cloud afro crown */}
          <path
            d="M -52 -106 C -68 -102 -80 -86 -76 -70 C -88 -58 -88 -36 -76 -22 C -84 -6 -74 14 -56 18 C -46 30 -24 32 -12 24 C 4 32 28 32 42 20 C 60 22 76 6 72 -12 C 84 -26 84 -50 72 -64 C 78 -82 66 -100 48 -104 C 36 -122 10 -126 -4 -118 C -20 -128 -44 -120 -52 -106 Z"
            fill={base}
            stroke={outline}
            strokeWidth={2.9}
            strokeLinejoin="round"
          />
          {/* Soft radiant outer halo fade */}
          {fadeOp > 0.02 && (
            <ellipse
              cx={-2}
              cy={-62}
              rx={66}
              ry={56}
              fill="none"
              stroke={fade}
              strokeWidth={11}
              opacity={fadeOp * 0.34}
            />
          )}
          {/* Coily cloud interior texture */}
          <g fill="none" stroke={outline} strokeWidth={1.55} strokeLinecap="round" opacity={0.42}>
            <path d="M -64 -76 Q -54 -84 -46 -74 Q -38 -84 -28 -76" />
            <path d="M -72 -44 Q -62 -52 -54 -42 Q -62 -32 -70 -36" />
            <path d="M 32 -98 Q 44 -106 54 -94 Q 64 -96 66 -84" />
            <path d="M 52 -54 Q 64 -60 70 -46 Q 62 -34 52 -40" />
            <path d="M -62 -8 Q -52 -14 -44 -4" />
            <path d="M 46 -12 Q 56 -18 62 -6" />
          </g>
          {/* Radiant crown coily highlights */}
          <g fill="none" stroke={highlight} strokeWidth={2.2} strokeLinecap="round" opacity={0.44}>
            <path d="M -42 -106 Q -22 -118 -4 -110 Q 16 -118 34 -104" />
            <path d="M -68 -68 Q -74 -52 -66 -38" />
            <path d="M 62 -72 Q 70 -56 64 -40" />
          </g>
        </g>
      );

    case 'afro_puffs':
      return (
        <g data-afro-hair-back="afro_puffs">
          {/* Sleek nape base behind head */}
          <ellipse cx={-2} cy={-48} rx={48} ry={44} fill={base} stroke={outline} strokeWidth={2.4} />
          {/* Left high sculpted afro puff */}
          <g transform="translate(-56 -96)">
            <path
              d="M -22 -22 C -34 -16 -38 0 -30 12 C -34 24 -20 34 -8 30 C 4 36 20 30 24 18 C 34 10 34 -8 24 -18 C 24 -30 8 -36 -4 -30 C -12 -36 -24 -30 -22 -22 Z"
              fill={base}
              stroke={outline}
              strokeWidth={2.6}
              strokeLinejoin="round"
            />
            {fadeOp > 0.02 && (
              <circle cx={-4} cy={-4} r={22} fill="none" stroke={fade} strokeWidth={6} opacity={fadeOp * 0.35} />
            )}
            <path
              d="M -18 -14 Q -8 -24 4 -18 Q 14 -22 18 -10"
              fill="none"
              stroke={highlight}
              strokeWidth={2}
              strokeLinecap="round"
              opacity={0.48}
            />
            <path
              d="M -22 4 Q -14 -4 -8 6 M 4 14 Q 14 8 18 16"
              fill="none"
              stroke={outline}
              strokeWidth={1.5}
              strokeLinecap="round"
              opacity={0.42}
            />
          </g>
          {/* Right high sculpted afro puff */}
          <g transform="translate(50 -94)">
            <path
              d="M -22 -22 C -34 -16 -38 0 -30 12 C -34 24 -20 34 -8 30 C 4 36 20 30 24 18 C 34 10 34 -8 24 -18 C 24 -30 8 -36 -4 -30 C -12 -36 -24 -30 -22 -22 Z"
              fill={base}
              stroke={outline}
              strokeWidth={2.6}
              strokeLinejoin="round"
            />
            {fadeOp > 0.02 && (
              <circle cx={4} cy={-4} r={22} fill="none" stroke={fade} strokeWidth={6} opacity={fadeOp * 0.35} />
            )}
            <path
              d="M -16 -14 Q -4 -24 8 -18 Q 18 -20 20 -8"
              fill="none"
              stroke={highlight}
              strokeWidth={2}
              strokeLinecap="round"
              opacity={0.48}
            />
            <path
              d="M -18 8 Q -10 2 -4 10 M 8 12 Q 16 6 20 14"
              fill="none"
              stroke={outline}
              strokeWidth={1.5}
              strokeLinecap="round"
              opacity={0.42}
            />
          </g>
        </g>
      );

    case 'locs_longos': {
      const strands = [
        { x: -50, sway: -10, len: 52, cuffY: 16 },
        { x: -40, sway: -7, len: 58, cuffY: -4 },
        { x: -30, sway: -4, len: 62, cuffY: null },
        { x: -19, sway: -2, len: 60, cuffY: 28 },
        { x: -8, sway: 0, len: 63, cuffY: null },
        { x: 3, sway: 1, len: 62, cuffY: 22 },
        { x: 14, sway: 3, len: 60, cuffY: null },
        { x: 25, sway: 5, len: 58, cuffY: 8 },
        { x: 36, sway: 7, len: 54, cuffY: null },
        { x: 46, sway: 9, len: 48, cuffY: 20 },
      ];
      return (
        <g data-afro-hair-back="locs_longos">
          {/* Upper crown volume */}
          <ellipse cx={-2} cy={-56} rx={52} ry={40} fill={base} stroke={outline} strokeWidth={2.4} />
          {strands.map((s, idx) => {
            const xEnd = s.x + s.sway;
            const d = `M ${s.x} -62 Q ${s.x + s.sway * 0.5} -4 ${xEnd} ${s.len}`;
            return (
              <g key={idx}>
                <path d={d} fill="none" stroke={outline} strokeWidth={12.4} strokeLinecap="round" />
                <path d={d} fill="none" stroke={base} strokeWidth={8.6} strokeLinecap="round" />
                {fadeOp > 0.02 && (
                  <path
                    d={`M ${s.x + s.sway * 0.72} ${s.len - 24} L ${xEnd} ${s.len}`}
                    fill="none"
                    stroke={fade}
                    strokeWidth={8.2}
                    strokeLinecap="round"
                    opacity={fadeOp * 0.78}
                  />
                )}
                {/* Subtle loc wrap texture */}
                <path
                  d={d}
                  fill="none"
                  stroke={outline}
                  strokeWidth={7.8}
                  strokeDasharray="1.8 6.8"
                  strokeLinecap="butt"
                  opacity={0.35}
                />
                {s.cuffY !== null && (
                  <rect
                    x={s.x + s.sway * 0.65 - 5.2}
                    y={s.cuffY}
                    width={10.4}
                    height={5.6}
                    rx={2.2}
                    fill={accent}
                    stroke={outline}
                    strokeWidth={1.3}
                  />
                )}
              </g>
            );
          })}
        </g>
      );
    }

    case 'box_braids': {
      const braids = [
        { x: -48, sway: -10, endY: 54 },
        { x: -37, sway: -7, endY: 60 },
        { x: -26, sway: -4, endY: 64 },
        { x: -15, sway: -2, endY: 62 },
        { x: -4, sway: 0, endY: 64 },
        { x: 7, sway: 2, endY: 62 },
        { x: 18, sway: 4, endY: 60 },
        { x: 29, sway: 6, endY: 56 },
        { x: 40, sway: 9, endY: 52 },
      ];
      return (
        <g data-afro-hair-back="box_braids">
          <ellipse cx={-2} cy={-58} rx={50} ry={38} fill={base} stroke={outline} strokeWidth={2.4} />
          {braids.map((b, idx) => {
            const xEnd = b.x + b.sway;
            const d = `M ${b.x} -62 Q ${b.x + b.sway * 0.45} 0 ${xEnd} ${b.endY}`;
            return (
              <g key={idx}>
                <path d={d} fill="none" stroke={outline} strokeWidth={9.8} strokeLinecap="round" />
                <path d={d} fill="none" stroke={base} strokeWidth={6.6} strokeLinecap="round" />
                {/* Geometric braid chevron pattern */}
                <path
                  d={d}
                  fill="none"
                  stroke={outline}
                  strokeWidth={5.8}
                  strokeDasharray="2 4.5"
                  opacity={0.48}
                />
                <path
                  d={d}
                  fill="none"
                  stroke={highlight}
                  strokeWidth={2.2}
                  strokeDasharray="1.8 6.5"
                  opacity={0.4}
                />
                {/* Colorful rounded bead at braid end */}
                <rect
                  x={xEnd - 4.2}
                  y={b.endY - 5}
                  width={8.4}
                  height={7.4}
                  rx={3.4}
                  fill={accent}
                  stroke={outline}
                  strokeWidth={1.35}
                />
                <circle cx={xEnd - 1.2} cy={b.endY - 2.4} r={1.2} fill="#FFFFFF" opacity={0.65} />
              </g>
            );
          })}
        </g>
      );
    }

    case 'twists_medios': {
      const twists = [
        { x: -50, sway: -10, endY: 22 },
        { x: -39, sway: -7, endY: 28 },
        { x: -28, sway: -4, endY: 31 },
        { x: -17, sway: -2, endY: 30 },
        { x: -6, sway: 0, endY: 32 },
        { x: 5, sway: 2, endY: 30 },
        { x: 16, sway: 4, endY: 29 },
        { x: 27, sway: 6, endY: 26 },
        { x: 38, sway: 8, endY: 22 },
        { x: 47, sway: 10, endY: 16 },
      ];
      return (
        <g data-afro-hair-back="twists_medios">
          <ellipse cx={-2} cy={-56} rx={52} ry={40} fill={base} stroke={outline} strokeWidth={2.4} />
          {twists.map((t, idx) => {
            const xEnd = t.x + t.sway;
            const d = `M ${t.x} -60 Q ${t.x + t.sway * 0.6} -16 ${xEnd} ${t.endY}`;
            return (
              <g key={idx}>
                <path d={d} fill="none" stroke={outline} strokeWidth={11.4} strokeLinecap="round" />
                <path d={d} fill="none" stroke={base} strokeWidth={7.8} strokeLinecap="round" />
                {fadeOp > 0.02 && (
                  <path
                    d={`M ${t.x + t.sway * 0.7} ${t.endY - 14} L ${xEnd} ${t.endY}`}
                    fill="none"
                    stroke={fade}
                    strokeWidth={7.2}
                    strokeLinecap="round"
                    opacity={fadeOp * 0.72}
                  />
                )}
                {/* Two-strand rope twist segment notches */}
                <path
                  d={d}
                  fill="none"
                  stroke={outline}
                  strokeWidth={6.8}
                  strokeDasharray="1.8 5.2"
                  opacity={0.44}
                />
                <path
                  d={d}
                  fill="none"
                  stroke={highlight}
                  strokeWidth={2.3}
                  strokeDasharray="2.2 5.8"
                  opacity={0.42}
                />
              </g>
            );
          })}
        </g>
      );
    }

    default:
      return null;
  }
}

/**
 * Front hair layer rendered over the forehead/crown inside `renderHead()` in head-bone
 * Flash coordinate space.
 */
export function AfroHairFrontLayer({
  style,
  colors,
  fadeOpacity,
}: AfroHairLayerProps): ReactElement | null {
  if (style === 'nenhum') return null;

  const base = colors.c1;
  const outline = colors.c2;
  const highlight = colors.c3;
  const accent = colors.c4 ?? colors.c3;
  const fade = colors.c5 ?? colors.c3;
  const fadeOp = Math.max(0, Math.min(1, fadeOpacity));

  switch (style) {
    case 'cachos_3a':
      return (
        <g data-afro-hair-front="cachos_3a">
          {/* Side-parted voluminous loose curly bangs */}
          <path
            d="M -49 -52 C -54 -76 -34 -96 -6 -96 C 24 -96 46 -78 46 -52 C 38 -62 28 -64 20 -52 C 14 -66 2 -68 -6 -52 C -14 -68 -28 -66 -34 -50 C -40 -58 -45 -56 -49 -52 Z"
            fill={base}
            stroke={outline}
            strokeWidth={2.4}
            strokeLinejoin="round"
          />
          {/* Face-framing front S-curl locks */}
          <path
            d="M -48 -56 C -58 -38 -56 -16 -46 -4 C -54 8 -46 22 -36 16 C -42 4 -40 -14 -42 -36 Z"
            fill={base}
            stroke={outline}
            strokeWidth={2.2}
            strokeLinejoin="round"
          />
          <path
            d="M 44 -54 C 54 -38 52 -16 42 -6 C 48 6 42 18 34 14 C 38 2 38 -14 38 -36 Z"
            fill={base}
            stroke={outline}
            strokeWidth={2.2}
            strokeLinejoin="round"
          />
          {/* Loose glossy curl highlights */}
          <path
            d="M -32 -80 Q -14 -88 2 -80 M 10 -82 Q 24 -86 34 -74"
            fill="none"
            stroke={highlight}
            strokeWidth={2.4}
            strokeLinecap="round"
            opacity={0.62}
          />
          {fadeOp > 0.02 && (
            <path
              d="M -46 -4 C -52 6 -45 18 -37 14 M 42 -6 C 46 4 41 16 35 12"
              fill="none"
              stroke={fade}
              strokeWidth={3.4}
              strokeLinecap="round"
              opacity={fadeOp * 0.65}
            />
          )}
        </g>
      );

    case 'cachos_3c':
      return (
        <g data-afro-hair-front="cachos_3c">
          {/* Bouncy tight curly fringe */}
          <path
            d="M -52 -46 C -58 -72 -42 -96 -14 -98 C 12 -102 44 -88 48 -56 C 52 -46 42 -38 36 -46 C 30 -36 18 -38 14 -48 C 6 -36 -8 -36 -14 -48 C -22 -36 -36 -38 -40 -48 C -46 -38 -54 -40 -52 -46 Z"
            fill={base}
            stroke={outline}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
          {/* Spiral forehead curls & sheen */}
          <g fill="none" stroke={outline} strokeWidth={1.6} strokeLinecap="round" opacity={0.52}>
            <path d="M -30 -72 C -22 -78 -16 -68 -24 -62" />
            <path d="M -4 -76 C 6 -82 10 -70 2 -64" />
            <path d="M 22 -72 C 30 -76 34 -64 26 -60" />
          </g>
          <path
            d="M -36 -84 Q -18 -94 0 -86 Q 18 -92 34 -80"
            fill="none"
            stroke={highlight}
            strokeWidth={2.3}
            strokeLinecap="round"
            opacity={0.55}
          />
        </g>
      );

    case 'afro_4c_volumoso':
      return (
        <g data-afro-hair-front="afro_4c_volumoso">
          {/* Soft coily forehead hairline crown */}
          <path
            d="M -49 -44 C -54 -72 -36 -98 -2 -98 C 32 -98 50 -74 46 -46 C 40 -58 32 -66 20 -68 C 8 -72 -8 -72 -22 -68 C -34 -64 -42 -56 -49 -44 Z"
            fill={base}
            stroke={outline}
            strokeWidth={2.4}
            strokeLinejoin="round"
          />
          {/* Subtle laid baby-hair swirls along hairline */}
          <g fill="none" stroke={outline} strokeWidth={1.4} strokeLinecap="round" opacity={0.62}>
            <path d="M -36 -56 Q -30 -50 -24 -54" />
            <path d="M -14 -64 Q -6 -58 2 -62" />
            <path d="M 18 -64 Q 26 -58 32 -60" />
          </g>
          {/* Upper coily sheen */}
          <path
            d="M -28 -86 Q -2 -94 24 -84"
            fill="none"
            stroke={highlight}
            strokeWidth={2.4}
            strokeLinecap="round"
            opacity={0.48}
          />
        </g>
      );

    case 'afro_puffs':
      return (
        <g data-afro-hair-front="afro_puffs">
          {/* Sleek brushed-up hairline base */}
          <path
            d="M -48 -46 C -52 -74 -32 -96 -2 -96 C 28 -96 48 -76 45 -48 C 38 -62 24 -70 0 -70 C -26 -70 -40 -60 -48 -46 Z"
            fill={base}
            stroke={outline}
            strokeWidth={2.4}
            strokeLinejoin="round"
          />
          {/* Center part line & sleek brushed sheen */}
          <path
            d="M -2 -94 L -2 -70"
            fill="none"
            stroke={outline}
            strokeWidth={1.6}
            strokeLinecap="round"
            opacity={0.7}
          />
          <path
            d="M -34 -78 Q -18 -88 -6 -82 M 4 -82 Q 16 -88 32 -78"
            fill="none"
            stroke={highlight}
            strokeWidth={2.4}
            strokeLinecap="round"
            opacity={0.58}
          />
          {/* Cute swirling laid edges */}
          <g fill="none" stroke={outline} strokeWidth={1.5} strokeLinecap="round" opacity={0.7}>
            <path d="M -42 -54 Q -36 -46 -30 -52" />
            <path d="M -20 -66 Q -12 -60 -6 -66" />
            <path d="M 10 -66 Q 18 -60 24 -64" />
            <path d="M 32 -58 Q 38 -50 42 -54" />
          </g>
          {/* Twin colorful scrunchies / hair ties using c4 */}
          <g transform="translate(-38 -80) rotate(-38)">
            <rect
              x={-11}
              y={-5.2}
              width={22}
              height={10.4}
              rx={5}
              fill={accent}
              stroke={outline}
              strokeWidth={1.8}
            />
            <path d="M -6 -2 Q 0 -3.5 6 -2" fill="none" stroke="#FFFFFF" strokeWidth={1.4} opacity={0.55} />
          </g>
          <g transform="translate(34 -79) rotate(36)">
            <rect
              x={-11}
              y={-5.2}
              width={22}
              height={10.4}
              rx={5}
              fill={accent}
              stroke={outline}
              strokeWidth={1.8}
            />
            <path d="M -6 -2 Q 0 -3.5 6 -2" fill="none" stroke="#FFFFFF" strokeWidth={1.4} opacity={0.55} />
          </g>
        </g>
      );

    case 'locs_longos':
      return (
        <g data-afro-hair-front="locs_longos">
          {/* Parted root crown */}
          <path
            d="M -50 -48 C -52 -78 -32 -98 -2 -98 C 28 -98 48 -78 46 -48 C 36 -66 20 -72 -2 -72 C -24 -72 -40 -64 -50 -48 Z"
            fill={base}
            stroke={outline}
            strokeWidth={2.4}
          />
          <path
            d="M -8 -96 L -6 -72 M -26 -90 L -22 -68 M 14 -92 L 12 -70"
            fill="none"
            stroke={outline}
            strokeWidth={1.5}
            opacity={0.6}
          />
          {/* Front face-framing locs with metallic cuffs */}
          {[
            { d: 'M -42 -78 Q -58 -24 -50 32', cuff: { x: -53.5, y: 2 } },
            { d: 'M -30 -82 Q -46 -32 -40 16', cuff: null },
            { d: 'M 32 -80 Q 48 -30 42 22', cuff: { x: 43, y: -6 } },
          ].map((loc, idx) => (
            <g key={idx}>
              <path d={loc.d} fill="none" stroke={outline} strokeWidth={11.2} strokeLinecap="round" />
              <path d={loc.d} fill="none" stroke={base} strokeWidth={7.6} strokeLinecap="round" />
              <path
                d={loc.d}
                fill="none"
                stroke={outline}
                strokeWidth={6.8}
                strokeDasharray="1.8 6.4"
                opacity={0.38}
              />
              {loc.cuff && (
                <rect
                  x={loc.cuff.x - 4.8}
                  y={loc.cuff.y}
                  width={9.6}
                  height={5.4}
                  rx={2}
                  fill={accent}
                  stroke={outline}
                  strokeWidth={1.3}
                />
              )}
            </g>
          ))}
          <path
            d="M -30 -84 Q -6 -92 22 -82"
            fill="none"
            stroke={highlight}
            strokeWidth={2.2}
            strokeLinecap="round"
            opacity={0.5}
          />
        </g>
      );

    case 'box_braids':
      return (
        <g data-afro-hair-front="box_braids">
          {/* Box-parted crown */}
          <path
            d="M -49 -48 C -52 -78 -32 -98 -2 -98 C 28 -98 48 -78 45 -48 C 34 -68 18 -72 -2 -72 C -24 -72 -40 -66 -49 -48 Z"
            fill={base}
            stroke={outline}
            strokeWidth={2.4}
          />
          {/* Box part grid lines */}
          <g fill="none" stroke={outline} strokeWidth={1.5} opacity={0.62}>
            <path d="M -2 -96 L -2 -72" />
            <path d="M -22 -92 L -18 -70" />
            <path d="M 18 -92 L 16 -70" />
            <path d="M -34 -80 Q -2 -86 30 -80" />
          </g>
          {/* Face-framing front braids with beads */}
          {[
            { d: 'M -40 -76 Q -56 -24 -48 34', bx: -48, by: 31 },
            { d: 'M -28 -80 Q -44 -34 -38 14', bx: -38, by: 11 },
            { d: 'M 34 -78 Q 50 -28 43 26', bx: 43, by: 23 },
          ].map((br, idx) => (
            <g key={idx}>
              <path d={br.d} fill="none" stroke={outline} strokeWidth={9.2} strokeLinecap="round" />
              <path d={br.d} fill="none" stroke={base} strokeWidth={6.0} strokeLinecap="round" />
              <path
                d={br.d}
                fill="none"
                stroke={outline}
                strokeWidth={5.2}
                strokeDasharray="1.8 4.4"
                opacity={0.5}
              />
              <rect
                x={br.bx - 4}
                y={br.by - 4}
                width={8}
                height={7}
                rx={3.2}
                fill={accent}
                stroke={outline}
                strokeWidth={1.3}
              />
            </g>
          ))}
        </g>
      );

    case 'twists_medios':
      return (
        <g data-afro-hair-front="twists_medios">
          {/* Side-swept crown */}
          <path
            d="M -50 -48 C -54 -76 -34 -96 -4 -96 C 26 -96 48 -78 46 -50 C 36 -66 18 -72 -4 -70 C -26 -68 -40 -62 -50 -48 Z"
            fill={base}
            stroke={outline}
            strokeWidth={2.4}
          />
          {/* Face-framing shoulder-length two-strand twists */}
          {[
            'M -42 -76 Q -56 -32 -48 16',
            'M -28 -80 Q -44 -38 -36 4',
            'M 34 -76 Q 48 -32 41 12',
          ].map((d, idx) => (
            <g key={idx}>
              <path d={d} fill="none" stroke={outline} strokeWidth={10.4} strokeLinecap="round" />
              <path d={d} fill="none" stroke={base} strokeWidth={7.0} strokeLinecap="round" />
              <path
                d={d}
                fill="none"
                stroke={outline}
                strokeWidth={6.2}
                strokeDasharray="1.8 5"
                opacity={0.45}
              />
              <path
                d={d}
                fill="none"
                stroke={highlight}
                strokeWidth={2.1}
                strokeDasharray="2 5.6"
                opacity={0.45}
              />
            </g>
          ))}
        </g>
      );

    default:
      return null;
  }
}

// ============================================================================
// 4. WHEELCHAIR (BACK + FRONT LAYERS IN CHARACTER ROOT FLASH SPACE)
// ============================================================================

export interface WheelchairLayerProps {
  style: GachaWheelchairStyle;
  color: string;
}

const SPOKE_ANGLES_CLASSIC = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
const SPOKE_ANGLES_SPORT = [0, 60, 120, 180, 240, 300];

function renderSpokedWheel(
  cx: number,
  cy: number,
  r: number,
  rimColor: string,
  outline: string,
  isSport: boolean,
  isFar: boolean
): ReactElement {
  const angles = isSport ? SPOKE_ANGLES_SPORT : SPOKE_ANGLES_CLASSIC;
  const pushRimR = r - 5.2;
  const innerRimR = r - 2.6;

  return (
    <g opacity={isFar ? 0.78 : 1}>
      {/* Spokes */}
      <g stroke={isFar ? '#64748B' : '#CBD5E1'} strokeWidth={isSport ? 1.8 : 1.05}>
        {angles.map((deg) => {
          const rad = (deg * Math.PI) / 180;
          const x2 = cx + Math.cos(rad) * innerRimR;
          const y2 = cy + Math.sin(rad) * innerRimR;
          return <line key={deg} x1={cx} y1={cy} x2={x2} y2={y2} />;
        })}
      </g>
      {/* Rubber tire */}
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#1E293B" strokeWidth={4.2} />
      {/* Colored wheel rim */}
      <circle cx={cx} cy={cy} r={innerRimR} fill="none" stroke={rimColor} strokeWidth={2.4} />
      {/* Metallic ergonomic push-rim */}
      {!isFar && (
        <circle
          cx={cx}
          cy={cy}
          r={pushRimR}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth={1.65}
          opacity={0.92}
        />
      )}
      {/* Center axle hub */}
      <circle cx={cx} cy={cy} r={4.2} fill={rimColor} stroke={outline} strokeWidth={1.5} />
      <circle cx={cx} cy={cy} r={1.8} fill="#E2E8F0" />
    </g>
  );
}

/**
 * Wheelchair back layer rendered BEHIND the seated character in root Flash space
 * (ground y = 0, seated hips ≈ y = -44, backrest x ≈ -26).
 */
export function WheelchairBackLayer({
  style,
  color,
}: WheelchairLayerProps): ReactElement | null {
  if (style === 'nenhum') return null;

  const isSport = style === 'esportiva';
  const outline = deriveDarkOutline(color, 0.35);
  const darkFrame = deriveDarkOutline(color, 0.65);
  const cushion = '#1E293B';
  const backTopY = isSport ? -86 : -104;

  return (
    <g data-inclusive-wheelchair="back" pointerEvents="none">
      {/* Far wheel in 3/4 depth */}
      {renderSpokedWheel(8, -31, 29.5, darkFrame, outline, isSport, true)}

      {/* Far front caster */}
      <g>
        <path
          d="M 38 -36 L 43 -9"
          fill="none"
          stroke={darkFrame}
          strokeWidth={3}
          strokeLinecap="round"
        />
        <circle cx={43} cy={-8.5} r={7.5} fill="#334155" stroke="#0F172A" strokeWidth={2.2} />
        <circle cx={43} cy={-8.5} r={2.6} fill="#94A3B8" />
      </g>

      {/* Backrest post & ergonomic push handle */}
      <path
        d={
          isSport
            ? `M -24 -42 L -28 ${backTopY} L -35 ${backTopY - 3}`
            : `M -25 -42 L -29 ${backTopY} Q -31 ${backTopY - 6} -39 ${backTopY - 5}`
        }
        fill="none"
        stroke={outline}
        strokeWidth={5.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={
          isSport
            ? `M -24 -42 L -28 ${backTopY} L -35 ${backTopY - 3}`
            : `M -25 -42 L -29 ${backTopY} Q -31 ${backTopY - 6} -39 ${backTopY - 5}`
        }
        fill="none"
        stroke={color}
        strokeWidth={3.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Rubber handle grip */}
      <path
        d={
          isSport
            ? `M -31 ${backTopY - 1} L -37 ${backTopY - 4}`
            : `M -33 ${backTopY - 5} L -42 ${backTopY - 5}`
        }
        fill="none"
        stroke="#0F172A"
        strokeWidth={4.8}
        strokeLinecap="round"
      />

      {/* Padded backrest sling */}
      <path
        d={`M -28 ${backTopY + 5} L -19 ${backTopY + 5} L -16 -42 L -25 -42 Z`}
        fill={cushion}
        stroke="#0F172A"
        strokeWidth={1.8}
        strokeLinejoin="round"
      />

      {/* Seat frame rail & padded seat cushion */}
      <rect
        x={-25}
        y={-43}
        width={51}
        height={8.5}
        rx={3.5}
        fill={cushion}
        stroke="#0F172A"
        strokeWidth={1.8}
      />
      <line
        x1={-24}
        y1={-34}
        x2={27}
        y2={-34}
        stroke={darkFrame}
        strokeWidth={3.4}
        strokeLinecap="round"
      />

      {/* Under-seat cross-brace (classic) or streamlined diagonal strut (sport) */}
      {isSport ? (
        <path
          d="M -20 -34 L 22 -34 L 35 -10"
          fill="none"
          stroke={darkFrame}
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M -18 -34 L 18 -14 M -18 -14 L 18 -34"
          fill="none"
          stroke={darkFrame}
          strokeWidth={2.6}
          strokeLinecap="round"
        />
      )}
    </g>
  );
}

/**
 * Wheelchair front layer rendered IN FRONT of the seated character's hips/legs
 * in root Flash space (near wheel, side guard/armrest, front caster & footplate).
 */
export function WheelchairFrontLayer({
  style,
  color,
}: WheelchairLayerProps): ReactElement | null {
  if (style === 'nenhum') return null;

  const isSport = style === 'esportiva';
  const outline = deriveDarkOutline(color, 0.35);
  const highlight = deriveLightTint(color, 0.35);

  return (
    <g data-inclusive-wheelchair="front" pointerEvents="none">
      {/* Near side frame tube down to front caster & footrest */}
      <path
        d="M -24 -36 L 23 -36 Q 31 -36 33 -27 L 36 -9"
        fill="none"
        stroke={outline}
        strokeWidth={5.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M -24 -36 L 23 -36 Q 31 -36 33 -27 L 36 -9"
        fill="none"
        stroke={color}
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Footrest hanger & flip-up footplate */}
      <path
        d="M 27 -33 L 34 -8 L 46 -6"
        fill="none"
        stroke="#0F172A"
        strokeWidth={4.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 27 -33 L 34 -8"
        fill="none"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      <rect
        x={29}
        y={-8.5}
        width={19}
        height={4.2}
        rx={1.8}
        fill="#334155"
        stroke="#0F172A"
        strokeWidth={1.4}
      />

      {/* Near front caster wheel resting on y = 0 */}
      <circle cx={36} cy={-8.5} r={8.5} fill="#1E293B" stroke="#0F172A" strokeWidth={2.2} />
      <circle cx={36} cy={-8.5} r={4.6} fill={color} />
      <circle cx={36} cy={-8.5} r={1.9} fill="#E2E8F0" />

      {/* Side clothing guard (sport) or padded armrest (classic) */}
      {isSport ? (
        <path
          d="M -25 -62 Q -4 -66 13 -50 L 14 -36 L -25 -36 Z"
          fill="#1E293B"
          stroke={outline}
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
      ) : (
        <g>
          <path
            d="M -24 -36 L -24 -61 L 12 -61 L 16 -36"
            fill="none"
            stroke={outline}
            strokeWidth={4.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M -24 -36 L -24 -61 L 12 -61 L 16 -36"
            fill="none"
            stroke={color}
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Padded top armrest bar */}
          <rect
            x={-26}
            y={-64.5}
            width={40}
            height={5.6}
            rx={2.8}
            fill="#1E293B"
            stroke="#0F172A"
            strokeWidth={1.5}
          />
        </g>
      )}

      {/* Near large spoked wheel resting cleanly on y = 0 */}
      {renderSpokedWheel(-10, -31, 31, color, outline, isSport, false)}

      {/* Subtle frame specular shine */}
      <line
        x1={-16}
        y1={-36.8}
        x2={18}
        y2={-36.8}
        stroke={highlight}
        strokeWidth={1.1}
        strokeLinecap="round"
        opacity={0.6}
      />
    </g>
  );
}

// ============================================================================
// 5. PROSTHESIS LIMB VECTORS (BIONIC / RUNNING BLADE / CLASSIC)
// ============================================================================

export interface ProsthesisLimbVectorProps {
  limb: 'arm' | 'leg' | 'foot';
  style: GachaProsthesisStyle;
  color: string;
  accent: string;
}

/**
 * Renders stylized prosthetic limbs aligned to Gacha Nebula's `shoulder`/`handx` ('arm'),
 * `thigh` ('leg'), and `foot` ('foot') Flash local coordinates.
 */
export function ProsthesisLimbVector({
  limb,
  style,
  color,
  accent,
}: ProsthesisLimbVectorProps): ReactElement | null {
  if (style === 'nenhum') return null;

  const outline = deriveDarkOutline(color, 0.34);
  const darkMetal = deriveDarkOutline(color, 0.62);
  const lightMetal = deriveLightTint(color, 0.38);

  if (limb === 'arm') {
    if (style === 'bionica') {
      return (
        <g data-inclusive-prosthesis="arm-bionica">
          {/* Mechanical dark under-frame */}
          <path
            d="M 7.8 -16.5 L 1.2 13.4 Q -1.8 18.6 -6.4 16.5 Q -10.8 14.2 -8.2 6.0 L -1.2 -11.4 Q 1.6 -16.4 7.8 -16.5 Z"
            fill={darkMetal}
            stroke={outline}
            strokeWidth={2}
          />
          {/* Segmented armor plates */}
          <path
            d="M 7.4 -14.8 L 3.8 -1.2 L -5.2 -2.2 L -0.8 -11.2 Q 1.8 -15.4 7.4 -14.8 Z"
            fill={color}
            stroke={outline}
            strokeWidth={1.5}
          />
          <path
            d="M 2.8 2.4 L 0.2 12.6 Q -2.2 16.8 -5.8 15.2 Q -9.2 13.4 -7.0 6.8 L -5.2 1.8 Z"
            fill={color}
            stroke={outline}
            strokeWidth={1.5}
          />
          {/* Glowing cybernetic energy strips & joint nodes */}
          <line x1={-4.6} y1={0.2} x2={3.2} y2={0.8} stroke={accent} strokeWidth={2.1} strokeLinecap="round" />
          <circle cx={4.0} cy={-12.6} r={2.4} fill={accent} stroke={outline} strokeWidth={1} />
          <circle cx={-3.6} cy={13.2} r={2.2} fill={accent} stroke={outline} strokeWidth={1} />
          <line x1={1.8} y1={-10.2} x2={-1.8} y2={-3.4} stroke={lightMetal} strokeWidth={1.1} opacity={0.65} />
        </g>
      );
    }

    if (style === 'esportiva_lamina') {
      return (
        <g data-inclusive-prosthesis="arm-esportiva">
          {/* Upper carbon socket */}
          <path
            d="M 7.6 -16.5 Q 9.8 -14.2 7.6 -7.2 L 4.4 -1.4 L -5.0 -3.2 L -1.2 -11.6 Q 1.4 -16.4 7.6 -16.5 Z"
            fill={color}
            stroke={outline}
            strokeWidth={1.9}
          />
          {/* Sleek curved athletic carbon forearm strut */}
          <path
            d="M 2.4 -1.6 Q -1.2 8.2 -4.8 16.4"
            fill="none"
            stroke="#1E293B"
            strokeWidth={6.4}
            strokeLinecap="round"
          />
          <path
            d="M 2.4 -1.6 Q -1.2 8.2 -4.8 16.4"
            fill="none"
            stroke={accent}
            strokeWidth={1.8}
            strokeLinecap="round"
          />
        </g>
      );
    }

    // Classica arm
    return (
      <g data-inclusive-prosthesis="arm-classica">
        <path
          d="M 7.8 -16.6 Q 9.8 -14.5 7.8 -8.2 L 4.8 -1.2 L -4.8 -2.8 L -1.2 -11.4 Q 1.4 -16.2 7.8 -16.6 Z"
          fill={color}
          stroke={outline}
          strokeWidth={1.9}
        />
        <line x1={0.2} y1={-1.8} x2={-4.0} y2={14.5} stroke={outline} strokeWidth={6.8} strokeLinecap="round" />
        <line x1={0.2} y1={-1.8} x2={-4.0} y2={14.5} stroke={lightMetal} strokeWidth={4.2} strokeLinecap="round" />
        <circle cx={-4.0} cy={14.5} r={3.8} fill={color} stroke={outline} strokeWidth={1.5} />
      </g>
    );
  }

  if (limb === 'leg') {
    if (style === 'bionica') {
      return (
        <g data-inclusive-prosthesis="leg-bionica">
          <path
            d="M -7.5 -24 Q 1 -26.5 8.5 -20 Q 11.4 -15 11.0 -4 L 9.2 18.2 Q 7.8 25.2 -0.4 25.2 Q -9.0 24.4 -10.4 18.8 L -11.0 0 Q -10.2 -16 -7.5 -24 Z"
            fill={darkMetal}
            stroke={outline}
            strokeWidth={2}
          />
          {/* Thigh armor plates */}
          <path
            d="M -7.8 -21 Q 1 -23.5 8.8 -17.5 L 10.2 -2 L -10.2 -2 L -9.4 -15 Z"
            fill={color}
            stroke={outline}
            strokeWidth={1.5}
          />
          <path
            d="M -10.0 2.5 L 9.6 2.5 L 8.4 18 Q 6.4 23.2 -0.4 23.2 Q -7.6 22.8 -9.4 17.6 Z"
            fill={color}
            stroke={outline}
            strokeWidth={1.5}
          />
          {/* Glowing knee & thigh strip */}
          <line x1={-8.8} y1={0.2} x2={8.8} y2={0.2} stroke={accent} strokeWidth={2.4} strokeLinecap="round" />
          <circle cx={0} cy={20.2} r={3.4} fill={accent} stroke={outline} strokeWidth={1.2} />
          <line x1={-4.2} y1={-15} x2={-4.5} y2={-5} stroke={lightMetal} strokeWidth={1.4} opacity={0.65} />
        </g>
      );
    }

    if (style === 'esportiva_lamina') {
      return (
        <g data-inclusive-prosthesis="leg-esportiva">
          {/* Fitted carbon thigh socket */}
          <path
            d="M -7.5 -24 Q 1 -26.5 9.0 -19.5 Q 11.2 -13 10.2 2 L -10.4 2 Q -10.4 -15 -7.5 -24 Z"
            fill={color}
            stroke={outline}
            strokeWidth={2}
          />
          <line x1={-9.5} y1={-2} x2={9.4} y2={-2} stroke={accent} strokeWidth={2.2} strokeLinecap="round" />
          {/* Tapered carbon pylon */}
          <path
            d="M -4.2 2 L 4.2 2 L 2.8 23.5 L -2.8 23.5 Z"
            fill="#1E293B"
            stroke="#0F172A"
            strokeWidth={1.6}
          />
          <circle cx={0} cy={21.5} r={3.6} fill={accent} stroke="#0F172A" strokeWidth={1.3} />
        </g>
      );
    }

    // Classica thigh
    return (
      <g data-inclusive-prosthesis="leg-classica">
        <path
          d="M -7.6 -24 Q 1 -26.5 9.0 -19.5 Q 11.0 -12 10.2 1 L -10.4 1 Q -10.4 -15 -7.6 -24 Z"
          fill={color}
          stroke={outline}
          strokeWidth={2}
        />
        <rect x={-3.6} y={1} width={7.2} height={22} rx={2.5} fill={lightMetal} stroke={outline} strokeWidth={1.6} />
        <circle cx={0} cy={21.5} r={4.4} fill={color} stroke={outline} strokeWidth={1.6} />
      </g>
    );
  }

  // limb === 'foot' (lower leg + foot: x ≈ -11..+11, y ≈ -24..+24.8)
  if (style === 'esportiva_lamina') {
    return (
      <g data-inclusive-prosthesis="foot-esportiva-lamina">
        {/* Knee socket adapter */}
        <path
          d="M -9.2 -23.5 Q 0.8 -25.2 10.6 -22.5 L 8.2 -11.2 Q 0.5 -9.5 -7.8 -11.4 Z"
          fill={color}
          stroke={outline}
          strokeWidth={1.9}
        />
        <circle cx={0.4} cy={-16.8} r={2.8} fill={accent} stroke={outline} strokeWidth={1.1} />
        {/* Iconic J-curve carbon-fiber running blade */}
        <path
          d="M 0.5 -10.8 C -0.8 -1.5 -10.6 2.5 -10.4 13.8 C -10.2 22.8 -1.4 25.4 11.4 22.6"
          fill="none"
          stroke="#0F172A"
          strokeWidth={7.4}
          strokeLinecap="round"
        />
        <path
          d="M 0.5 -10.8 C -0.8 -1.5 -10.6 2.5 -10.4 13.8 C -10.2 22.8 -1.4 25.4 11.4 22.6"
          fill="none"
          stroke="#334155"
          strokeWidth={4.2}
          strokeLinecap="round"
        />
        {/* Accent racing trim on blade spine */}
        <path
          d="M -2.2 -5.5 C -6.8 0.5 -10.4 6.0 -9.8 14.2 C -9.2 20.6 -2.6 23.6 7.8 22.8"
          fill="none"
          stroke={accent}
          strokeWidth={1.65}
          strokeLinecap="round"
        />
        {/* Grippy rubber sole tread */}
        <path
          d="M -5.8 23.2 Q 2.8 25.6 11.6 23.0"
          fill="none"
          stroke="#090D16"
          strokeWidth={2.8}
          strokeLinecap="round"
        />
      </g>
    );
  }

  if (style === 'bionica') {
    return (
      <g data-inclusive-prosthesis="foot-bionica">
        {/* Cybernetic shin frame */}
        <path
          d="M -9.2 -23.5 Q 1.2 -25.2 10.8 -22.5 L 7.4 14.5 Q 8.6 22.8 1.4 24.4 Q -6.8 24.4 -9.4 19.6 L -10.8 1.5 Z"
          fill={darkMetal}
          stroke={outline}
          strokeWidth={2}
        />
        {/* Sculpted shin armor */}
        <path
          d="M -8.6 -21.2 Q 1.2 -23.2 9.8 -20.6 L 7.4 -1.5 L -10.0 -1.5 Z"
          fill={color}
          stroke={outline}
          strokeWidth={1.5}
        />
        <path
          d="M -9.8 2.8 L 7.2 2.8 L 6.6 15.6 L -9.2 15.6 Z"
          fill={color}
          stroke={outline}
          strokeWidth={1.5}
        />
        {/* Armored foot shell */}
        <path
          d="M -9.2 16.5 L 7.4 16.5 Q 10.4 24.2 1.8 24.5 Q -7.2 24.6 -9.8 20.2 Z"
          fill={lightMetal}
          stroke={outline}
          strokeWidth={1.6}
        />
        {/* Glowing cybernetic energy nodes */}
        <line x1={-8.8} y1={0.6} x2={6.8} y2={0.6} stroke={accent} strokeWidth={2.2} strokeLinecap="round" />
        <circle cx={0.4} cy={-16.5} r={3.0} fill={accent} stroke={outline} strokeWidth={1.1} />
        <circle cx={-1.2} cy={17.0} r={2.3} fill={accent} stroke={outline} strokeWidth={1.0} />
      </g>
    );
  }

  // Classica lower leg + foot
  return (
    <g data-inclusive-prosthesis="foot-classica">
      {/* Knee socket cuff */}
      <path
        d="M -9.4 -23.5 Q 1.0 -25.2 10.8 -22.5 L 8.2 -11.5 Q 0.4 -9.8 -8.2 -11.5 Z"
        fill={color}
        stroke={outline}
        strokeWidth={1.9}
      />
      {/* Satin metallic pylon tube */}
      <rect x={-3.4} y={-11.5} width={6.8} height={27.5} rx={2.2} fill={lightMetal} stroke={outline} strokeWidth={1.6} />
      {/* Ankle connector & clean contoured prosthetic foot */}
      <circle cx={0} cy={15.6} r={3.4} fill={color} stroke={outline} strokeWidth={1.4} />
      <path
        d="M -7.6 17.8 Q 0 16.0 7.6 17.6 Q 10.4 24.2 1.8 24.6 Q -6.8 24.5 -8.8 20.8 Z"
        fill={color}
        stroke={outline}
        strokeWidth={1.8}
      />
    </g>
  );
}

// ============================================================================
// 6. MOBILITY AIDS (FOREARM CRUTCHES & CANES IN ROOT FLASH SPACE)
// ============================================================================

export interface MobilityAidLayerProps {
  style: GachaMobilityAidStyle;
  color: string;
}

function renderForearmCrutch(xBase: number, tiltDeg: number, color: string): ReactElement {
  const outline = deriveDarkOutline(color, 0.35);
  const light = deriveLightTint(color, 0.4);
  const dir = xBase < 0 ? -1 : 1;

  return (
    <g transform={`translate(${xBase} 0) rotate(${tiltDeg})`}>
      {/* Telescoping lower & upper metallic shaft */}
      <line x1={0} y1={-4} x2={0} y2={-95} stroke={outline} strokeWidth={5.6} strokeLinecap="round" />
      <line x1={0} y1={-4} x2={0} y2={-95} stroke={color} strokeWidth={3.4} strokeLinecap="round" />
      <line x1={-0.6} y1={-12} x2={-0.6} y2={-70} stroke={light} strokeWidth={0.9} opacity={0.55} />
      {/* Height adjustment pin dots */}
      <circle cx={0} cy={-24} r={1.0} fill={outline} />
      <circle cx={0} cy={-32} r={1.0} fill={outline} />
      <circle cx={0} cy={-40} r={1.0} fill={outline} />
      {/* Ergonomic open forearm cuff */}
      <path
        d={`M ${-dir * 2} -98 Q ${dir * 9} -98 ${dir * 8} -90 Q ${dir * 7} -84 ${-dir * 4} -85`}
        fill="none"
        stroke="#0F172A"
        strokeWidth={5.2}
        strokeLinecap="round"
      />
      <path
        d={`M ${-dir * 2} -98 Q ${dir * 9} -98 ${dir * 8} -90 Q ${dir * 7} -84 ${-dir * 4} -85`}
        fill="none"
        stroke={color}
        strokeWidth={2.6}
        strokeLinecap="round"
      />
      {/* Ergonomic horizontal handgrip at hand height (y ≈ -73) */}
      <line
        x1={-dir * 2}
        y1={-73}
        x2={-dir * 13}
        y2={-73}
        stroke="#0F172A"
        strokeWidth={5.2}
        strokeLinecap="round"
      />
      <line
        x1={-dir * 3}
        y1={-73}
        x2={-dir * 12}
        y2={-73}
        stroke="#334155"
        strokeWidth={2.8}
        strokeLinecap="round"
      />
      {/* Non-slip rubber ferrule base resting cleanly on y = 0 */}
      <path
        d="M -4.2 -7 L 4.2 -7 L 5.4 0 L -5.4 0 Z"
        fill="#1E293B"
        stroke="#0F172A"
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
    </g>
  );
}

function renderWalkingCane(xBase: number, tiltDeg: number, color: string): ReactElement {
  const outline = deriveDarkOutline(color, 0.35);
  const light = deriveLightTint(color, 0.42);
  const dir = xBase < 0 ? -1 : 1;

  return (
    <g transform={`translate(${xBase} 0) rotate(${tiltDeg})`}>
      {/* Curved crook/derby handle at hand height (y ≈ -74) + shaft to y = 0 */}
      <path
        d={`M 0 -4 L 0 -70 Q 0 -81 ${dir * 9} -81 Q ${dir * 16} -81 ${dir * 16} -73`}
        fill="none"
        stroke={outline}
        strokeWidth={5.6}
        strokeLinecap="round"
      />
      <path
        d={`M 0 -4 L 0 -70 Q 0 -81 ${dir * 9} -81 Q ${dir * 16} -81 ${dir * 16} -73`}
        fill="none"
        stroke={color}
        strokeWidth={3.4}
        strokeLinecap="round"
      />
      {/* Decorative metallic collar ring */}
      <rect x={-3.2} y={-64} width={6.4} height={3.6} rx={1.2} fill="#E2E8F0" stroke={outline} strokeWidth={1} />
      <line x1={-0.6} y1={-10} x2={-0.6} y2={-60} stroke={light} strokeWidth={0.9} opacity={0.55} />
      {/* Rubber cane tip resting cleanly on y = 0 */}
      <path
        d="M -3.8 -6.5 L 3.8 -6.5 L 4.8 0 L -4.8 0 Z"
        fill="#1E293B"
        stroke="#0F172A"
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
    </g>
  );
}

/**
 * Renders forearm crutches or walking canes anchored in character root Flash space
 * from hand height (y ≈ -73) down to ground (y = 0).
 */
export function MobilityAidLayer({
  style,
  color,
}: MobilityAidLayerProps): ReactElement | null {
  if (style === 'nenhum') return null;

  return (
    <g data-inclusive-mobility-aid={style} pointerEvents="none">
      {(style === 'muleta_esq' || style === 'muletas_par') && renderForearmCrutch(-39, 4, color)}
      {(style === 'muleta_dir' || style === 'muletas_par') && renderForearmCrutch(29, -4, color)}
      {style === 'bengala_esq' && renderWalkingCane(-38, 3.5, color)}
      {style === 'bengala_dir' && renderWalkingCane(28, -3.5, color)}
    </g>
  );
}

// ============================================================================
// 7. HEARING AID (BTE SHELL + ACOUSTIC TUBE + EARMOLD)
// ============================================================================

export interface HearingAidVectorProps {
  side: 'left' | 'right';
  color: string;
}

/**
 * Behind-the-ear (BTE) hearing aid aligned directly to Gacha head ear coordinates
 * (`left`: near (-40, -21), `right`: near (40, -21)).
 */
export function HearingAidVector({ side, color }: HearingAidVectorProps): ReactElement {
  const outline = deriveDarkOutline(color, 0.35);
  const highlight = deriveLightTint(color, 0.45);
  const isRight = side === 'right';
  const tx = isRight ? 40 : -40;
  const sx = isRight ? -1 : 1;

  return (
    <g
      data-inclusive-hearing-aid={side}
      transform={`translate(${tx} -21) scale(${sx} 1)`}
      pointerEvents="none"
    >
      {/* Curved behind-the-ear BTE processor shell */}
      <path
        d="M -6.2 -7.8 C -10.8 -4.8 -11.4 3.6 -7.6 8.2 C -5.4 10.6 -2.2 9.4 -2.2 6.4 C -2.2 2.4 -3.6 -2.2 -2.2 -5.8 C -1.4 -8.0 -4.2 -9.0 -6.2 -7.8 Z"
        fill={color}
        stroke={outline}
        strokeWidth={1.45}
        strokeLinejoin="round"
      />
      {/* Specular processor sheen & button dot */}
      <path
        d="M -7.6 -4.2 Q -8.8 1.2 -6.6 5.4"
        fill="none"
        stroke={highlight}
        strokeWidth={1.1}
        strokeLinecap="round"
        opacity={0.75}
      />
      <circle cx={-6.4} cy={1.8} r={1.0} fill="#FFFFFF" opacity={0.75} />
      {/* Clear curved acoustic earhook & tube */}
      <path
        d="M -4.2 -7.4 Q 0.4 -11.6 3.6 -6.2 Q 5.4 -2.8 3.2 1.8"
        fill="none"
        stroke="#E2E8F0"
        strokeWidth={1.65}
        strokeLinecap="round"
        opacity={0.9}
      />
      <path
        d="M -4.2 -7.4 Q 0.4 -11.6 3.6 -6.2 Q 5.4 -2.8 3.2 1.8"
        fill="none"
        stroke="#64748B"
        strokeWidth={0.55}
        strokeLinecap="round"
        opacity={0.6}
      />
      {/* Soft earmold dome resting inside ear canal */}
      <ellipse
        cx={2.2}
        cy={2.8}
        rx={2.7}
        ry={3.1}
        fill={highlight}
        stroke={outline}
        strokeWidth={1.15}
      />
    </g>
  );
}

// ============================================================================
// 8. VITILIGO OVERLAYS (HEAD & BODY)
// ============================================================================

export interface VitiligoHeadOverlayProps {
  pattern: GachaVitiligoPattern;
  color: string;
  opacity: number;
}

/**
 * Organic soft-curved depigmentation patches across face in head-local coordinates.
 */
export function VitiligoHeadOverlay({
  pattern,
  color,
  opacity,
}: VitiligoHeadOverlayProps): ReactElement | null {
  if (pattern !== 'rosto' && pattern !== 'rosto_e_corpo' && pattern !== 'assimetrico') {
    return null;
  }

  const op = Math.max(0.1, Math.min(1, opacity));

  if (pattern === 'assimetrico') {
    return (
      <g data-inclusive-vitiligo="head-assimetrico" opacity={op} pointerEvents="none">
        {/* Expressive organic patch sweeping around left eye, cheek & bridge */}
        <path
          d="M -29 -48 C -36 -38 -36 -20 -24 -14 C -12 -8 2 -14 8 -24 C 14 -34 10 -46 -2 -50 C -12 -54 -22 -56 -29 -48 Z"
          fill={color}
          opacity={0.78}
        />
        <path
          d="M -24 -44 C -30 -36 -30 -24 -20 -18 C -10 -13 0 -18 4 -26 C 8 -34 6 -43 -4 -46 C -12 -49 -19 -50 -24 -44 Z"
          fill={color}
          opacity={0.92}
        />
        {/* Soft lower chin accent patch */}
        <path
          d="M 10 -12 C 16 -14 24 -10 26 -4 C 22 0 12 0 8 -5 C 6 -8 8 -11 10 -12 Z"
          fill={color}
          opacity={0.8}
        />
      </g>
    );
  }

  return (
    <g data-inclusive-vitiligo="head" opacity={op} pointerEvents="none">
      {/* Left orbital / upper cheek organic patch */}
      <path
        d="M -26 -46 C -33 -37 -32 -22 -21 -17 C -10 -12 0 -20 2 -30 C 4 -40 -4 -50 -14 -51 C -20 -51 -24 -49 -26 -46 Z"
        fill={color}
        opacity={0.85}
      />
      {/* Right lower cheek / jaw patch */}
      <path
        d="M 24 -22 C 31 -24 38 -18 37 -10 C 36 -3 27 0 21 -4 C 16 -8 18 -19 24 -22 Z"
        fill={color}
        opacity={0.82}
      />
      {/* Delicate forehead / temple patch */}
      <path
        d="M 12 -64 C 20 -68 30 -63 32 -55 C 26 -50 14 -51 9 -57 C 7 -60 9 -63 12 -64 Z"
        fill={color}
        opacity={0.72}
      />
    </g>
  );
}

export interface VitiligoBodyOverlayProps {
  pattern: GachaVitiligoPattern;
  color: string;
  opacity: number;
  target: 'torso' | 'arm' | 'thigh' | 'foot';
}

/**
 * Organic soft-curved depigmentation patches across torso, arms, thighs, and shins.
 */
export function VitiligoBodyOverlay({
  pattern,
  color,
  opacity,
  target,
}: VitiligoBodyOverlayProps): ReactElement | null {
  if (pattern !== 'corpo' && pattern !== 'rosto_e_corpo' && pattern !== 'assimetrico') {
    return null;
  }

  const op = Math.max(0.1, Math.min(1, opacity));

  switch (target) {
    case 'torso':
      return (
        <g data-inclusive-vitiligo="body-torso" opacity={op} pointerEvents="none">
          {/* Collarbone / upper chest patch */}
          <path
            d="M -12 -20 C -6 -24 4 -22 8 -14 C 10 -8 4 -2 -4 -4 C -11 -6 -16 -14 -12 -20 Z"
            fill={color}
            opacity={0.84}
          />
          {/* Waist / flank organic patch */}
          <path
            d="M 4 6 C 11 4 16 11 15 19 C 14 26 6 28 1 23 C -3 18 -2 9 4 6 Z"
            fill={color}
            opacity={0.8}
          />
          {/* Lower hip accent */}
          <path
            d="M -14 18 C -9 15 -4 19 -5 26 C -6 31 -13 32 -16 27 C -18 23 -17 19 -14 18 Z"
            fill={color}
            opacity={0.72}
          />
        </g>
      );

    case 'arm':
      return (
        <g data-inclusive-vitiligo="body-arm" opacity={op} pointerEvents="none">
          <path
            d="M -2 -8 C 2 -11 6 -7 5 0 C 4 6 -1 8 -4 4 C -7 0 -5 -6 -2 -8 Z"
            fill={color}
            opacity={0.82}
          />
          <path
            d="M -6 8 C -3 6 0 9 -1 14 C -3 17 -7 16 -8 12 C -8 10 -7 9 -6 8 Z"
            fill={color}
            opacity={0.76}
          />
        </g>
      );

    case 'thigh':
      return (
        <g data-inclusive-vitiligo="body-thigh" opacity={op} pointerEvents="none">
          <path
            d="M -7 -12 C -1 -16 7 -11 8 -2 C 9 7 2 11 -4 8 C -10 5 -10 -7 -7 -12 Z"
            fill={color}
            opacity={0.82}
          />
          <path
            d="M 0 12 C 4 10 8 14 6 20 C 4 24 -2 24 -4 20 C -5 16 -3 13 0 12 Z"
            fill={color}
            opacity={0.74}
          />
        </g>
      );

    case 'foot':
      return (
        <g data-inclusive-vitiligo="body-foot" opacity={op} pointerEvents="none">
          <path
            d="M -6 -16 C 0 -19 7 -15 6 -7 C 5 0 -2 2 -6 -2 C -9 -6 -9 -13 -6 -16 Z"
            fill={color}
            opacity={0.8}
          />
          <path
            d="M -5 6 C 0 4 5 8 4 14 C 3 19 -3 20 -6 16 C -8 12 -8 8 -5 6 Z"
            fill={color}
            opacity={0.72}
          />
        </g>
      );

    default:
      return null;
  }
}

// ============================================================================
// 9. MOUTH EXTRAS (ORTHODONTIC BRACES & FANGS)
// ============================================================================

export interface MouthExtrasOverlayProps {
  braces: boolean;
  bracesColor: string;
  fangs: GachaFangsStyle;
}

/**
 * Orthodontic brackets + metallic archwire and/or sharp white canines aligned to
 * mouth local origin (0, 0) so they layer cleanly over any mouth expression frame.
 */
export function MouthExtrasOverlay({
  braces,
  bracesColor,
  fangs,
}: MouthExtrasOverlayProps): ReactElement | null {
  if (!braces && fangs === 'nenhum') return null;

  const fangLen = fangs === 'vampiro' ? 4.3 : 2.2;
  const fangX = fangs === 'vampiro' ? 3.8 : 3.4;

  return (
    <g data-inclusive-mouth-extras="true" pointerEvents="none">
      {/* Fangs */}
      {fangs !== 'nenhum' && (
        <g>
          {/* Left canine */}
          <path
            d={`M ${-fangX - 1.25} -1.3 L ${-fangX} ${fangLen} L ${-fangX + 1.25} -1.3 Z`}
            fill="#FFFFFF"
            stroke="#3B232A"
            strokeWidth={0.75}
            strokeLinejoin="round"
          />
          {/* Right canine */}
          <path
            d={`M ${fangX - 1.25} -1.3 L ${fangX} ${fangLen} L ${fangX + 1.25} -1.3 Z`}
            fill="#FFFFFF"
            stroke="#3B232A"
            strokeWidth={0.75}
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* Orthodontic braces */}
      {braces && (
        <g>
          {/* Metallic archwire */}
          <path
            d="M -5.4 -0.4 Q 0 0.7 5.4 -0.4"
            fill="none"
            stroke="#94A3B8"
            strokeWidth={0.75}
            strokeLinecap="round"
          />
          {/* 4 miniature brackets with colored ligature bands */}
          {[-3.6, -1.2, 1.2, 3.6].map((bx) => (
            <g key={bx} transform={`translate(${bx} ${Math.abs(bx) > 2 ? -0.15 : 0.15})`}>
              <rect
                x={-0.85}
                y={-0.85}
                width={1.7}
                height={1.7}
                rx={0.35}
                fill="#E2E8F0"
                stroke="#475569"
                strokeWidth={0.42}
              />
              <rect
                x={-0.48}
                y={-0.48}
                width={0.96}
                height={0.96}
                rx={0.2}
                fill={bracesColor}
              />
            </g>
          ))}
        </g>
      )}
    </g>
  );
}

// ============================================================================
// 10. HAND RINGS OVERLAY
// ============================================================================

export interface HandRingsOverlayProps {
  color: string;
}

/**
 * Metallic finger bands with subtle gem highlight anchored on Gacha hand local space.
 */
export function HandRingsOverlay({ color }: HandRingsOverlayProps): ReactElement {
  const outline = deriveDarkOutline(color, 0.35);
  const shine = deriveLightTint(color, 0.6);

  return (
    <g data-inclusive-hand-rings="true" pointerEvents="none">
      {/* Primary gem ring on index/middle finger */}
      <g transform="translate(-5.8 13.8) rotate(-18)">
        <rect
          x={-2.5}
          y={-1.15}
          width={5.0}
          height={2.3}
          rx={1.0}
          fill={color}
          stroke={outline}
          strokeWidth={0.85}
        />
        <polygon
          points="0,-2.3 1.4,-0.8 0,0.6 -1.4,-0.8"
          fill={shine}
          stroke={outline}
          strokeWidth={0.65}
        />
        <circle cx={-0.3} cy={-1.2} r={0.45} fill="#FFFFFF" />
      </g>
      {/* Secondary sleek band on adjacent finger */}
      <g transform="translate(-2.0 15.2) rotate(-12)">
        <rect
          x={-2.1}
          y={-0.95}
          width={4.2}
          height={1.9}
          rx={0.85}
          fill={color}
          stroke={outline}
          strokeWidth={0.8}
        />
        <line x1={-1.1} y1={-0.25} x2={1.1} y2={-0.25} stroke="#FFFFFF" strokeWidth={0.55} opacity={0.65} />
      </g>
    </g>
  );
}

// ============================================================================
// 11. EXPANDED PROCEDURAL CAPES, TAILS & WINGS
// ============================================================================

export interface ExtraCapeVectorProps {
  style: GachaExtraCapeId;
  colors: GachaSlotColors;
}

/**
 * Rich procedural capes in `cape` bone Flash space (origin at upper back (-4.65, -122.15)).
 */
export function ExtraCapeVector({ style, colors }: ExtraCapeVectorProps): ReactElement | null {
  if (style === 'nenhum') return null;

  const c1 = colors.c1;
  const c2 = colors.c2;
  const c3 = colors.c3;
  const c4 = colors.c4 ?? colors.c3;
  const shade = deriveDarkOutline(c1, 0.72);

  switch (style) {
    case 'manto_real':
      return (
        <g data-extra-cape="manto_real">
          {/* Sweeping floor-length royal mantle */}
          <path
            d="M -24 -16 Q -48 26 -66 92 Q -34 108 0 100 Q 34 108 62 88 Q 44 24 22 -16 Z"
            fill={c1}
            stroke={c2}
            strokeWidth={2.8}
            strokeLinejoin="round"
          />
          {/* Deep vertical regal folds */}
          <path
            d="M -18 -8 Q -32 42 -42 96 M 16 -8 Q 28 42 36 94 M -2 -6 Q -4 46 -2 98"
            fill="none"
            stroke={shade}
            strokeWidth={2.4}
            strokeLinecap="round"
            opacity={0.55}
          />
          {/* Ornate golden hem trim */}
          <path
            d="M -62 84 Q -32 98 0 91 Q 32 98 58 80 L 62 88 Q 34 108 0 100 Q -34 108 -66 92 Z"
            fill={c3}
            stroke={c2}
            strokeWidth={1.8}
            strokeLinejoin="round"
          />
          {/* Plush royal mantle collar */}
          <path
            d="M -28 -18 Q -16 -28 0 -24 Q 16 -28 28 -18 Q 30 -6 18 -4 Q 0 -10 -18 -4 Q -30 -6 -28 -18 Z"
            fill={c3}
            stroke={c2}
            strokeWidth={2.2}
            strokeLinejoin="round"
          />
          {/* Royal medallion clasp accents */}
          <circle cx={-16} cy={-12} r={3.4} fill={c4} stroke={c2} strokeWidth={1.3} />
          <circle cx={16} cy={-12} r={3.4} fill={c4} stroke={c2} strokeWidth={1.3} />
        </g>
      );

    case 'capa_rasgada':
      return (
        <g data-extra-cape="capa_rasgada">
          {/* Weathered battle-torn ragged cloak */}
          <path
            d="M -24 -16 Q -46 20 -64 78 L -48 64 L -52 96 L -30 74 L -22 102 L -6 78 L 8 98 L 22 72 L 42 94 L 40 62 L 60 76 Q 42 18 22 -16 Z"
            fill={c1}
            stroke={c2}
            strokeWidth={2.7}
            strokeLinejoin="round"
          />
          {/* Wind-swept fold shadows & battle slashes */}
          <path
            d="M -18 -6 Q -30 34 -42 74 M 14 -6 Q 26 32 34 72 M -14 24 L 4 36 M -34 48 L -18 54"
            fill="none"
            stroke={c2}
            strokeWidth={2}
            strokeLinecap="round"
            opacity={0.55}
          />
          {/* Worn edge highlights */}
          <path
            d="M -24 -12 Q -38 14 -50 48 M 20 -12 Q 34 16 44 44"
            fill="none"
            stroke={c3}
            strokeWidth={2}
            strokeLinecap="round"
            opacity={0.45}
          />
        </g>
      );

    case 'poncho_viajante':
      return (
        <g data-extra-cape="poncho_viajante">
          {/* Cozy draped traveler poncho */}
          <path
            d="M -28 -16 Q -54 8 -58 46 Q -28 60 0 64 Q 28 60 56 46 Q 50 8 26 -16 Q 0 -22 -28 -16 Z"
            fill={c1}
            stroke={c2}
            strokeWidth={2.7}
            strokeLinejoin="round"
          />
          {/* Woven geometric diamond band */}
          <path
            d="M -54 34 Q -26 48 0 51 Q 26 48 52 34 L 55 44 Q 26 58 0 61 Q -26 58 -56 44 Z"
            fill={c3}
            stroke={c2}
            strokeWidth={1.6}
          />
          {/* Woven chevron motifs */}
          <path
            d="M -44 41 L -36 37 L -28 45 L -20 40 L -12 49 L -4 43 L 4 49 L 12 43 L 20 48 L 28 40 L 36 44 L 44 38"
            fill="none"
            stroke={c2}
            strokeWidth={1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Hem fringe tassels */}
          {[-48, -36, -24, -12, 0, 12, 24, 36, 46].map((tx) => {
            const ty = 49 + (1 - Math.abs(tx) / 56) * 14;
            return (
              <line
                key={tx}
                x1={tx}
                y1={ty}
                x2={tx}
                y2={ty + 9}
                stroke={c3}
                strokeWidth={2.4}
                strokeLinecap="round"
              />
            );
          })}
        </g>
      );

    case 'capa_estrelar':
      return (
        <g data-extra-cape="capa_estrelar">
          {/* Ethereal flowing astral cloak */}
          <path
            d="M -24 -16 Q -54 24 -68 88 Q -34 106 0 96 Q 34 106 64 86 Q 48 22 22 -16 Z"
            fill={c1}
            stroke={c2}
            strokeWidth={2.7}
            strokeLinejoin="round"
          />
          {/* Luminous nebula inner shimmer */}
          <path
            d="M -48 48 Q -20 74 10 64 Q 34 56 50 76 Q 24 98 -2 90 Q -32 98 -58 82 Z"
            fill={c3}
            opacity={0.28}
          />
          {/* Constellation connecting lines */}
          <path
            d="M -36 28 L -18 46 L -34 68 L -8 76 M 18 24 L 34 44 L 18 66 L 40 74"
            fill="none"
            stroke={c3}
            strokeWidth={1.1}
            strokeDasharray="2.5 2.5"
            opacity={0.72}
          />
          {/* Crescent moon emblem */}
          <path
            d="M 4 28 A 10 10 0 1 0 14 42 A 7.8 7.8 0 1 1 4 28 Z"
            fill={c4}
            opacity={0.92}
          />
          {/* Four-point glowing stars */}
          {[
            { x: -36, y: 28, s: 5 },
            { x: -18, y: 46, s: 3.6 },
            { x: -34, y: 68, s: 4.6 },
            { x: 34, y: 44, s: 4.8 },
            { x: 18, y: 66, s: 3.8 },
            { x: 40, y: 74, s: 4.2 },
            { x: -8, y: 76, s: 3.2 },
          ].map((st, idx) => (
            <path
              key={idx}
              d={`M ${st.x} ${st.y - st.s} L ${st.x + st.s * 0.28} ${st.y - st.s * 0.28} L ${st.x + st.s} ${st.y} L ${st.x + st.s * 0.28} ${st.y + st.s * 0.28} L ${st.x} ${st.y + st.s} L ${st.x - st.s * 0.28} ${st.y + st.s * 0.28} L ${st.x - st.s} ${st.y} L ${st.x - st.s * 0.28} ${st.y - st.s * 0.28} Z`}
              fill={idx % 2 === 0 ? c4 : '#FFFFFF'}
              opacity={0.92}
            />
          ))}
        </g>
      );

    default:
      return null;
  }
}

export interface ExtraTailVectorProps {
  style: GachaExtraTailId;
  colors: GachaSlotColors;
}

/**
 * Rich procedural tails in `tail` bone Flash space (tailbone origin (-14.65, -78.35),
 * sweeping behind the character toward -X).
 */
export function ExtraTailVector({ style, colors }: ExtraTailVectorProps): ReactElement | null {
  if (style === 'nenhum') return null;

  const c1 = colors.c1;
  const c2 = colors.c2;
  const c3 = colors.c3;

  switch (style) {
    case 'raposa_9_caudas': {
      // 9 lush fanning kitsune tails arranged in back & front depth layers
      const fanAngles = [-68, -50, -32, -14, 4, 22, 40, -40, 12];
      return (
        <g data-extra-tail="raposa_9_caudas">
          {fanAngles.map((deg, idx) => {
            const isFront = idx >= 7;
            const scale = isFront ? 1.05 : 0.88 + (idx % 3) * 0.06;
            return (
              <g key={idx} transform={`rotate(${deg}) scale(${scale})`}>
                <path
                  d="M 2 0 C -14 -14 -38 -18 -64 -4 C -74 2 -80 -2 -86 -8 C -76 12 -52 20 -26 14 C -12 10 -4 6 2 0 Z"
                  fill={c1}
                  stroke={c2}
                  strokeWidth={2.4}
                  strokeLinejoin="round"
                />
                {/* Bright dipped kitsune tail tip */}
                <path
                  d="M -52 -9 C -62 -7 -74 -3 -86 -8 C -76 10 -58 16 -46 14 C -54 6 -56 -2 -52 -9 Z"
                  fill={c3}
                />
              </g>
            );
          })}
        </g>
      );
    }

    case 'dragao_escamas':
      return (
        <g data-extra-tail="dragao_escamas">
          {/* Dorsal spike crest fins */}
          <path
            d="M -10 -4 L -18 -14 L -24 -2 L -36 -10 L -40 4 L -56 -2 L -56 12 L -74 6 L -66 20"
            fill={c3}
            stroke={c2}
            strokeWidth={2.0}
            strokeLinejoin="round"
          />
          {/* Sinuous armored dragon tail */}
          <path
            d="M 4 -6 C -16 -6 -32 10 -54 14 C -68 16 -78 6 -84 -6 C -76 16 -62 30 -40 28 C -20 26 -6 12 4 8 Z"
            fill={c1}
            stroke={c2}
            strokeWidth={2.6}
            strokeLinejoin="round"
          />
          {/* Segmented armored belly plates */}
          <path
            d="M -4 6 C -18 16 -36 24 -54 22 C -64 20 -72 14 -78 6 C -68 20 -54 27 -38 26 C -20 24 -8 14 2 8 Z"
            fill={c3}
            stroke={c2}
            strokeWidth={1.6}
          />
          {/* Scale ridge notches */}
          <path
            d="M -16 8 L -12 16 M -28 14 L -24 22 M -42 18 L -38 25 M -56 18 L -54 24"
            fill="none"
            stroke={c2}
            strokeWidth={1.5}
            strokeLinecap="round"
          />
        </g>
      );

    case 'sereia_leque':
      return (
        <g data-extra-tail="sereia_leque">
          {/* Flowing iridescent caudal fan fin */}
          <path
            d="M -44 10 C -62 -14 -84 -24 -94 -10 C -84 2 -82 14 -92 26 C -80 40 -58 32 -44 18 Z"
            fill={c3}
            stroke={c2}
            strokeWidth={2.2}
            strokeLinejoin="round"
            opacity={0.86}
          />
          {/* Delicate curved fin rays */}
          <g fill="none" stroke={c2} strokeWidth={1.35} strokeLinecap="round" opacity={0.62}>
            <path d="M -46 12 Q -68 -4 -88 -8" />
            <path d="M -46 14 Q -68 6 -86 6" />
            <path d="M -46 16 Q -68 20 -86 22" />
          </g>
          {/* Sleek aquatic tail stalk */}
          <path
            d="M 4 -4 C -14 -6 -30 4 -48 10 C -50 14 -50 18 -46 20 C -26 18 -10 12 4 8 Z"
            fill={c1}
            stroke={c2}
            strokeWidth={2.4}
            strokeLinejoin="round"
          />
          {/* Shimmering scale arcs */}
          <path
            d="M -12 0 Q -8 4 -12 8 M -24 4 Q -20 8 -24 12 M -36 8 Q -32 12 -36 16"
            fill="none"
            stroke={c3}
            strokeWidth={1.5}
            strokeLinecap="round"
            opacity={0.8}
          />
        </g>
      );

    case 'demonio_seta':
      return (
        <g data-extra-tail="demonio_seta">
          {/* Sleek agile looped whip tail */}
          <path
            d="M 4 2 C -14 14 -32 22 -48 12 C -62 2 -60 -18 -44 -20 C -30 -22 -28 -6 -40 -2 C -54 2 -66 -12 -74 -24"
            fill="none"
            stroke={c2}
            strokeWidth={7.4}
            strokeLinecap="round"
          />
          <path
            d="M 4 2 C -14 14 -32 22 -48 12 C -62 2 -60 -18 -44 -20 C -30 -22 -28 -6 -40 -2 C -54 2 -66 -12 -74 -24"
            fill="none"
            stroke={c1}
            strokeWidth={3.8}
            strokeLinecap="round"
          />
          {/* Sharp faceted spade/arrowhead tip */}
          <g transform="translate(-76 -26) rotate(-42)">
            <path
              d="M 0 -14 L 11 4 L 3 2 L 0 8 L -3 2 L -11 4 Z"
              fill={c1}
              stroke={c2}
              strokeWidth={2.2}
              strokeLinejoin="round"
            />
            <path d="M 0 -11 L 4 1 L 0 0 Z" fill={c3} opacity={0.75} />
          </g>
        </g>
      );

    case 'gato_felpudo':
      return (
        <g data-extra-tail="gato_felpudo">
          {/* Super fluffy S-curved plush cat tail */}
          <path
            d="M 4 2 C -12 18 -34 22 -48 6 C -58 -6 -52 -24 -64 -34 C -74 -42 -86 -34 -82 -20 C -78 -8 -66 2 -72 14 C -60 32 -32 34 -12 22 C -4 18 2 12 4 2 Z"
            fill={c1}
            stroke={c2}
            strokeWidth={2.6}
            strokeLinejoin="round"
          />
          {/* Soft plush striped rings & fluffy tip */}
          <path
            d="M -78 -28 C -84 -24 -84 -16 -78 -10 C -70 -14 -68 -24 -78 -28 Z"
            fill={c3}
          />
          <path
            d="M -22 14 Q -16 20 -20 26 M -42 10 Q -36 18 -42 26 M -60 -6 Q -52 -2 -58 6"
            fill="none"
            stroke={c3}
            strokeWidth={4.2}
            strokeLinecap="round"
            opacity={0.75}
          />
        </g>
      );

    default:
      return null;
  }
}

export interface ExtraWingsVectorProps {
  style: GachaExtraWingsId;
  colors: GachaSlotColors;
}

function renderSingleWing(style: GachaExtraWingsId, colors: GachaSlotColors): ReactElement | null {
  const c1 = colors.c1;
  const c2 = colors.c2;
  const c3 = colors.c3;
  const c4 = colors.c4 ?? colors.c3;

  switch (style) {
    case 'anjo_penas':
      return (
        <g>
          {/* Outer primary flight feathers */}
          <path
            d="M -6 -6 C -26 -36 -66 -46 -98 -32 C -84 -22 -74 -16 -92 -10 C -76 -4 -66 0 -84 8 C -68 12 -58 14 -72 22 C -54 24 -42 24 -56 32 C -34 32 -16 22 -6 8 Z"
            fill={c1}
            stroke={c2}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
          {/* Secondary covert feather tier */}
          <path
            d="M -8 -4 C -26 -24 -54 -30 -76 -20 C -62 -12 -52 -8 -66 -2 C -52 2 -42 4 -52 12 C -34 14 -18 10 -8 4 Z"
            fill={c3}
            stroke={c2}
            strokeWidth={1.8}
            strokeLinejoin="round"
            opacity={0.78}
          />
          {/* Luminous upper wing arch highlight */}
          <path
            d="M -12 -10 C -34 -30 -64 -38 -88 -30"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={2.2}
            strokeLinecap="round"
            opacity={0.65}
          />
        </g>
      );

    case 'borboleta_vitral':
      return (
        <g>
          {/* Upper stained-glass forewing */}
          <path
            d="M -6 -4 C -24 -42 -70 -56 -94 -34 C -104 -22 -94 4 -68 10 C -44 14 -20 6 -6 2 Z"
            fill={c1}
            stroke={c2}
            strokeWidth={2.8}
            strokeLinejoin="round"
          />
          {/* Lower scalloped hindwing */}
          <path
            d="M -8 4 C -36 8 -74 22 -72 44 C -70 60 -42 64 -26 48 C -14 36 -8 18 -6 6 Z"
            fill={c1}
            stroke={c2}
            strokeWidth={2.8}
            strokeLinejoin="round"
          />
          {/* Stained-glass jewel cells */}
          <path
            d="M -22 -12 C -40 -34 -68 -42 -84 -28 C -88 -18 -76 -4 -54 -2 C -38 0 -26 -4 -22 -12 Z"
            fill={c3}
            opacity={0.72}
          />
          <path
            d="M -22 14 C -40 20 -60 30 -58 42 C -54 50 -38 50 -28 38 C -20 28 -18 18 -22 14 Z"
            fill={c4}
            opacity={0.68}
          />
          {/* Dark stained-glass leading veins */}
          <g fill="none" stroke={c2} strokeWidth={2.0} strokeLinecap="round">
            <path d="M -8 -2 L -86 -28" />
            <path d="M -8 0 L -88 -8" />
            <path d="M -8 2 L -68 8" />
            <path d="M -10 8 L -64 38" />
            <path d="M -10 10 L -42 52" />
          </g>
          {/* Pearlescent edge dots */}
          <circle cx={-86} cy={-26} r={3.2} fill="#FFFFFF" opacity={0.85} />
          <circle cx={-84} cy={-10} r={2.6} fill="#FFFFFF" opacity={0.8} />
          <circle cx={-60} cy={44} r={2.8} fill="#FFFFFF" opacity={0.82} />
        </g>
      );

    case 'morcego_membrana':
      return (
        <g>
          {/* Taut scalloped leathery wing membrane */}
          <path
            d="M -6 -4 L -34 -34 L -56 -42 L -94 -24 C -80 -10 -74 2 -78 18 C -64 12 -52 14 -46 28 C -36 18 -24 18 -18 30 C -12 18 -8 12 -6 6 Z"
            fill={c1}
            stroke={c2}
            strokeWidth={2.6}
            strokeLinejoin="round"
          />
          {/* Articulated wing finger bones */}
          <g fill="none" stroke={c2} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round">
            <path d="M -6 -4 L -34 -34 L -56 -42 L -94 -24" />
            <path d="M -56 -42 L -78 18" />
            <path d="M -56 -42 L -46 28" />
            <path d="M -34 -34 L -18 30" />
          </g>
          {/* Sharp top wing thumb claw */}
          <path d="M -54 -42 L -60 -52 L -48 -42 Z" fill={c3} stroke={c2} strokeWidth={1.6} />
          {/* Specular ridge highlights */}
          <path
            d="M -12 -8 L -34 -30 L -54 -38 L -86 -24"
            fill="none"
            stroke={c3}
            strokeWidth={1.3}
            strokeLinecap="round"
            opacity={0.6}
          />
        </g>
      );

    case 'fada_cristal':
      return (
        <g>
          {/* Translucent faceted upper prism wing */}
          <polygon
            points="-6,-4 -32,-38 -78,-48 -98,-20 -72,8 -28,10"
            fill={c1}
            fillOpacity={0.58}
            stroke={c2}
            strokeWidth={2.0}
            strokeLinejoin="round"
          />
          {/* Translucent lower crystal wing */}
          <polygon
            points="-8,4 -48,14 -68,42 -44,58 -18,40"
            fill={c3}
            fillOpacity={0.54}
            stroke={c2}
            strokeWidth={2.0}
            strokeLinejoin="round"
          />
          {/* Iridescent crystal facet lines */}
          <g fill="none" stroke="#FFFFFF" strokeWidth={1.5} opacity={0.75}>
            <polyline points="-6,-4 -54,-26 -98,-20" />
            <polyline points="-32,-38 -54,-26 -72,8" />
            <polyline points="-8,4 -40,34 -68,42" />
          </g>
          {/* Floating fairy sparkle motes */}
          <circle cx={-86} cy={-38} r={2.4} fill="#FFFFFF" opacity={0.9} />
          <circle cx={-76} cy={26} r={2.0} fill={c4} opacity={0.9} />
          <circle cx={-54} cy={56} r={1.8} fill="#FFFFFF" opacity={0.85} />
        </g>
      );

    case 'mecanica_cyber':
      return (
        <g>
          {/* Glowing holographic thruster blades */}
          <polygon points="-30,-24 -98,-36 -84,-18 -34,-12" fill={c3} opacity={0.86} stroke={c2} strokeWidth={1.6} />
          <polygon points="-32,-8 -90,-6 -76,10 -34,4" fill={c4} opacity={0.82} stroke={c2} strokeWidth={1.6} />
          <polygon points="-28,8 -74,22 -58,34 -26,18" fill={c3} opacity={0.78} stroke={c2} strokeWidth={1.6} />
          {/* Armored cybernetic wing spine & joint housing */}
          <path
            d="M -4 -8 L -28 -28 L -48 -26 L -40 -6 L -34 18 L -14 14 L -4 6 Z"
            fill={c1}
            stroke={c2}
            strokeWidth={2.4}
            strokeLinejoin="round"
          />
          {/* Mechanical vent slits & glowing core */}
          <circle cx={-26} cy={-8} r={4.6} fill={c4} stroke={c2} strokeWidth={1.6} />
          <circle cx={-26} cy={-8} r={2.0} fill="#FFFFFF" opacity={0.85} />
          <line x1={-40} y1={-20} x2={-86} y2={-28} stroke="#FFFFFF" strokeWidth={1.3} opacity={0.7} />
          <line x1={-38} y1={-2} x2={-78} y2={0} stroke="#FFFFFF" strokeWidth={1.2} opacity={0.65} />
        </g>
      );

    default:
      return null;
  }
}

/**
 * Rich procedural paired wings in `wings` bone Flash space (origin (-1.6, -120.5)),
 * matching Gacha Nebula's natural 3/4 foreshortened right-wing perspective.
 */
export function ExtraWingsVector({ style, colors }: ExtraWingsVectorProps): ReactElement | null {
  if (style === 'nenhum') return null;

  const leftWing = renderSingleWing(style, colors);
  const rightWing = renderSingleWing(style, colors);
  if (!leftWing || !rightWing) return null;

  return (
    <g data-extra-wings={style}>
      {/* Far right wing (foreshortened in 3/4 view) */}
      <g transform="matrix(-0.769 0.055 0 0.96 6.5 1)">{rightWing}</g>
      {/* Near left wing */}
      <g transform="translate(-8 0.6)">{leftWing}</g>
    </g>
  );
}
