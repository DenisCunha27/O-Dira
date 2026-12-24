import { memo } from 'react';

export type ThematicBackgroundContext =
  | 'base'
  | 'biblioteca'
  | 'documentos'
  | 'worldbuilding'
  | 'personagens'
  | 'mapa_mental'
  | 'visual'
  | 'musico'
  | 'pontual';

interface ThematicBackgroundProps {
  context: ThematicBackgroundContext;
  enabled?: boolean;
  hasCustomBackground?: boolean;
}

/**
 * Pure lightweight SVG thematic background pattern renderer covering all 10
 * O-Dirã workspace contexts with zero raster assets or heavy runtime cost.
 * Positioned as Layer 2 (z-[2]) above base theme and custom background layers,
 * and strictly below workspace content (z-10).
 */
export const ThematicBackground = memo(function ThematicBackground({
  context,
  enabled = true,
  hasCustomBackground = false,
}: ThematicBackgroundProps) {
  if (!enabled) return null;

  const patternId = `odira-svg-bg-${context}`;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-[2] overflow-hidden select-none transition-opacity duration-300 ${
        hasCustomBackground
          ? 'opacity-[0.11] dark:opacity-[0.13]'
          : 'opacity-[0.07] dark:opacity-[0.085]'
      }`}
    >
      <svg className="w-full h-full text-[var(--cg-ink)]" xmlns="http://www.w3.org/2000/svg">
        <defs>
          {context === 'base' && (
            /* Base & Início: tapeçaria unificada com os 4 módulos (Visual, Literário, Músico, Pontual) */
            <pattern id={patternId} width="240" height="240" patternUnits="userSpaceOnUse">
              {/* Visual: curva bezier + nós de âncora */}
              <path d="M18 58 C34 18 66 18 82 58" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" />
              <circle cx="18" cy="58" r="2.2" fill="currentColor" />
              <circle cx="82" cy="58" r="2.2" fill="currentColor" />
              <path d="M46 34 H54 M50 30 V38" stroke="currentColor" strokeWidth="1.05" strokeLinecap="round" />

              {/* Literário: livro aberto com pautas */}
              <path d="M126 30 Q144 24 156 32 Q168 24 186 30 V66 Q168 60 156 68 Q144 60 126 66 Z" fill="none" stroke="currentColor" strokeWidth="1" strokeLinejoin="round" />
              <line x1="156" y1="32" x2="156" y2="68" stroke="currentColor" strokeWidth="0.85" />
              <path d="M133 42 H149 M133 50 H147 M163 42 H179 M163 50 H177" stroke="currentColor" strokeWidth="0.7" strokeLinecap="round" />

              {/* Músico: colcheia dupla e disco de vinil */}
              <circle cx="206" cy="116" r="18" fill="none" stroke="currentColor" strokeWidth="1" />
              <circle cx="206" cy="116" r="11" fill="none" stroke="currentColor" strokeWidth="0.6" />
              <circle cx="206" cy="116" r="3.5" fill="none" stroke="currentColor" strokeWidth="0.9" />
              <circle cx="152" cy="126" r="3.2" fill="currentColor" />
              <path d="M155.2 126 V106 L170 109.5 V122" fill="none" stroke="currentColor" strokeWidth="1.05" />
              <circle cx="166.8" cy="122" r="3.2" fill="currentColor" />

              {/* Cinemático: fotograma de película com perfurações */}
              <rect x="22" y="102" width="66" height="44" rx="3.5" fill="none" stroke="currentColor" strokeWidth="1" />
              <rect x="34" y="108" width="42" height="32" rx="1.5" fill="none" stroke="currentColor" strokeWidth="0.75" />
              <rect x="25.5" y="108" width="5" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="0.75" />
              <rect x="25.5" y="121" width="5" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="0.75" />
              <rect x="25.5" y="134" width="5" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="0.75" />
              <rect x="79.5" y="108" width="5" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="0.75" />
              <rect x="79.5" y="121" width="5" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="0.75" />
              <rect x="79.5" y="134" width="5" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="0.75" />

              {/* Pontual: relógio minimalista com ponteiros */}
              <circle cx="186" cy="188" r="20" fill="none" stroke="currentColor" strokeWidth="1" />
              <path d="M186 176 V188 L195 193" fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" />
              <circle cx="186" cy="188" r="1.6" fill="currentColor" />

              {/* Pontos sutis de constelação conectando os motivos */}
              <circle cx="106" cy="48" r="1.3" fill="currentColor" />
              <circle cx="116" cy="116" r="1.3" fill="currentColor" />
              <circle cx="212" cy="48" r="1.3" fill="currentColor" />
              <circle cx="152" cy="188" r="1.3" fill="currentColor" />
            </pattern>
          )}

          {context === 'biblioteca' && (
            /* Biblioteca: estante com arcos */
            <pattern id={patternId} width="120" height="120" patternUnits="userSpaceOnUse">
              <path
                d="M12 112 V48 A48 48 0 0 1 108 48 V112 M4 112 H116 M18 76 H102 M28 76 V54 M38 76 V50 M48 76 V56 M72 76 V52 M84 76 V58"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
            </pattern>
          )}

          {context === 'documentos' && (
            /* Documentos: folhas pautadas */
            <pattern id={patternId} width="80" height="28" patternUnits="userSpaceOnUse">
              <line x1="0" y1="27" x2="80" y2="27" stroke="currentColor" strokeWidth="0.9" />
              <line x1="16" y1="0" x2="16" y2="28" stroke="currentColor" strokeWidth="0.6" strokeDasharray="3 4" />
            </pattern>
          )}

          {context === 'worldbuilding' && (
            /* Worldbuilding: rosa dos ventos */
            <pattern id={patternId} width="160" height="160" patternUnits="userSpaceOnUse">
              <circle cx="80" cy="80" r="38" fill="none" stroke="currentColor" strokeWidth="0.9" strokeDasharray="4 4" />
              <path
                d="M80 28 L87 73 L132 80 L87 87 L80 132 L73 87 L28 80 L73 73 Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.1"
              />
              <path d="M56 56 L104 104 M104 56 L56 104" stroke="currentColor" strokeWidth="0.7" />
            </pattern>
          )}

          {context === 'personagens' && (
            /* Personagens: molduras de retrato com ornamentos de canto */
            <pattern id={patternId} width="144" height="164" patternUnits="userSpaceOnUse">
              <rect x="20" y="16" width="104" height="132" rx="14" fill="none" stroke="currentColor" strokeWidth="1.1" />
              <rect x="28" y="24" width="88" height="116" rx="9" fill="none" stroke="currentColor" strokeWidth="0.65" strokeDasharray="5 4" />
              <circle cx="72" cy="64" r="15" fill="none" stroke="currentColor" strokeWidth="1" />
              <path d="M46 112 C46 92 98 92 98 112" fill="none" stroke="currentColor" strokeWidth="1" />
              <path d="M72 34 L75 40 L72 46 L69 40 Z" fill="none" stroke="currentColor" strokeWidth="0.8" />
            </pattern>
          )}

          {context === 'visual' && (
            /* Visual: grade vetorial de ateliê com curvas bezier e retículas */
            <pattern id={patternId} width="120" height="120" patternUnits="userSpaceOnUse">
              <path d="M120 0 H0 V120" fill="none" stroke="currentColor" strokeWidth="0.9" />
              <path d="M30 0 V120 M60 0 V120 M90 0 V120 M0 30 H120 M0 60 H120 M0 90 H120" fill="none" stroke="currentColor" strokeWidth="0.4" />
              <path d="M24 88 C42 36 78 36 96 88" fill="none" stroke="currentColor" strokeWidth="0.85" strokeDasharray="3 3" />
              <circle cx="24" cy="88" r="2.2" fill="currentColor" />
              <circle cx="96" cy="88" r="2.2" fill="currentColor" />
              <path d="M56 60 H64 M60 56 V64" stroke="currentColor" strokeWidth="1.2" />
            </pattern>
          )}

          {context === 'musico' && (
            /* Músico: pautas musicais e vinil */
            <pattern id={patternId} width="180" height="120" patternUnits="userSpaceOnUse">
              <path
                d="M0 24 H180 M0 32 H180 M0 40 H180 M0 48 H180 M0 56 H180"
                fill="none"
                stroke="currentColor"
                strokeWidth="0.7"
              />
              <circle cx="134" cy="86" r="24" fill="none" stroke="currentColor" strokeWidth="1.1" />
              <circle cx="134" cy="86" r="15" fill="none" stroke="currentColor" strokeWidth="0.6" />
              <circle cx="134" cy="86" r="5" fill="none" stroke="currentColor" strokeWidth="1" />
              <circle cx="46" cy="40" r="4.5" fill="currentColor" />
              <path d="M50.5 40 V16 L66 20 V36" fill="none" stroke="currentColor" strokeWidth="1.2" />
              <circle cx="61.5" cy="36" r="4.5" fill="currentColor" />
            </pattern>
          )}

          {context === 'mapa_mental' && (
            /* Mapa Mental: nós conectados em constelação */
            <pattern id={patternId} width="144" height="144" patternUnits="userSpaceOnUse">
              <circle cx="32" cy="36" r="6" fill="none" stroke="currentColor" strokeWidth="1.2" />
              <circle cx="104" cy="28" r="5" fill="none" stroke="currentColor" strokeWidth="1.1" />
              <circle cx="72" cy="84" r="8" fill="none" stroke="currentColor" strokeWidth="1.3" />
              <circle cx="28" cy="116" r="4.5" fill="none" stroke="currentColor" strokeWidth="1" />
              <circle cx="118" cy="112" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.1" />
              <path d="M38 40 L65 78 M99 32 L78 77 M65 89 L32 113 M79 88 L113 108" stroke="currentColor" strokeWidth="0.9" strokeDasharray="3 3" />
            </pattern>
          )}

          {context === 'pontual' && (
            /* Pontual: grade pontilhada/relógio */
            <pattern id={patternId} width="128" height="128" patternUnits="userSpaceOnUse">
              <circle cx="16" cy="16" r="1.4" fill="currentColor" />
              <circle cx="48" cy="16" r="1.4" fill="currentColor" />
              <circle cx="80" cy="16" r="1.4" fill="currentColor" />
              <circle cx="112" cy="16" r="1.4" fill="currentColor" />
              <circle cx="16" cy="48" r="1.4" fill="currentColor" />
              <circle cx="16" cy="80" r="1.4" fill="currentColor" />
              <circle cx="16" cy="112" r="1.4" fill="currentColor" />
              <circle cx="80" cy="80" r="26" fill="none" stroke="currentColor" strokeWidth="1.1" />
              <path d="M80 64 V80 L92 86" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
            </pattern>
          )}
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>
    </div>
  );
});
