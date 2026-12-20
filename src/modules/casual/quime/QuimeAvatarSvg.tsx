import type { QuimeAvatarConfig } from '../../../core/types/vault';
import { QUIME_PALETTE } from './quimePixelSystem';

export const DEFAULT_QUIME_AVATAR: QuimeAvatarConfig = {
  trainerName: 'Viajante',
  skinTone: '#F4C29F',
  hairStyle: 'spiky',
  hairColor: '#1E293B',
  shirtColor: '#EC4899',
  pantsColor: '#1E3A8A',
  accentColor: '#FACC15',
  outfitStyle: 'casual',
  hatStyle: 'none',
  glassesStyle: 'none',
  shoeColor: '#28223A',
};

interface QuimeAvatarSvgProps {
  avatar: Pick<
    QuimeAvatarConfig,
    | 'skinTone'
    | 'hairStyle'
    | 'hairColor'
    | 'shirtColor'
    | 'pantsColor'
    | 'accentColor'
    | 'outfitStyle'
    | 'hatStyle'
    | 'glassesStyle'
    | 'shoeColor'
  >;
  facing?: 'up' | 'down' | 'left' | 'right';
  walkStep?: 0 | 1 | 2 | 3;
  size?: number;
  className?: string;
}

/**
 * Crisp 24x32 pixel-art SVG sprite for the player, Estúdio Visual preview, and Quimê NPCs.
 */
