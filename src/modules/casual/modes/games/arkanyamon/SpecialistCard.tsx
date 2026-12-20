import { useState, type CSSProperties, type MouseEvent } from 'react';
import { Sparkles } from 'lucide-react';
import type { ArkCard, ArkEssenceCost, ArkEssenceId } from '../../../../../core/types/vault';
import {
  ARK_CARD_BACK_IMG,
  ARK_ESSENCE_MAP,
  getCardFranchiseBadge,
  migrateLegacyEssenceId,
  resolveCardBattleStats,
} from '../../../../../core/data/arkanyamonCatalog';
import {
  QUIME_PALETTE,
  QUIME_PIXEL_FONT_STACK,
  coloredOutlineFor,
  hexWithAlpha,
  hueShiftShade,
} from '../../../quime/quimePixelSystem';

/**
 * Crisp 16x16 pixel-art emblem badge for each of the 6 fundamental essences (zero smooth curves).
 */
export function EssenceGlyphOrb({
  essenceId,
  size = 'sm',
  title,
}: {
  essenceId: ArkEssenceId | string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  title?: string;
}) {
  const id = migrateLegacyEssenceId(essenceId);
  const ess = ARK_ESSENCE_MAP[id];
  const dim =
    size === 'xs'
      ? 'w-3.5 h-3.5'
      : size === 'lg'
        ? 'w-8 h-8'
        : size === 'md'
          ? 'w-5 h-5'
          : 'w-4 h-4';
  const outline = coloredOutlineFor(ess.cor);

  return (
    <span
      title={title || `${ess.nome} (${ess.elemento})`}
      className={`${dim} rounded-none inline-flex items-center justify-center shrink-0 select-none border-2`}
      style={{
        backgroundColor: ess.corFundo,
        borderColor: outline,
        boxShadow: `inset 1px 1px 0 ${hueShiftShade(ess.cor, 0.35)}, 1px 1px 0 ${QUIME_PALETTE.inkDeep}`,
        imageRendering: 'pixelated',
      }}
    >
      <svg
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        className="w-[75%] h-[75%]"
        style={{ imageRendering: 'pixelated' }}
        aria-hidden="true"
      >
        {id === 'artifize' && (
          <>
            <rect x="7" y="4" width="2" height="10" fill={QUIME_PALETTE.uiCream} />
            <rect x="9" y="3" width="4" height="3" fill={ess.cor} />
            <rect x="11" y="2" width="2" height="1" fill={QUIME_PALETTE.uiCream} />
            <rect x="3" y="5" width="4" height="3" fill={ess.cor} />
            <rect x="3" y="4" width="2" height="1" fill={QUIME_PALETTE.uiCream} />
          </>
        )}
        {id === 'silicia' && (
          <>
            <rect x="5" y="2" width="6" height="2" fill={ess.cor} />
            <rect x="3" y="4" width="4" height="8" fill={ess.cor} />
            <rect x="5" y="12" width="6" height="2" fill={ess.cor} />
            <rect x="5" y="4" width="2" height="8" fill={QUIME_PALETTE.uiCream} />
            <rect x="10" y="9" width="2" height="2" fill={ess.cor} />
          </>
        )}
        {id === 'fervor' && (
          <>
            <rect x="7" y="1" width="2" height="3" fill={QUIME_PALETTE.uiGold} />
            <rect x="6" y="4" width="4" height="3" fill={ess.cor} />
            <rect x="4" y="6" width="8" height="6" fill={ess.cor} />
            <rect x="5" y="12" width="6" height="2" fill={hueShiftShade(ess.cor, -0.35)} />
            <rect x="6" y="8" width="4" height="4" fill={QUIME_PALETTE.uiCream} />
          </>
        )}
        {id === 'vetor' && (
          <>
            <rect x="7" y="2" width="2" height="12" fill={ess.cor} />
            <rect x="5" y="4" width="6" height="8" fill={ess.cor} />
            <rect x="3" y="6" width="10" height="4" fill={ess.cor} />
            <rect x="6" y="6" width="4" height="4" fill={QUIME_PALETTE.uiCream} />
          </>
        )}
        {id === 'distincao' && (
          <>
            <rect x="2" y="3" width="12" height="2" fill={QUIME_PALETTE.uiCream} />
            <rect x="7" y="2" width="2" height="11" fill={QUIME_PALETTE.uiCream} />
            <rect x="2" y="8" width="4" height="3" fill={ess.cor} />
            <rect x="10" y="8" width="4" height="3" fill={ess.cor} />
            <rect x="5" y="12" width="6" height="2" fill={ess.cor} />
          </>
        )}
        {id === 'transicao' && (
          <>
            <rect x="4" y="3" width="8" height="2" fill={ess.cor} />
            <rect x="10" y="5" width="3" height="2" fill={QUIME_PALETTE.uiCream} />
            <rect x="4" y="11" width="8" height="2" fill={ess.cor} />
            <rect x="3" y="9" width="3" height="2" fill={QUIME_PALETTE.uiCream} />
            <rect x="7" y="7" width="2" height="2" fill={QUIME_PALETTE.uiGold} />
          </>
        )}
      </svg>
    </span>
  );
}

