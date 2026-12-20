import React from 'react';
import type { AnimatronicId, PizzeriaThemeId, PizzeriaTileType } from '../../../../shared/utils/fnafLogic';
import { PIZZERIA_THEMES } from '../../../../shared/utils/fnafLogic';
import { QUIME_PALETTE, coloredOutlineFor, hueShiftShade } from '../../quime/quimePixelSystem';

interface PortraitProps {
  id: AnimatronicId;
  className?: string;
  scare?: boolean;
}

interface AnimatronicPixelTheme {
  bg: string;
  base: string;
  muzzle: string;
  eyeColor: string;
  accent: string;
  hatColor?: string;
  earKind: 'bear' | 'bunny_tall' | 'tuft' | 'fox' | 'mask' | 'broken_bunny' | 'boy' | 'pigtail';
  brokenEye?: boolean;
  eyepatch?: boolean;
  tears?: boolean;
  bib?: boolean;
  splitPlates?: boolean;
  doubleTeeth?: boolean;
  redCheeks?: boolean;
  pinkCheeks?: boolean;
}

const PORTRAIT_THEMES: Record<AnimatronicId, AnimatronicPixelTheme> = {
  freddy: {
    bg: QUIME_PALETTE.inkDeep,
    base: '#825036',
    muzzle: '#B3784C',
    eyeColor: QUIME_PALETTE.uiSky,
    accent: QUIME_PALETTE.uiRose,
    hatColor: QUIME_PALETTE.inkNight,
    earKind: 'bear',
  },
  bonnie: {
    bg: QUIME_PALETTE.night[0],
    base: QUIME_PALETTE.night[3],
    muzzle: QUIME_PALETTE.night[4],
    eyeColor: QUIME_PALETTE.uiRose,
    accent: QUIME_PALETTE.fire[1],
    earKind: 'bunny_tall',
  },
  chica: {
    bg: QUIME_PALETTE.inkUmber,
    base: QUIME_PALETTE.uiGold,
    muzzle: QUIME_PALETTE.uiAmber,
    eyeColor: QUIME_PALETTE.neon[2],
    accent: QUIME_PALETTE.uiCream,
    earKind: 'tuft',
    bib: true,
  },
  foxy: {
    bg: QUIME_PALETTE.inkWine,
    base: QUIME_PALETTE.fire[1],
    muzzle: QUIME_PALETTE.skin[3],
    eyeColor: QUIME_PALETTE.uiGold,
    accent: QUIME_PALETTE.uiGold,
    earKind: 'fox',
    eyepatch: true,
  },
  golden_freddy: {
    bg: QUIME_PALETTE.inkDeep,
    base: QUIME_PALETTE.uiAmber,
    muzzle: QUIME_PALETTE.uiGold,
    eyeColor: QUIME_PALETTE.uiCream,
    accent: QUIME_PALETTE.inkNight,
    hatColor: QUIME_PALETTE.inkDeep,
    earKind: 'bear',
    brokenEye: true,
  },
  puppet: {
    bg: QUIME_PALETTE.night[0],
    base: QUIME_PALETTE.uiCream,
    muzzle: QUIME_PALETTE.uiCream,
    eyeColor: QUIME_PALETTE.uiViolet,
    accent: QUIME_PALETTE.neon[2],
    earKind: 'mask',
    tears: true,
    redCheeks: true,
  },
  springtrap: {
    bg: '#161B12',
    base: QUIME_PALETTE.grass[2],
    muzzle: QUIME_PALETTE.grass[3],
    eyeColor: QUIME_PALETTE.grass[4],
    accent: QUIME_PALETTE.fire[1],
    earKind: 'broken_bunny',
  },
  mangle: {
    bg: QUIME_PALETTE.neon[0],
    base: QUIME_PALETTE.uiCream,
    muzzle: QUIME_PALETTE.stone[4],
    eyeColor: QUIME_PALETTE.uiGold,
    accent: QUIME_PALETTE.neon[3],
    earKind: 'fox',
    brokenEye: true,
    pinkCheeks: true,
  },
  balloon_boy: {
    bg: QUIME_PALETTE.water[0],
    base: QUIME_PALETTE.skin[3],
    muzzle: QUIME_PALETTE.skin[4],
    eyeColor: QUIME_PALETTE.uiSky,
    accent: QUIME_PALETTE.uiGold,
    hatColor: QUIME_PALETTE.fire[1],
    earKind: 'boy',
    redCheeks: true,
  },
  toy_bonnie: {
    bg: QUIME_PALETTE.water[0],
    base: QUIME_PALETTE.water[2],
    muzzle: QUIME_PALETTE.water[4],
    eyeColor: QUIME_PALETTE.uiEmerald,
    accent: QUIME_PALETTE.uiRose,
    earKind: 'bunny_tall',
    redCheeks: true,
  },
  baby: {
    bg: QUIME_PALETTE.inkWine,
    base: QUIME_PALETTE.uiCream,
    muzzle: QUIME_PALETTE.stone[4],
    eyeColor: QUIME_PALETTE.uiEmerald,
    accent: QUIME_PALETTE.uiRose,
    earKind: 'pigtail',
    splitPlates: true,
    redCheeks: true,
  },
  nightmare_fredbear: {
    bg: QUIME_PALETTE.inkDeep,
    base: '#9B6520',
    muzzle: QUIME_PALETTE.uiGold,
    eyeColor: QUIME_PALETTE.uiRose,
    accent: QUIME_PALETTE.uiViolet,
    hatColor: QUIME_PALETTE.neon[1],
    earKind: 'bear',
    doubleTeeth: true,
  },
};