export function QuimeAvatarSvg({
  avatar,
  facing = 'down',
  walkStep = 0,
  size = 32,
  className = '',
}: QuimeAvatarSvgProps) {
  const step = walkStep % 4;
  const legOffset = step === 0 ? 0 : step === 2 ? 1 : 0;
  const isUp = facing === 'up';
  const isLeft = facing === 'left';
  const isRight = facing === 'right';
  const hat = avatar.hatStyle ?? (avatar.hairStyle === 'cap' ? 'cap' : 'none');
  const glasses = avatar.glassesStyle ?? 'none';
  const outfit = avatar.outfitStyle ?? 'casual';
  const shoes = avatar.shoeColor ?? '#28223A';

  return (
    <svg
      width={size}
      height={Math.round((size * 32) / 24)}
      viewBox="0 0 24 32"
      shapeRendering="crispEdges"
      className={`shrink-0 select-none ${className}`}
      aria-hidden="true"
    >
      {/* Sombra de contato fria da paleta */}
      <rect x="6" y="29" width="12" height="2" fill={QUIME_PALETTE.inkShadow} />
      <rect x="8" y="28" width="8" height="1" fill={QUIME_PALETTE.inkShadow} />

      {/* Legs & Shoes */}
      <rect x="8" y={23 - legOffset} width="3" height="5" fill={avatar.pantsColor} />
      <rect x="13" y={23 + legOffset} width="3" height="5" fill={avatar.pantsColor} />
      <rect x="8" y="27" width="3" height="2" fill={shoes} />
      <rect x="13" y="27" width="3" height="2" fill={shoes} />

      {/* Coat tail if coat */}
      {outfit === 'coat' && <rect x="7" y="21" width="10" height="3" fill={avatar.shirtColor} opacity="0.85" />}

      {/* Arms */}
      {!isRight && <rect x="5" y={16 + legOffset} width="2" height="6" fill={outfit === 'vest' ? avatar.skinTone : avatar.shirtColor} />}
      {!isRight && <rect x="5" y={21 + legOffset} width="2" height="2" fill={avatar.skinTone} />}
      {!isLeft && <rect x="17" y={16 - legOffset} width="2" height="6" fill={outfit === 'vest' ? avatar.skinTone : avatar.shirtColor} />}
      {!isLeft && <rect x="17" y={21 - legOffset} width="2" height="2" fill={avatar.skinTone} />}

      {/* Torso */}
      <rect x="7" y="15" width="10" height="8" fill={avatar.shirtColor} />
      {outfit === 'jacket' ? (
        <rect x="11" y="15" width="2" height="8" fill={avatar.accentColor} />
      ) : outfit === 'vest' ? (
        <rect x="9" y="15" width="6" height="7" fill={avatar.accentColor} />
      ) : (
        <rect x="10" y="15" width="4" height="2" fill={avatar.accentColor} />
      )}

      {/* Head */}
      <rect x="7" y="5" width="10" height="10" fill={avatar.skinTone} />
      <rect x="6" y="7" width="12" height="7" fill={avatar.skinTone} />

      {/* Eyes + Brows + Catchlight */}
      {!isUp && (
        <>
          {isLeft ? (
            <>
              <rect x="8" y="10" width="3" height="3" fill={QUIME_PALETTE.uiCream} />
              <rect x="8" y="10" width="2" height="3" fill={QUIME_PALETTE.inkDeep} />
              <rect x="8" y="10" width="1" height="1" fill={QUIME_PALETTE.uiCream} />
            </>
          ) : isRight ? (
            <>
              <rect x="13" y="10" width="3" height="3" fill={QUIME_PALETTE.uiCream} />
              <rect x="14" y="10" width="2" height="3" fill={QUIME_PALETTE.inkDeep} />
              <rect x="14" y="10" width="1" height="1" fill={QUIME_PALETTE.uiCream} />
            </>
          ) : (
            <>
              <rect x="8" y="10" width="3" height="3" fill={QUIME_PALETTE.uiCream} />
              <rect x="9" y="10" width="2" height="3" fill={QUIME_PALETTE.inkDeep} />
              <rect x="9" y="10" width="1" height="1" fill={QUIME_PALETTE.uiCream} />
              <rect x="13" y="10" width="3" height="3" fill={QUIME_PALETTE.uiCream} />
              <rect x="13" y="10" width="2" height="3" fill={QUIME_PALETTE.inkDeep} />
              <rect x="13" y="10" width="1" height="1" fill={QUIME_PALETTE.uiCream} />
            </>
          )}
          {glasses === 'visor' && (
            <rect x="7" y="10" width="10" height="3" fill="#0F172A" />
          )}
          {glasses === 'visor' && (
            <rect x="8" y="11" width="8" height="1" fill="#38BDF8" />
          )}
          {glasses === 'shades' && (
            <>
              <rect x="7" y="10" width="4" height="2" fill="#1E1B2E" />
              <rect x="13" y="10" width="4" height="2" fill="#1E1B2E" />
            </>
          )}
          {glasses === 'round' && (
            <>
              <rect x="7" y="10" width="4" height="1" fill="#334155" />
              <rect x="13" y="10" width="4" height="1" fill="#334155" />
              <rect x="11" y="11" width="2" height="1" fill="#334155" />
            </>
          )}
        </>
      )}

      {/* Hair */}
      <rect x="7" y="4" width="10" height="4" fill={avatar.hairColor} />
      {isUp && <rect x="7" y="6" width="10" height="8" fill={avatar.hairColor} />}
      {avatar.hairStyle === 'spiky' && (
        <>
          <rect x="7" y="2" width="2" height="2" fill={avatar.hairColor} />
          <rect x="11" y="1" width="3" height="3" fill={avatar.hairColor} />
          <rect x="15" y="2" width="2" height="2" fill={avatar.hairColor} />
        </>
      )}
      {avatar.hairStyle === 'bob' && (
        <>
          <rect x="5" y="7" width="2" height="7" fill={avatar.hairColor} />
          <rect x="17" y="7" width="2" height="7" fill={avatar.hairColor} />
        </>
      )}
      {avatar.hairStyle === 'long' && (
        <>
          <rect x="5" y="7" width="2" height="11" fill={avatar.hairColor} />
          <rect x="17" y="7" width="2" height="11" fill={avatar.hairColor} />
        </>
      )}
      {avatar.hairStyle === 'ponytail' && (
        <>
          <rect x="10" y="3" width="4" height="2" fill={avatar.accentColor} />
          <rect x={isLeft ? 16 : 5} y="8" width="3" height="8" fill={avatar.hairColor} />
        </>
      )}

      {/* Hats */}
      {hat === 'cap' && (
        <>
          <rect x="7" y="3" width="10" height="4" fill={avatar.accentColor} />
          <rect x={isLeft ? 3 : isRight ? 11 : 7} y="7" width="10" height="2" fill={avatar.accentColor} />
        </>
      )}
      {hat === 'beanie' && (
        <>
          <rect x="7" y="3" width="10" height="4" fill={avatar.accentColor} />
          <rect x="10" y="1" width="4" height="2" fill={avatar.accentColor} />
        </>
      )}
      {hat === 'headband' && <rect x="6" y="6" width="12" height="2" fill={avatar.accentColor} />}
      {hat === 'crown' && (
        <>
          <rect x="7" y="2" width="10" height="3" fill="#FACC15" />
          <rect x="8" y="0" width="2" height="2" fill="#FACC15" />
          <rect x="11" y="0" width="2" height="2" fill="#FACC15" />
          <rect x="14" y="0" width="2" height="2" fill="#FACC15" />
        </>
      )}
      {hat === 'cat_ears' && (
        <>
          <rect x="6" y="2" width="3" height="3" fill={avatar.hairColor} />
          <rect x="15" y="2" width="3" height="3" fill={avatar.hairColor} />
        </>
      )}
    </svg>
  );
}
