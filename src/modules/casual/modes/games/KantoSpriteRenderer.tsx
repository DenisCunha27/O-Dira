import { useState } from 'react';
import type { MonsterSpecies } from '../../../../core/data/kanto151';
import { QUIME_PALETTE } from '../../quime/quimePixelSystem';

export interface KantoSpriteProps {
  species: MonsterSpecies;
  size?: number;
  flip?: boolean;
  hit?: boolean;
  silhouetteOnly?: boolean;
  animateIdle?: boolean;
  back?: boolean;
  shiny?: boolean;
}

const SPRITE_LOAD_CACHE = new Map<string, 'loaded' | 'error'>();

function buildPrimarySpriteUrl(dexNumber: number, back: boolean, shiny: boolean): string {
  const backSegment = back ? 'back/' : '';
  const shinySegment = shiny ? 'shiny/' : '';
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${backSegment}${shinySegment}${dexNumber}.png`;
}

function buildFallbackArtworkUrl(dexNumber: number): string {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${dexNumber}.png`;
}

/**
 * Icone de Poké Bola 16x16 100% pixel art (shapeRendering crispEdges, contorno sel-out #181425).
 */
export function PokeballIconSvg({
  variant = 'pokeball',
  size = 22,
}: {
  variant?: 'pokeball' | 'superball' | 'ultraball';
  size?: number;
}) {
  const topColor =
    variant === 'ultraball'
      ? QUIME_PALETTE.inkNight
      : variant === 'superball'
        ? QUIME_PALETTE.water[2]
        : QUIME_PALETTE.fire[2];
  const topHighlight =
    variant === 'ultraball'
      ? QUIME_PALETTE.uiGold
      : variant === 'superball'
        ? QUIME_PALETTE.uiRose
        : QUIME_PALETTE.fire[4];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0"
      style={{ imageRendering: 'pixelated' }}
    >
      {/* Contorno octogonal escuro (#181425) */}
      <rect x="5" y="1" width="6" height="1" fill={QUIME_PALETTE.inkDeep} />
      <rect x="3" y="2" width="10" height="1" fill={QUIME_PALETTE.inkDeep} />
      <rect x="2" y="3" width="12" height="2" fill={QUIME_PALETTE.inkDeep} />
      <rect x="1" y="5" width="14" height="6" fill={QUIME_PALETTE.inkDeep} />
      <rect x="2" y="11" width="12" height="2" fill={QUIME_PALETTE.inkDeep} />
      <rect x="3" y="13" width="10" height="1" fill={QUIME_PALETTE.inkDeep} />
      <rect x="5" y="14" width="6" height="1" fill={QUIME_PALETTE.inkDeep} />

      {/* Metade superior colorida */}
      <rect x="5" y="2" width="6" height="1" fill={topColor} />
      <rect x="3" y="3" width="10" height="2" fill={topColor} />
      <rect x="2" y="5" width="12" height="2" fill={topColor} />
      {variant === 'ultraball' ? (
        <>
          <rect x="5" y="2" width="6" height="1" fill={topHighlight} />
          <rect x="4" y="3" width="2" height="3" fill={topHighlight} />
          <rect x="10" y="3" width="2" height="3" fill={topHighlight} />
        </>
      ) : variant === 'superball' ? (
        <>
          <rect x="3" y="4" width="2" height="2" fill={topHighlight} />
          <rect x="11" y="4" width="2" height="2" fill={topHighlight} />
          <rect x="5" y="3" width="2" height="1" fill={QUIME_PALETTE.water[4]} />
        </>
      ) : (
        <rect x="4" y="3" width="3" height="2" fill={QUIME_PALETTE.uiCream} />
      )}

      {/* Faixa central escura */}
      <rect x="2" y="7" width="12" height="2" fill={QUIME_PALETTE.inkDeep} />

      {/* Metade inferior creme + sombra fria */}
      <rect x="2" y="9" width="12" height="2" fill={QUIME_PALETTE.uiCream} />
      <rect x="3" y="11" width="10" height="2" fill={QUIME_PALETTE.stone[4]} />
      <rect x="5" y="13" width="6" height="1" fill={QUIME_PALETTE.stone[3]} />

      {/* Botao central */}
      <rect x="6" y="6" width="4" height="4" fill={QUIME_PALETTE.inkDeep} />
      <rect x="7" y="7" width="2" height="2" fill={QUIME_PALETTE.uiCream} />
    </svg>
  );
}