/**
 * Retrato pixel art 32x32 em crispEdges para todos os 12 animatrônicos da UCN.
 * Paleta Mestra hue-shifted, contornos sel-out frios (zero #000000 / #FFFFFF ou SVG suave).
 */
export const FnafAnimatronicPortrait: React.FC<PortraitProps> = ({
  id,
  className = 'w-full h-full',
  scare = false,
}) => {
  const t = PORTRAIT_THEMES[id];
  const outline = coloredOutlineFor(t.base);
  const dark = hueShiftShade(t.base, -0.45);
  const mid = t.base;
  const hi = hueShiftShade(t.base, 0.35);
  const jawOpenH = scare ? 6 : 4;
  const toothCol = QUIME_PALETTE.uiCream;
  const socketCol = QUIME_PALETTE.inkDeep;
  const eyeGlow = scare ? QUIME_PALETTE.fire[4] : t.eyeColor;

  return (
    <svg
      viewBox="0 0 32 32"
      shapeRendering="crispEdges"
      className={className}
      style={{ imageRendering: 'pixelated' }}
      aria-hidden="true"
    >
      {/* Fundo escuro + leve gradiente pixelado em degraus */}
      <rect x="0" y="0" width="32" height="32" fill={t.bg} />
      <rect x="2" y="2" width="28" height="28" fill={hueShiftShade(t.bg, 0.12)} fillOpacity="0.45" />
      <rect x="5" y="5" width="22" height="22" fill={hueShiftShade(t.bg, 0.22)} fillOpacity="0.35" />

      {/* Orelhas / Acessorios superiores por arquetipo */}
      {t.earKind === 'bear' && (
        <>
          <rect x="4" y="6" width="6" height="6" fill={outline} />
          <rect x="5" y="7" width="4" height="4" fill={mid} />
          <rect x="6" y="8" width="2" height="2" fill={dark} />
          <rect x="22" y="6" width="6" height="6" fill={outline} />
          <rect x="23" y="7" width="4" height="4" fill={mid} />
          <rect x="24" y="8" width="2" height="2" fill={dark} />
          {t.hatColor && (
            <>
              <rect x="12" y="1" width="8" height="6" fill={outline} />
              <rect x="13" y="2" width="6" height="4" fill={t.hatColor} />
              <rect x="13" y="5" width="6" height="1" fill={t.accent} />
              <rect x="10" y="6" width="12" height="2" fill={outline} />
              <rect x="11" y="6" width="10" height="1" fill={hueShiftShade(t.hatColor, 0.2)} />
            </>
          )}
        </>
      )}

      {t.earKind === 'bunny_tall' && (
        <>
          <rect x="8" y="1" width="5" height="9" fill={outline} />
          <rect x="9" y="2" width="3" height="7" fill={mid} />
          <rect x="10" y="3" width="1" height="5" fill={t.muzzle} />
          <rect x="19" y="1" width="5" height="9" fill={outline} />
          <rect x="20" y="2" width="3" height="7" fill={mid} />
          <rect x="21" y="3" width="1" height="5" fill={t.muzzle} />
        </>
      )}

      {t.earKind === 'broken_bunny' && (
        <>
          <rect x="8" y="1" width="5" height="9" fill={outline} />
          <rect x="9" y="2" width="3" height="7" fill={mid} />
          <rect x="10" y="3" width="1" height="4" fill={dark} />
          {/* Orelha direita quebrada e cabo metalico */}
          <rect x="19" y="4" width="5" height="6" fill={outline} />
          <rect x="20" y="5" width="3" height="4" fill={dark} />
          <rect x="21" y="2" width="1" height="3" fill={QUIME_PALETTE.stone[3]} />
        </>
      )}

      {t.earKind === 'fox' && (
        <>
          <rect x="6" y="3" width="5" height="6" fill={outline} />
          <rect x="7" y="4" width="3" height="4" fill={mid} />
          <rect x="8" y="5" width="1" height="3" fill={dark} />
          <rect x="21" y="3" width="5" height="6" fill={outline} />
          <rect x="22" y="4" width="3" height="4" fill={mid} />
          <rect x="23" y="5" width="1" height="3" fill={dark} />
        </>
      )}

      {t.earKind === 'tuft' && (
        <>
          <rect x="13" y="2" width="6" height="5" fill={outline} />
          <rect x="14" y="3" width="2" height="4" fill={hi} />
          <rect x="16" y="2" width="2" height="5" fill={mid} />
        </>
      )}

      {t.earKind === 'boy' && (
        <>
          <rect x="15" y="1" width="2" height="3" fill={QUIME_PALETTE.stone[3]} />
          <rect x="11" y="1" width="10" height="1" fill={QUIME_PALETTE.uiGold} />
          <rect x="8" y="4" width="16" height="5" fill={outline} />
          <rect x="9" y="5" width="7" height="3" fill={t.hatColor ?? QUIME_PALETTE.fire[1]} />
          <rect x="16" y="5" width="7" height="3" fill={QUIME_PALETTE.water[2]} />
          <rect x="7" y="8" width="18" height="2" fill={QUIME_PALETTE.water[1]} />
        </>
      )}

      {t.earKind === 'pigtail' && (
        <>
          <rect x="3" y="7" width="6" height="8" fill={outline} />
          <rect x="4" y="8" width="4" height="6" fill={QUIME_PALETTE.fire[1]} />
          <rect x="23" y="7" width="6" height="8" fill={outline} />
          <rect x="24" y="8" width="4" height="6" fill={QUIME_PALETTE.fire[1]} />
          <rect x="8" y="5" width="16" height="4" fill={QUIME_PALETTE.fire[1]} />
        </>
      )}

      {/* Cabeca principal com sel-out + shading hue-shifted */}
      <rect x="6" y="8" width="20" height="17" fill={outline} />
      <rect x="7" y="7" width="18" height="19" fill={outline} />
      <rect x="8" y="8" width="16" height="17" fill={mid} />
      <rect x="7" y="10" width="18" height="13" fill={mid} />
      {/* Topo iluminado mais quente */}
      <rect x="9" y="8" width="14" height="2" fill={hi} />
      {/* Sombra inferior mais fria */}
      <rect x="8" y="22" width="16" height="3" fill={dark} />

      {/* Placas Funtime da Baby */}
      {t.splitPlates && (
        <>
          <rect x="15" y="8" width="2" height="16" fill={QUIME_PALETTE.stone[2]} />
          <rect x="7" y="16" width="18" height="1" fill={QUIME_PALETTE.stone[2]} />
        </>
      )}

      {/* Bochechas */}
      {(t.redCheeks || t.pinkCheeks) && (
        <>
          <rect
            x="8"
            y="17"
            width="3"
            height="3"
            fill={t.pinkCheeks ? QUIME_PALETTE.neon[3] : QUIME_PALETTE.uiRose}
          />
          <rect
            x="21"
            y="17"
            width="3"
            height="3"
            fill={t.pinkCheeks ? QUIME_PALETTE.neon[3] : QUIME_PALETTE.uiRose}
          />
        </>
      )}

      {/* Focinho / Mascada / Bico */}
      {t.bib ? (
        <>
          {/* Bico da Chica */}
          <rect x="12" y="17" width="8" height="4" fill={outline} />
          <rect x="13" y="17" width="6" height="3" fill={QUIME_PALETTE.fire[2]} />
          <rect x="14" y="17" width="4" height="1" fill={QUIME_PALETTE.fire[3]} />
        </>
      ) : (
        <>
          <rect x="10" y="17" width="12" height="5" fill={t.muzzle} />
          <rect x="14" y="16" width="4" height="2" fill={t.earKind === 'pigtail' ? QUIME_PALETTE.uiRose : outline} />
        </>
      )}

      {/* Cavidades dos olhos */}
      <rect x="9" y="12" width="5" height="4" fill={socketCol} />
      <rect x="18" y="12" width="5" height="4" fill={socketCol} />

      {/* Olho esquerdo */}
      <rect x="11" y="13" width="2" height="2" fill={eyeGlow} />
      <rect x="11" y="13" width="1" height="1" fill={QUIME_PALETTE.uiCream} />

      {/* Olho direito (ou tapa-olho / vazio) */}
      {t.eyepatch ? (
        <>
          <rect x="17" y="11" width="7" height="5" fill={QUIME_PALETTE.inkNight} />
          <rect x="10" y="10" width="14" height="1" fill={QUIME_PALETTE.inkNight} />
        </>
      ) : t.brokenEye && !scare ? (
        <rect x="20" y="13" width="1" height="1" fill={QUIME_PALETTE.uiCream} />
      ) : (
        <>
          <rect x="19" y="13" width="2" height="2" fill={eyeGlow} />
          <rect x="19" y="13" width="1" height="1" fill={QUIME_PALETTE.uiCream} />
        </>
      )}

      {/* Lagrimas roxas (Puppet) */}
      {t.tears && (
        <>
          <rect x="10" y="16" width="2" height="5" fill={QUIME_PALETTE.uiViolet} />
          <rect x="20" y="16" width="2" height="5" fill={QUIME_PALETTE.uiViolet} />
        </>
      )}

      {/* Sobrancelhas sombrias */}
      <rect x="8" y="10" width="6" height="2" fill={outline} />
      <rect x="18" y="10" width="6" height="2" fill={outline} />

      {/* Boca e dentes em pixel blocks */}
      <rect x="10" y="21" width="12" height={jawOpenH} fill={outline} />
      {[11, 13, 15, 17, 19].map((tx) => (
        <rect key={`t-${tx}`} x={tx} y="21" width="1" height="2" fill={toothCol} />
      ))}
      {(scare || t.doubleTeeth) &&
        [12, 14, 16, 18, 20].map((tx) => (
          <rect key={`b-${tx}`} x={tx} y={20 + jawOpenH - 1} width="1" height="2" fill={QUIME_PALETTE.stone[4]} />
        ))}

      {/* Gravata / Babador */}
      {t.bib ? (
        <>
          <rect x="9" y="26" width="14" height="5" fill={outline} />
          <rect x="10" y="27" width="12" height="4" fill={QUIME_PALETTE.uiCream} />
          <rect x="12" y="28" width="8" height="1" fill={QUIME_PALETTE.uiAmber} />
        </>
      ) : (
        <>
          <rect x="11" y="27" width="4" height="3" fill={t.accent} />
          <rect x="17" y="27" width="4" height="3" fill={t.accent} />
          <rect x="15" y="28" width="2" height="2" fill={outline} />
        </>
      )}
    </svg>
  );
};