export function EssenceOrbsRow({
  cost,
  size = 'sm',
}: {
  cost: ArkEssenceCost[];
  size?: 'xs' | 'sm' | 'md';
}) {
  return (
    <span className="inline-flex items-center gap-[2.5px] flex-wrap">
      {cost.flatMap((entry) => {
        const id = migrateLegacyEssenceId(entry.tipo);
        const ess = ARK_ESSENCE_MAP[id];
        const title = `${ess.nome} (${ess.elemento}) ×${entry.qtd}`;
        return Array.from({ length: Math.max(0, entry.qtd) }).map((_, i) => (
          <EssenceGlyphOrb key={`${id}-${i}`} essenceId={id} size={size} title={title} />
        ));
      })}
    </span>
  );
}

interface SpecialistCardProps {
  card: ArkCard;
  size?: 'mini' | 'compacta' | 'medio' | 'grande';
  hpOverride?: number;
  atk1Override?: number;
  atk2Override?: number;
  showAttacks?: boolean;
  onAttack?: (attackNum: 1 | 2) => void;
  attacksDisabled?: boolean;
  attacksReady?: { 1?: boolean; 2?: boolean };
  inDeck?: boolean;
  selected?: boolean;
  aura?: 'essys' | 'medo' | 'hannya' | 'hugo' | 'monah' | '';
  interactiveHolo?: boolean;
  className?: string;
  onClick?: () => void;
  onDoubleClick?: () => void;
  disabled?: boolean;
  ariaLabel?: string;
}

const AURA_RING: Record<string, string> = {
  essys: 'ring-2 ring-fuchsia-400 shadow-[0_0_24px_rgba(232,121,249,0.55)]',
  medo: 'ring-2 ring-purple-500 shadow-[0_0_24px_rgba(168,85,247,0.6)]',
  hannya: 'ring-2 ring-rose-500 shadow-[0_0_24px_rgba(244,63,94,0.6)]',
  hugo: 'ring-2 ring-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.55)]',
  monah: 'ring-2 ring-cyan-400 shadow-[0_0_24px_rgba(34,211,238,0.55)]',
};

