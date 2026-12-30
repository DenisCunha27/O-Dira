import { useState } from 'react';
import { User } from 'lucide-react';
import type { CharacterAvatar, CharacterBodyDetails } from '../../../../../core/types/vault';
import { AvatarSvg } from '../../../../visual/modes/novo/tabs/avatar/AvatarSvg';

export type BodyRegionId = 'general' | 'head' | 'torso' | 'arm' | 'legs';

export interface BodyRegionMeta {
  id: BodyRegionId;
  label: string;
  description: string;
}

export const BODY_REGIONS: BodyRegionMeta[] = [
  { id: 'general', label: 'Geral / Corpo', description: 'Pele, membros, cicatrizes, pelos, acessórios' },
  { id: 'head', label: 'Cabeça', description: 'Cabelo, olhos, boca, nariz, orelhas, piercings' },
  { id: 'torso', label: 'Torso', description: 'Roupas, seios, fisionomia, peso, altura' },
  { id: 'arm', label: 'Braços & Mãos', description: 'Unhas, dedos, mão dominante, cicatrizes' },
  { id: 'legs', label: 'Pernas & Base', description: 'Sapatos, calças, roupa íntima, órgão genital' },
];

export function CharacterBodyMap({
  linkedAvatar,
  characterName,
  bodyDetails,
  selectedRegion,
  onSelectRegion,
}: {
  linkedAvatar?: CharacterAvatar | null;
  characterName: string;
  bodyDetails?: CharacterBodyDetails;
  selectedRegion: BodyRegionId | null;
  onSelectRegion: (region: BodyRegionId) => void;
}) {
  const [hovered, setHovered] = useState<BodyRegionId | null>(null);
  const syncSkin = bodyDetails?.general?.syncSkinWithStudio !== false;
  const customSkin = bodyDetails?.general?.skinColor;

  const effectiveAvatarConfig = linkedAvatar
    ? {
        ...linkedAvatar.config,
        skinColor: !syncSkin && customSkin ? customSkin : linkedAvatar.config.skinColor,
      }
    : null;

  const activeMeta =
    BODY_REGIONS.find((r) => r.id === (hovered || selectedRegion)) || BODY_REGIONS[0];

  return (
    <div className="wb-surface-card rounded-2xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <User className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            Anatomia & Corpo Clicável
          </span>
        </div>
        <span className="text-[11px] text-[var(--text-secondary)]">
          {linkedAvatar ? `Boneco: ${linkedAvatar.name}` : 'Boneco em branco (sem estúdio)'}
        </span>
      </div>

      {/* Region quick selector pills */}
      <div className="flex flex-wrap gap-1.5">
        {BODY_REGIONS.map((reg) => {
          const isSel = selectedRegion === reg.id;
          return (
            <button
              key={reg.id}
              type="button"
              onClick={() => onSelectRegion(reg.id)}
              onMouseEnter={() => setHovered(reg.id)}
              onMouseLeave={() => setHovered(null)}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium border transition-colors cursor-pointer ${
                isSel
                  ? 'bg-[var(--wb-accent-soft)] border-[var(--wb-accent-ring)] text-[var(--accent-primary)]'
                  : 'bg-[var(--bg-app)]/60 border-[var(--wb-border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {reg.label}
            </button>
          );
        })}
      </div>

      <div className="rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-app)]/60 px-3 py-2 text-[11px] text-[var(--text-secondary)]">
        <strong className="text-[var(--text-primary)]">{activeMeta.label}:</strong>{' '}
        {activeMeta.description}
      </div>

      {/* Interactive Mannequin with Region Hit-Zones */}
      <div className="relative mx-auto w-full max-w-[240px] aspect-[3/4] rounded-2xl border border-[var(--wb-border-hairline)] bg-[var(--bg-app)] overflow-hidden flex items-center justify-center">
        {effectiveAvatarConfig ? (
          <AvatarSvg
            config={effectiveAvatarConfig}
            name={characterName}
            className="w-full h-full pointer-events-none"
          />
        ) : (
          /* Blank mannequin without face, clothes, or skin color */
          <svg
            viewBox="0 0 180 260"
            className="w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            {/* Head */}
            <circle
              cx="90"
              cy="48"
              r="24"
              fill="var(--bg-surface-elevated)"
              stroke="var(--wb-border-hairline)"
              strokeWidth="2"
            />
            {/* Neck */}
            <rect
              x="81"
              y="71"
              width="18"
              height="14"
              rx="6"
              fill="var(--bg-surface-elevated)"
              stroke="var(--wb-border-hairline)"
              strokeWidth="1.5"
            />
            {/* Torso */}
            <path
              d="M 60 88 C 60 82 120 82 120 88 L 114 156 C 114 162 66 162 66 156 Z"
              fill="var(--bg-surface-elevated)"
              stroke="var(--wb-border-hairline)"
              strokeWidth="2"
            />
            {/* Left Arm */}
            <path
              d="M 58 88 L 36 146 C 34 152 44 156 48 150 L 62 104 Z"
              fill="var(--bg-surface-elevated)"
              stroke="var(--wb-border-hairline)"
              strokeWidth="1.8"
            />
            {/* Right Arm */}
            <path
              d="M 122 88 L 144 146 C 146 152 136 156 132 150 L 118 104 Z"
              fill="var(--bg-surface-elevated)"
              stroke="var(--wb-border-hairline)"
              strokeWidth="1.8"
            />
            {/* Legs */}
            <path
              d="M 68 158 L 62 242 C 62 248 76 248 78 242 L 86 172 L 94 172 L 102 242 C 104 248 118 248 118 242 L 112 158 Z"
              fill="var(--bg-surface-elevated)"
              stroke="var(--wb-border-hairline)"
              strokeWidth="2"
            />
          </svg>
        )}

        {/* Clickable SVG Hit-Zones Overlay */}
        <svg
          viewBox="0 0 180 260"
          className="absolute inset-0 w-full h-full"
          role="img"
          aria-label="Regiões clicáveis do corpo da personagem"
        >
          {/* Head */}
          <ellipse
            cx="90"
            cy="48"
            rx="32"
            ry="32"
            fill={selectedRegion === 'head' || hovered === 'head' ? 'var(--accent-primary)' : 'transparent'}
            fillOpacity={selectedRegion === 'head' ? 0.22 : hovered === 'head' ? 0.14 : 0}
            stroke={selectedRegion === 'head' || hovered === 'head' ? 'var(--accent-primary)' : 'transparent'}
            strokeWidth="1.8"
            strokeDasharray="4 3"
            className="cursor-pointer transition-all"
            role="button"
            tabIndex={0}
            aria-label="Editar região: Cabeça"
            onMouseEnter={() => setHovered('head')}
            onMouseLeave={() => setHovered(null)}
            onClick={() => onSelectRegion('head')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectRegion('head');
              }
            }}
          />
          {/* Torso */}
          <rect
            x="62"
            y="84"
            width="56"
            height="74"
            rx="10"
            fill={selectedRegion === 'torso' || hovered === 'torso' ? 'var(--accent-primary)' : 'transparent'}
            fillOpacity={selectedRegion === 'torso' ? 0.22 : hovered === 'torso' ? 0.14 : 0}
            stroke={selectedRegion === 'torso' || hovered === 'torso' ? 'var(--accent-primary)' : 'transparent'}
            strokeWidth="1.8"
            strokeDasharray="4 3"
            className="cursor-pointer transition-all"
            role="button"
            tabIndex={0}
            aria-label="Editar região: Torso"
            onMouseEnter={() => setHovered('torso')}
            onMouseLeave={() => setHovered(null)}
            onClick={() => onSelectRegion('torso')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectRegion('torso');
              }
            }}
          />
          {/* Left & Right Arms */}
          <g
            className="cursor-pointer"
            role="button"
            tabIndex={0}
            aria-label="Editar região: Braços e Mãos"
            onMouseEnter={() => setHovered('arm')}
            onMouseLeave={() => setHovered(null)}
            onClick={() => onSelectRegion('arm')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectRegion('arm');
              }
            }}
          >
            <rect
              x="26"
              y="84"
              width="34"
              height="74"
              rx="10"
              fill={selectedRegion === 'arm' || hovered === 'arm' ? 'var(--accent-primary)' : 'transparent'}
              fillOpacity={selectedRegion === 'arm' ? 0.22 : hovered === 'arm' ? 0.14 : 0}
              stroke={selectedRegion === 'arm' || hovered === 'arm' ? 'var(--accent-primary)' : 'transparent'}
              strokeWidth="1.8"
              strokeDasharray="4 3"
            />
            <rect
              x="120"
              y="84"
              width="34"
              height="74"
              rx="10"
              fill={selectedRegion === 'arm' || hovered === 'arm' ? 'var(--accent-primary)' : 'transparent'}
              fillOpacity={selectedRegion === 'arm' ? 0.22 : hovered === 'arm' ? 0.14 : 0}
              stroke={selectedRegion === 'arm' || hovered === 'arm' ? 'var(--accent-primary)' : 'transparent'}
              strokeWidth="1.8"
              strokeDasharray="4 3"
            />
          </g>
          {/* Legs / Lower Body */}
          <rect
            x="56"
            y="160"
            width="68"
            height="92"
            rx="12"
            fill={selectedRegion === 'legs' || hovered === 'legs' ? 'var(--accent-primary)' : 'transparent'}
            fillOpacity={selectedRegion === 'legs' ? 0.22 : hovered === 'legs' ? 0.14 : 0}
            stroke={selectedRegion === 'legs' || hovered === 'legs' ? 'var(--accent-primary)' : 'transparent'}
            strokeWidth="1.8"
            strokeDasharray="4 3"
            className="cursor-pointer transition-all"
            role="button"
            tabIndex={0}
            aria-label="Editar região: Pernas e Base"
            onMouseEnter={() => setHovered('legs')}
            onMouseLeave={() => setHovered(null)}
            onClick={() => onSelectRegion('legs')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectRegion('legs');
              }
            }}
          />
        </svg>
      </div>
    </div>
  );
}