/**
 * Renders official PokéAPI sprites with an in-memory load cache, official-artwork fallback,
 * and an offline badge fallback when both image sources fail.
 */
export function KantoSpriteRenderer({
  species,
  size = 96,
  flip = false,
  hit = false,
  silhouetteOnly = false,
  animateIdle = false,
  back = false,
  shiny = false,
}: KantoSpriteProps) {
  const [, setCacheVersion] = useState(0);

  const primaryUrl = buildPrimarySpriteUrl(species.dexNumber, back, shiny);
  const fallbackUrl = buildFallbackArtworkUrl(species.dexNumber);

  const primaryStatus = SPRITE_LOAD_CACHE.get(primaryUrl);
  const fallbackStatus = SPRITE_LOAD_CACHE.get(fallbackUrl);

  const activeUrl =
    primaryStatus !== 'error'
      ? primaryUrl
      : fallbackStatus !== 'error'
        ? fallbackUrl
        : null;

  const isClassicPixelSprite = activeUrl === primaryUrl;

  const filterValue = hit
    ? 'brightness(2.2) contrast(1.2)'
    : silhouetteOnly
      ? 'brightness(0) saturate(100%) opacity(0.75)'
      : 'drop-shadow(2px 2px 0 #181425)';

  const sharedClassName = `shrink-0 select-none transition-transform duration-150 ${
    animateIdle ? 'animate-[bounce_2.6s_steps(2)_infinite] motion-reduce:animate-none' : ''
  }`;

  if (!activeUrl) {
    const dexLabel = `#${String(species.dexNumber).padStart(3, '0')}`;
    const initial = silhouetteOnly ? '?' : (species.name[0] ?? '?').toUpperCase();
    const badgeFontSize = Math.max(12, Math.round(size * 0.34));
    const dexFontSize = Math.max(9, Math.round(size * 0.14));

    return (
      <div
        role="img"
        aria-label={silhouetteOnly ? 'Pokémon desconhecido' : species.name}
        className={`${sharedClassName} flex flex-col items-center justify-center border-2 border-[#181425] font-bold text-[#F4ECD8]`}
        style={{
          width: size,
          height: size,
          backgroundColor: species.primaryColor,
          transform: flip ? 'scaleX(-1)' : undefined,
          filter: filterValue,
        }}
      >
        <span style={{ fontSize: badgeFontSize, lineHeight: 1 }}>{initial}</span>
        <span
          className="mt-0.5 bg-[#181425] px-1 text-[#F4ECD8]"
          style={{ fontSize: dexFontSize, lineHeight: 1.2 }}
        >
          {dexLabel}
        </span>
      </div>
    );
  }

  return (
    <img
      src={activeUrl}
      alt={silhouetteOnly ? 'Pokémon desconhecido' : species.name}
      width={size}
      height={size}
      draggable={false}
      loading="eager"
      decoding="async"
      className={sharedClassName}
      style={{
        width: size,
        height: size,
        objectFit: 'contain',
        imageRendering: isClassicPixelSprite ? 'pixelated' : 'pixelated',
        transform: flip ? 'scaleX(-1)' : undefined,
        filter: filterValue,
      }}
      onLoad={() => {
        if (SPRITE_LOAD_CACHE.get(activeUrl) !== 'loaded') {
          SPRITE_LOAD_CACHE.set(activeUrl, 'loaded');
        }
      }}
      onError={() => {
        if (SPRITE_LOAD_CACHE.get(activeUrl) !== 'error') {
          SPRITE_LOAD_CACHE.set(activeUrl, 'error');
          setCacheVersion((prev) => prev + 1);
        }
      }}
    />
  );
}