interface CameraFeedArtProps {
  roomName: string;
  tileType?: PizzeriaTileType;
  themeId: PizzeriaThemeId;
  audioOnly?: boolean;
  presentAnimatronics: AnimatronicId[];
  foxyStage?: number;
  musicBoxPercent?: number;
  hasMusicBox?: boolean;
  isVent?: boolean;
  ventClosed?: boolean;
}

/**
 * Renders crisp pixel-art CCTV camera feed for classic rooms and custom user-built rooms.
 */
export const FnafCameraFeedScene: React.FC<CameraFeedArtProps> = ({
  roomName,
  tileType = 'dining',
  themeId,
  audioOnly = false,
  presentAnimatronics,
  foxyStage = 0,
  musicBoxPercent = 100,
  hasMusicBox = false,
  isVent = false,
  ventClosed = false,
}) => {
  const theme = PIZZERIA_THEMES.find((t) => t.id === themeId) ?? PIZZERIA_THEMES[0];

  if (audioOnly) {
    return (
      <div
        className="relative w-full h-full flex flex-col items-center justify-center p-4 text-center"
        style={{ backgroundColor: QUIME_PALETTE.inkDeep, color: QUIME_PALETTE.uiMuted }}
      >
        <div className="text-xs font-bold tracking-widest uppercase" style={{ color: QUIME_PALETTE.uiGold }}>
          — SINAL DE VÍDEO DESATIVADO —
        </div>
        <div className="text-[10px] mt-1" style={{ color: QUIME_PALETTE.uiMuted }}>
          SOMENTE ÁUDIO • {roomName}
        </div>
        {presentAnimatronics.length > 0 && (
          <div
            className="mt-3 px-3 py-1 border-2 text-[10px] font-bold uppercase animate-pulse"
            style={{
              backgroundColor: QUIME_PALETTE.inkUmber,
              borderColor: QUIME_PALETTE.uiAmber,
              color: QUIME_PALETTE.uiGold,
            }}
          >
            Barulho de panelas detectado na cozinha...
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className="relative w-full h-full overflow-hidden flex items-center justify-center"
      style={{
        backgroundColor: QUIME_PALETTE.inkDeep,
      }}
    >
      {/* Architectural crisp pixel backdrop (160x80 logical grid) */}
      <svg
        viewBox="0 0 160 80"
        shapeRendering="crispEdges"
        className="absolute inset-0 w-full h-full"
        style={{ imageRendering: 'pixelated' }}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {/* Fundo em degraus pixelados (sem gradiente liso) */}
        <rect x="0" y="0" width="160" height="80" fill={QUIME_PALETTE.inkDeep} />
        <rect x="16" y="10" width="128" height="60" fill={theme.wallBg} fillOpacity="0.6" />
        <rect x="30" y="20" width="100" height="40" fill={theme.floorTint} fillOpacity="0.55" />

        {/* Teto e piso xadrez */}
        <rect x="0" y="0" width="160" height="22" fill={QUIME_PALETTE.night[0]} />
        <rect x="0" y="56" width="160" height="24" fill={QUIME_PALETTE.inkNight} />
        {Array.from({ length: 16 }, (_, c) => (
          <rect
            key={`f-${c}`}
            x={c * 10}
            y={c % 2 === 0 ? 58 : 66}
            width="10"
            height="8"
            fill={QUIME_PALETTE.stone[1]}
            fillOpacity="0.5"
          />
        ))}
        {/* Molduras de parede */}
        <rect x="28" y="22" width="2" height="34" fill={theme.accent} fillOpacity="0.35" />
        <rect x="130" y="22" width="2" height="34" fill={theme.accent} fillOpacity="0.35" />
        <rect x="28" y="55" width="104" height="2" fill={theme.accent} fillOpacity="0.45" />

        {tileType === 'stage' && (
          <>
            <rect x="34" y="48" width="92" height="9" fill={QUIME_PALETTE.dirt[0]} />
            <rect x="34" y="47" width="92" height="2" fill={theme.accent} fillOpacity="0.55" />
            <rect x="28" y="22" width="12" height="34" fill={QUIME_PALETTE.fire[0]} />
            <rect x="120" y="22" width="12" height="34" fill={QUIME_PALETTE.fire[0]} />
            <rect x="56" y="26" width="12" height="6" fill={theme.accent} fillOpacity="0.24" />
            <rect x="92" y="26" width="12" height="6" fill={theme.accent} fillOpacity="0.24" />
          </>
        )}

        {tileType === 'pirate_cove' && (
          <>
            <rect
              x="40"
              y="22"
              width={foxyStage === 0 ? 40 : foxyStage === 1 ? 30 : 18}
              height="35"
              fill={QUIME_PALETTE.neon[1]}
            />
            <rect
              x={foxyStage === 0 ? 80 : foxyStage === 1 ? 90 : 102}
              y="22"
              width={foxyStage === 0 ? 40 : foxyStage === 1 ? 30 : 18}
              height="35"
              fill={QUIME_PALETTE.neon[1]}
            />
            <rect x="64" y="52" width="32" height="10" fill={QUIME_PALETTE.uiSurface} stroke={QUIME_PALETTE.uiViolet} strokeWidth="1" />
            <text x="80" y="59" textAnchor="middle" fill={QUIME_PALETTE.uiCream} fontSize="4.5" fontFamily="monospace" fontWeight="bold">
              {foxyStage >= 3 ? "IT'S ME" : 'FORA DO AR'}
            </text>
          </>
        )}

        {tileType === 'prize_corner' && (
          <>
            <rect x="60" y="38" width="40" height="20" fill={QUIME_PALETTE.neon[0]} stroke={QUIME_PALETTE.uiViolet} strokeWidth="1" />
            <rect x="60" y="46" width="40" height="4" fill={QUIME_PALETTE.neon[2]} />
            <rect x="78" y="38" width="4" height="20" fill={QUIME_PALETTE.neon[2]} />
          </>
        )}

        {tileType === 'arcade' && (
          <>
            {[40, 60, 86, 106].map((x) => (
              <g key={x}>
                <rect x={x} y="34" width="13" height="22" fill={QUIME_PALETTE.night[1]} stroke={theme.accent} strokeWidth="1" />
                <rect x={x + 2} y="37" width="9" height="6" fill={theme.accent} fillOpacity="0.45" />
              </g>
            ))}
          </>
        )}

        {isVent && (
          <>
            <rect x="32" y="20" width="96" height="40" fill={QUIME_PALETTE.stone[0]} stroke={QUIME_PALETTE.stone[2]} strokeWidth="2" />
            {[44, 62, 80, 98, 116].map((x) => (
              <rect key={x} x={x} y="20" width="2" height="40" fill={QUIME_PALETTE.stone[1]} />
            ))}
            {ventClosed && (
              <rect x="32" y="20" width="96" height="40" fill={QUIME_PALETTE.uiSurface} fillOpacity="0.9" />
            )}
          </>
        )}
      </svg>

      {/* Theme Color Wash */}
      <div className="absolute inset-0 pointer-events-none" style={{ backgroundColor: theme.camTint }} />

      {/* Present Animatronics */}
      {presentAnimatronics.length > 0 ? (
        <div className="relative z-10 flex items-end justify-center gap-3 px-4">
          {presentAnimatronics.map((id) => (
            <div
              key={id}
              className="w-28 h-28 sm:w-36 sm:h-36 border-2 overflow-hidden"
              style={{
                borderColor: QUIME_PALETTE.uiBorderMid,
                backgroundColor: 'rgba(24, 20, 37, 0.72)',
              }}
            >
              <FnafAnimatronicPortrait id={id} />
            </div>
          ))}
        </div>
      ) : (
        <div className="relative z-10 text-center">
          <div className="text-[11px] font-bold uppercase tracking-widest" style={{ color: QUIME_PALETTE.uiMuted }}>
            {isVent && ventClosed
              ? 'COMPORTA DO DUTO FECHADA'
              : hasMusicBox
                ? `CAIXA DE MÚSICA: ${Math.round(musicBoxPercent)}%`
                : 'NENHUM MOVIMENTO DETECTADO'}
          </div>
        </div>
      )}

      {/* Pixel Scanlines Overlay */}
      <div
        className="absolute inset-0 pointer-events-none opacity-25"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(244,236,216,0.12) 0px, rgba(244,236,216,0.12) 2px, transparent 2px, transparent 4px)',
        }}
      />
    </div>
  );
};