export function SpecialistCard({
  card,
  size = 'medio',
  hpOverride,
  atk1Override,
  atk2Override,
  showAttacks = true,
  onAttack,
  attacksDisabled = false,
  attacksReady,
  inDeck = false,
  selected = false,
  aura = '',
  interactiveHolo,
  className = '',
  onClick,
  onDoubleClick,
  disabled = false,
  ariaLabel,
}: SpecialistCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [holoState, setHoloState] = useState({
    active: false,
    rotX: 0,
    rotY: 0,
    glareX: 50,
    glareY: 50,
  });

  const stats = resolveCardBattleStats(card);
  const hp = hpOverride ?? stats.hp;
  const atk1 = atk1Override ?? stats.atk1;
  const atk2 = atk2Override ?? stats.atk2;
  const badge = getCardFranchiseBadge(card);

  const isMini = size === 'mini';
  const isCompact = size === 'compacta';
  const isLarge = size === 'grande';
  const isPokemonArt = badge.franchise === 'pokemon';

  type RarityTier = 'entidade' | 'raro' | 'custom' | 'basico';
  const rarityTier: RarityTier = (() => {
    if (
      card.tcgRarity === 'ENTIDADE' ||
      /entidade|lend|m[ií]tico|supremo/i.test(card.rarity || '')
    ) {
      return 'entidade';
    }
    if (
      Boolean(card.foil) ||
      /raro|[eé]pico|foil|ex\b|holo/i.test(card.rarity || '')
    ) {
      return 'raro';
    }
    if (card.tcgRarity === 'CUSTOM' || card.customizada) {
      return 'custom';
    }
    return 'basico';
  })();

  const isRareCard = rarityTier === 'entidade' || rarityTier === 'raro' || rarityTier === 'custom';
  const holoEnabled = (interactiveHolo ?? !isMini) && !isMini && !disabled;

  const handleHoloMove = (e: MouseEvent<HTMLElement>) => {
    if (!holoEnabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const maxTilt = isLarge ? 10 : rarityTier === 'entidade' ? 8 : 6;
    setHoloState({
      active: true,
      rotX: (0.5 - py) * maxTilt * 2,
      rotY: (px - 0.5) * maxTilt * 2,
      glareX: Math.round(px * 100),
      glareY: Math.round(py * 100),
    });
  };

  const handleHoloLeave = () => {
    if (!holoState.active) return;
    setHoloState({ active: false, rotX: 0, rotY: 0, glareX: 50, glareY: 50 });
  };

  const tiltStyle: CSSProperties | undefined = holoEnabled
    ? {
        transform: holoState.active
          ? `perspective(760px) rotateX(${holoState.rotX.toFixed(2)}deg) rotateY(${holoState.rotY.toFixed(2)}deg) scale3d(1.022, 1.022, 1.022)`
          : 'perspective(760px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)',
        transition: holoState.active ? 'transform 75ms ease-out' : 'transform 280ms ease-out',
        willChange: holoState.active ? 'transform' : undefined,
      }
    : undefined;

  const rarityFrameClass =
    rarityTier === 'entidade'
      ? 'border-[#F7C648]'
      : rarityTier === 'raro'
        ? 'border-[#A875F2]'
        : rarityTier === 'custom'
          ? 'border-[#4FD17B]'
          : 'border-[#565078] hover:border-[#9FA6C9]';

  const innerBezelColor =
    rarityTier === 'entidade'
      ? hexWithAlpha(QUIME_PALETTE.uiGold, 0.55)
      : rarityTier === 'raro'
        ? hexWithAlpha(QUIME_PALETTE.uiViolet, 0.45)
        : rarityTier === 'custom'
          ? hexWithAlpha(QUIME_PALETTE.uiEmerald, 0.45)
          : hexWithAlpha(QUIME_PALETTE.uiBorderLight, 0.25);

  const borderClass = aura
    ? AURA_RING[aura]
    : selected
      ? 'border-[#E84A63] ring-2 ring-[#E84A63]'
      : inDeck
        ? 'border-[#4FD17B] ring-2 ring-[#4FD17B]'
        : rarityFrameClass;

  const holoOpacity = holoState.active
    ? rarityTier === 'entidade'
      ? 0.45
      : rarityTier === 'raro'
        ? 0.36
        : rarityTier === 'custom'
          ? 0.28
          : 0.16
    : 0;

  const holoStripeBg =
    rarityTier === 'entidade'
      ? `repeating-linear-gradient(135deg, ${hexWithAlpha(QUIME_PALETTE.uiGold, 0.32)} 0 4px, transparent 4px 10px, ${hexWithAlpha(QUIME_PALETTE.neon[3], 0.25)} 10px 14px)`
      : rarityTier === 'raro'
        ? `repeating-linear-gradient(135deg, ${hexWithAlpha(QUIME_PALETTE.uiViolet, 0.3)} 0 4px, transparent 4px 10px, ${hexWithAlpha(QUIME_PALETTE.uiSky, 0.24)} 10px 14px)`
        : `repeating-linear-gradient(135deg, ${hexWithAlpha(QUIME_PALETTE.uiCream, 0.22)} 0 4px, transparent 4px 12px)`;

  const content = (
    <>
      {/* Full-bleed artwork (crisp stepped dark backdrop) */}
      {card.artUrl && !imgFailed ? (
        <div
          className="absolute inset-0 pointer-events-none select-none"
          style={{
            backgroundColor: isPokemonArt
              ? hueShiftShade(stats.corHp, -0.78)
              : QUIME_PALETTE.inkDeep,
          }}
        >
          <img
            src={card.artUrl}
            alt={card.name || 'Especialista'}
            decoding="async"
            loading="lazy"
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setImgFailed(true)}
            style={isPokemonArt ? { imageRendering: 'pixelated' } : undefined}
            className={
              isPokemonArt
                ? 'w-full h-full object-contain pt-5 pb-12 px-2'
                : 'w-full h-full object-cover object-[center_18%]'
            }
          />
        </div>
      ) : (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 pointer-events-none px-3 text-center"
          style={{
            backgroundColor: hueShiftShade(card.colorPrimary || QUIME_PALETTE.uiSurface, -0.35),
          }}
        >
          <Sparkles className="w-8 h-8" style={{ color: hexWithAlpha(QUIME_PALETTE.uiCream, 0.35) }} />
          <span
            className="text-[10px] font-bold uppercase tracking-wider truncate max-w-full"
            style={{ color: hexWithAlpha(QUIME_PALETTE.uiCream, 0.55) }}
          >
            {badge.label}
          </span>
        </div>
      )}

      {/* Rarity stepped pixel shimmer */}
      {isRareCard && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            opacity: rarityTier === 'entidade' ? 0.22 : 0.14,
            backgroundImage: holoStripeBg,
          }}
        />
      )}

      {/* Interactive pixel holographic sheen */}
      {holoEnabled && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none z-[3] transition-opacity duration-150"
          style={{
            opacity: holoOpacity,
            backgroundImage: holoStripeBg,
            backgroundPosition: `${holoState.glareX}% ${holoState.glareY}%`,
          }}
        />
      )}

      {/* Rarity crisp inner bezel & pixel corner brackets */}
      <div
        className="absolute inset-[2px] rounded-none border pointer-events-none z-[1]"
        style={{ borderColor: innerBezelColor }}
      />
      {!isMini && rarityTier === 'entidade' && (
        <>
          <span aria-hidden="true" className="absolute top-[3px] left-[3px] w-2 h-2 border-t-2 border-l-2 border-[#F7C648] rounded-none pointer-events-none z-[4]" />
          <span aria-hidden="true" className="absolute top-[3px] right-[3px] w-2 h-2 border-t-2 border-r-2 border-[#F7C648] rounded-none pointer-events-none z-[4]" />
          <span aria-hidden="true" className="absolute bottom-[3px] left-[3px] w-2 h-2 border-b-2 border-l-2 border-[#F7C648] rounded-none pointer-events-none z-[4]" />
          <span aria-hidden="true" className="absolute bottom-[3px] right-[3px] w-2 h-2 border-b-2 border-r-2 border-[#F7C648] rounded-none pointer-events-none z-[4]" />
        </>
      )}

      {/* Crisp solid pixel header: franchise tag + name + HP */}
      <div
        className={`relative z-[2] flex items-center justify-between gap-1 border-b-2 ${
          isMini ? 'px-1 py-0.5' : isLarge ? 'px-2.5 py-1.5' : 'px-2 py-1'
        }`}
        style={{
          backgroundColor: hexWithAlpha(QUIME_PALETTE.inkDeep, 0.9),
          borderColor: QUIME_PALETTE.uiBorderMid,
        }}
      >
        <div className="flex items-center gap-1 min-w-0">
          {!isMini && (
            <span
              className={`font-bold uppercase tracking-tight rounded-none border shrink-0 leading-none ${
                isLarge ? 'text-[8px] px-1.5 py-0.5' : 'text-[6.5px] px-1 py-[1.5px]'
              }`}
              style={{
                backgroundColor: hueShiftShade(badge.color, -0.45),
                borderColor: badge.color,
                color: QUIME_PALETTE.uiCream,
              }}
            >
              {badge.label}
            </span>
          )}
          <span
            className={`font-bold truncate leading-tight ${
              isMini ? 'text-[9px]' : isLarge ? 'text-[13px]' : isCompact ? 'text-[10px]' : 'text-[11px]'
            }`}
            style={{
              color: QUIME_PALETTE.uiCream,
              textShadow: `1px 1px 0 ${QUIME_PALETTE.inkDeep}`,
            }}
          >
            {card.name || 'Nova Carta'}
          </span>
        </div>

        <span className="inline-flex items-baseline gap-0.5 shrink-0">
          {!isMini && (
            <span
              className={`font-bold uppercase ${isLarge ? 'text-[8px]' : 'text-[7px]'}`}
              style={{ color: QUIME_PALETTE.uiMuted }}
            >
              HP
            </span>
          )}
          <span
            className={`font-bold tabular-nums leading-none ${
              isMini ? 'text-[10px]' : isLarge ? 'text-[16px]' : isCompact ? 'text-[11px]' : 'text-[13px]'
            }`}
            style={{
              color: stats.corHp,
              textShadow: `1px 1px 0 ${QUIME_PALETTE.inkDeep}`,
            }}
          >
            {hp}
          </span>
        </span>
      </div>

      {/* Bottom pixel attack rows */}
      {showAttacks && !isMini && (
        <div
          className={`relative z-[2] mt-auto flex flex-col justify-end ${
            isLarge ? 'gap-1.5 px-2 pt-5 pb-2' : 'gap-1 px-1.5 pt-3 pb-1.5'
          }`}
          style={{
            backgroundColor: hexWithAlpha(QUIME_PALETTE.inkDeep, 0.78),
            borderTop: `2px solid ${hexWithAlpha(QUIME_PALETTE.uiBorderMid, 0.7)}`,
          }}
        >
          {(
            [
              { num: 1 as const, nome: stats.nomeAtk1, dano: atk1, custo: stats.custo1 },
              ...(atk2 > 0 && stats.custo2.length > 0
                ? [{ num: 2 as const, nome: stats.nomeAtk2 || 'Ataque 2', dano: atk2, custo: stats.custo2 }]
                : []),
            ]
          ).map((golpe) => {
            const clickable = typeof onAttack === 'function';
            const ready = Boolean(!attacksDisabled && attacksReady?.[golpe.num]);
            const rowClasses = `w-full flex items-center justify-between gap-1.5 rounded-none border-2 text-left transition-transform ${
              isLarge ? 'px-2 py-1.5' : 'px-1.5 py-1'
            } ${clickable && !attacksDisabled && ready ? 'hover:-translate-y-[1px]' : ''} ${
              clickable && attacksDisabled ? 'opacity-65 cursor-not-allowed' : clickable ? 'cursor-pointer' : ''
            }`;
            const rowStyle: CSSProperties = ready
              ? {
                  backgroundColor: '#133126',
                  borderColor: QUIME_PALETTE.uiEmerald,
                  color: QUIME_PALETTE.uiCream,
                  boxShadow: `2px 2px 0 ${QUIME_PALETTE.inkDeep}`,
                }
              : {
                  backgroundColor: hexWithAlpha(QUIME_PALETTE.uiBg, 0.92),
                  borderColor: QUIME_PALETTE.uiBorderMid,
                  color: QUIME_PALETTE.uiCream,
                };

            if (clickable) {
              return (
                <button
                  key={golpe.num}
                  type="button"
                  disabled={attacksDisabled}
                  onClick={(e) => {
                    e.stopPropagation();
                    onAttack(golpe.num);
                  }}
                  aria-label={`Usar ataque ${golpe.nome} (${golpe.dano} de dano)`}
                  title={`${golpe.nome} — ${golpe.dano} de dano${ready ? ' (Pronto!)' : ''}`}
                  className={rowClasses}
                  style={rowStyle}
                >
                  <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                    <EssenceOrbsRow cost={golpe.custo} size={isLarge ? 'sm' : 'xs'} />
                    <span
                      className={`font-bold truncate leading-tight ${
                        isLarge ? 'text-[10.5px]' : 'text-[9px]'
                      }`}
                      style={{ color: QUIME_PALETTE.uiCream }}
                    >
                      {golpe.nome}
                    </span>
                  </div>
                  <strong
                    className={`font-bold tabular-nums shrink-0 leading-none ${
                      isLarge ? 'text-[16px]' : isCompact ? 'text-[11px]' : 'text-[13px]'
                    }`}
                    style={{
                      color: stats.corHp,
                      textShadow: `1px 1px 0 ${QUIME_PALETTE.inkDeep}`,
                    }}
                  >
                    {golpe.dano}
                  </strong>
                </button>
              );
            }

            return (
              <div key={golpe.num} className={rowClasses} style={rowStyle}>
                <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                  <EssenceOrbsRow cost={golpe.custo} size={isLarge ? 'sm' : 'xs'} />
                  <span
                    className={`font-bold truncate leading-tight ${
                      isLarge ? 'text-[10.5px]' : isCompact ? 'text-[8px]' : 'text-[9px]'
                    }`}
                    style={{ color: QUIME_PALETTE.uiCream }}
                  >
                    {golpe.nome}
                  </span>
                </div>
                <strong
                  className={`font-bold tabular-nums shrink-0 leading-none ${
                    isLarge ? 'text-[15px]' : isCompact ? 'text-[10px]' : 'text-[12px]'
                  }`}
                  style={{
                    color: stats.corHp,
                    textShadow: `1px 1px 0 ${QUIME_PALETTE.inkDeep}`,
                  }}
                >
                  {golpe.dano}
                </strong>
              </div>
            );
          })}
        </div>
      )}
    </>
  );

  const rootClass = `quime-pixel-ui relative aspect-[5/7] w-full rounded-none overflow-hidden flex flex-col justify-between border-2 transition-transform duration-150 select-none ${borderClass} ${
    disabled
      ? 'opacity-45 cursor-default'
      : onClick || onDoubleClick
        ? 'cursor-pointer hover:-translate-y-1'
        : ''
  } ${className}`;

  const rootStyle: CSSProperties = {
    fontFamily: QUIME_PIXEL_FONT_STACK,
    backgroundColor: QUIME_PALETTE.inkDeep,
    boxShadow: `4px 4px 0 ${QUIME_PALETTE.inkDeep}`,
    ...tiltStyle,
  };

  if (onClick && !onAttack) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        onDoubleClick={onDoubleClick}
        onMouseMove={handleHoloMove}
        onMouseLeave={handleHoloLeave}
        style={rootStyle}
        aria-label={ariaLabel || card.name}
        title={ariaLabel || card.name}
        className={rootClass}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      onClick={disabled ? undefined : onClick}
      onDoubleClick={disabled ? undefined : onDoubleClick}
      onMouseMove={handleHoloMove}
      onMouseLeave={handleHoloLeave}
      style={rootStyle}
      aria-label={ariaLabel}
      className={rootClass}
    >
      {content}
    </div>
  );
}

export function CardBackSlot({
  label,
  className = '',
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={`quime-pixel-ui relative aspect-[5/7] w-full rounded-none overflow-hidden border-2 flex items-center justify-center select-none ${className}`}
      style={{
        fontFamily: QUIME_PIXEL_FONT_STACK,
        backgroundColor: QUIME_PALETTE.inkDeep,
        borderColor: QUIME_PALETTE.uiBorderMid,
        boxShadow: `3px 3px 0 ${QUIME_PALETTE.inkDeep}`,
      }}
    >
      <img
        src={ARK_CARD_BACK_IMG}
        alt=""
        decoding="async"
        draggable={false}
        className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
      />
      {label && (
        <span
          className="relative z-[2] px-2 py-1 rounded-none border-2 text-[10px] font-bold text-center max-w-[90%]"
          style={{
            backgroundColor: hexWithAlpha(QUIME_PALETTE.uiBg, 0.9),
            borderColor: QUIME_PALETTE.uiBorderMid,
            color: QUIME_PALETTE.uiCream,
          }}
        >
          {label}
        </span>
      )}
    </div>
  );
}
