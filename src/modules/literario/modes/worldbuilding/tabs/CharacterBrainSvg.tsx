import { useState } from 'react';
import { Brain } from 'lucide-react';
import type { CharacterBrainRegionData } from '../../../../../core/types/vault';

export type BrainRegionId =
  | 'prefrontal'
  | 'parietal'
  | 'temporal'
  | 'limbic'
  | 'hippocampus'
  | 'cerebellum';

export interface BrainRegionMeta {
  id: BrainRegionId;
  label: string;
  anatomy: string;
  role: string;
  color: string;
  placeholders: {
    summary: string;
    traits: string;
    triggers: string;
    notes: string;
  };
}

export const BRAIN_REGIONS: BrainRegionMeta[] = [
  {
    id: 'prefrontal',
    label: 'Córtex Pré-Frontal',
    anatomy: 'Região anterior / frontal',
    role: 'Planejamento, decisões lógicas, autocontrole e moralidade',
    color: '#3B82F6',
    placeholders: {
      summary: 'Como toma decisões sob pressão e qual seu código moral...',
      traits: 'Ex.: Calculista, disciplinada, hesita antes de confiar',
      triggers: 'Dilemas éticos ou quebra de promessas',
      notes: 'Contradições entre razão e impulso...',
    },
  },
  {
    id: 'parietal',
    label: 'Lobo Parietal',
    anatomy: 'Região superior-posterior',
    role: 'Percepção sensorial, orientação espacial e hábitos',
    color: '#06B6D4',
    placeholders: {
      summary: 'Como lê o ambiente, estímulos táteis e espaço ao redor...',
      traits: 'Ex.: Hipervigilante, nota saídas e rotas de fuga',
      triggers: 'Espaços fechados, multidões ou silêncio absoluto',
      notes: 'Manias sensoriais e percepção corporal...',
    },
  },
  {
    id: 'temporal',
    label: 'Lobo Temporal',
    anatomy: 'Região lateral inferior',
    role: 'Linguagem, tom de voz, audição e leitura social',
    color: '#8B5CF6',
    placeholders: {
      summary: 'Estilo de fala, escuta e interpretação das intenções alheias...',
      traits: 'Ex.: Sarcástica, vocabulário técnico, voz baixa',
      triggers: 'Mentiras óbvias, gritos ou certos sotaques',
      notes: 'Idiomas, gírias e tiques verbais...',
    },
  },
  {
    id: 'limbic',
    label: 'Sistema Límbico / Amígdala',
    anatomy: 'Núcleo central emocional',
    role: 'Emoções intensas, medos, desejos e instinto de luta/fuga',
    color: '#EC4899',
    placeholders: {
      summary: 'Núcleo emocional, medos profundos e reações instintivas...',
      traits: 'Ex.: Lealdade feroz, raiva contida, medo de abandono',
      triggers: 'Ameaças a quem ama ou traição',
      notes: 'Como reage quando perde o controle emocional...',
    },
  },
  {
    id: 'hippocampus',
    label: 'Hipocampo',
    anatomy: 'Curva interna profunda',
    role: 'Memórias formativas, traumas e consolidação de vivências',
    color: '#F59E0B',
    placeholders: {
      summary: 'Lembranças-chave que moldaram quem a personagem é hoje...',
      traits: 'Ex.: Memória fotográfica para rostos, esquece datas',
      triggers: 'Cheiros, músicas ou objetos do passado',
      notes: 'Traumas reprimidos ou memórias falsas...',
    },
  },
  {
    id: 'cerebellum',
    label: 'Cerebelo',
    anatomy: 'Região posterior inferior',
    role: 'Coordenação motora, equilíbrio, reflexos e postura',
    color: '#10B981',
    placeholders: {
      summary: 'Linguagem corporal, postura, reflexos e memória muscular...',
      traits: 'Ex.: Passos silenciosos, postura rígida de guarda',
      triggers: 'Emboscadas ou perda súbita de equilíbrio',
      notes: 'Tiques físicos, gestos involuntários e reflexos...',
    },
  },
];

const REGION_PATHS: Record<BrainRegionId, string> = {
  prefrontal:
    'M 64 148 C 46 142 40 116 50 92 C 60 66 86 50 120 46 L 132 108 C 110 116 92 132 82 150 Z',
  parietal:
    'M 120 46 C 162 40 208 50 236 78 C 244 88 248 102 248 118 L 194 114 L 132 108 Z',
  temporal:
    'M 82 150 C 98 134 116 124 142 122 L 204 124 C 216 146 204 170 176 172 C 138 174 102 168 82 150 Z',
  limbic:
    'M 128 102 C 148 88 182 90 194 108 C 198 118 186 128 164 128 C 140 128 122 116 128 102 Z',
  hippocampus:
    'M 134 134 C 154 126 184 128 194 142 C 186 154 156 158 132 148 Z',
  cerebellum:
    'M 184 166 C 210 156 244 158 254 176 C 260 194 236 212 204 208 C 186 204 178 182 184 166 Z',
};

export function CharacterBrainSvg({
  selectedRegion,
  onSelectRegion,
  brainData,
}: {
  selectedRegion: BrainRegionId | null;
  onSelectRegion: (region: BrainRegionId) => void;
  brainData?: Record<string, CharacterBrainRegionData>;
}) {
  const [hovered, setHovered] = useState<BrainRegionId | null>(null);
  const [brainHovered, setBrainHovered] = useState(false);
  const showDivisions = brainHovered || Boolean(hovered) || Boolean(selectedRegion);
  const activeMeta =
    BRAIN_REGIONS.find((r) => r.id === (hovered || selectedRegion)) || null;

  return (
    <div className="wb-surface-card rounded-2xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Brain className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            Mapa Cerebral Psicológico
          </span>
        </div>
        <span className="text-[11px] text-[var(--text-secondary)]">
          Passe o mouse para identificar · Clique para editar
        </span>
      </div>

      {/* Hover / Selected Live Anatomy Banner */}
      <div className="min-h-[44px] rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-app)]/70 px-3 py-2 flex items-center justify-between gap-3">
        {activeMeta ? (
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: activeMeta.color }}
              />
              <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                {activeMeta.label}
              </span>
              <span className="text-[10px] text-[var(--text-secondary)] hidden sm:inline">
                ({activeMeta.anatomy})
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
              {activeMeta.role}
            </p>
          </div>
        ) : (
          <p className="text-[11px] text-[var(--text-secondary)]">
            Selecione uma região anatômica do cérebro abaixo para explorar ou editar seus traços.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[1fr_minmax(0,210px)] gap-4 items-center">
        <div
          className="relative mx-auto w-full max-w-[440px]"
          onMouseEnter={() => setBrainHovered(true)}
          onMouseLeave={() => {
            setBrainHovered(false);
            setHovered(null);
          }}
        >
          <svg
            viewBox="0 0 300 235"
            role="img"
            aria-label="Diagrama anatômico interativo do cérebro humano"
            className="w-full h-auto select-none"
          >
            {/* Brainstem subtle base */}
            <path
              d="M 162 172 L 158 220 L 182 222 L 188 176 Z"
              fill="var(--bg-surface-elevated)"
              stroke="var(--wb-border-hairline)"
              strokeWidth="1.5"
            />
            {/* Outer brain silhouette */}
            <path
              d="M 64 148 C 44 142 38 114 48 90 C 60 62 88 46 120 44 C 164 38 212 48 240 78 C 254 94 256 122 244 142 C 258 156 262 184 246 202 C 228 216 198 212 182 198 L 178 172 C 138 176 96 170 64 148 Z"
              fill="var(--bg-app)"
              stroke="var(--wb-border-hairline)"
              strokeWidth="2"
            />
            {/* Subtle sulci decorative lines */}
            <g
              stroke="var(--wb-border-hairline)"
              strokeWidth="1"
              fill="none"
              opacity="0.45"
              pointerEvents="none"
            >
              <path d="M 76 94 Q 96 86 112 96" />
              <path d="M 148 64 Q 176 70 198 64" />
              <path d="M 116 142 Q 142 150 168 144" />
              <path d="M 204 182 Q 226 182 240 176" />
            </g>

            {/* Interactive Anatomical Regions */}
            {BRAIN_REGIONS.map((region) => {
              const isSelected = selectedRegion === region.id;
              const isHovered = hovered === region.id;
              const hasContent = Boolean(
                brainData?.[region.id]?.summary?.trim() ||
                  brainData?.[region.id]?.traits?.trim() ||
                  brainData?.[region.id]?.triggers?.trim() ||
                  brainData?.[region.id]?.notes?.trim()
              );
              const fillOpacity = isSelected
                ? 0.56
                : isHovered
                  ? 0.45
                  : showDivisions
                    ? hasContent
                      ? 0.26
                      : 0.16
                    : 0.04;

              return (
                <path
                  key={region.id}
                  d={REGION_PATHS[region.id]}
                  fill={region.color}
                  fillOpacity={fillOpacity}
                  stroke={
                    isSelected || isHovered
                      ? region.color
                      : showDivisions
                        ? 'var(--wb-border-hairline)'
                        : 'transparent'
                  }
                  strokeWidth={isSelected ? 2.4 : isHovered ? 2 : 1.2}
                  className="cursor-pointer transition-all duration-150 focus:outline-none"
                  tabIndex={0}
                  role="button"
                  aria-label={`${region.label}: ${region.role}`}
                  aria-pressed={isSelected}
                  onMouseEnter={() => setHovered(region.id)}
                  onMouseLeave={() => setHovered((prev) => (prev === region.id ? null : prev))}
                  onFocus={() => setHovered(region.id)}
                  onBlur={() => setHovered((prev) => (prev === region.id ? null : prev))}
                  onClick={() => onSelectRegion(region.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectRegion(region.id);
                    }
                  }}
                />
              );
            })}
          </svg>
        </div>

        {/* Quick Region Legend Chips (compact relative to large brain) */}
        <div className="grid grid-cols-2 md:grid-cols-1 gap-1">
          {BRAIN_REGIONS.map((region) => {
            const isSelected = selectedRegion === region.id;
            const hasContent = Boolean(
              brainData?.[region.id]?.summary?.trim() ||
                brainData?.[region.id]?.traits?.trim() ||
                brainData?.[region.id]?.triggers?.trim() ||
                brainData?.[region.id]?.notes?.trim()
            );
            return (
              <button
                key={region.id}
                type="button"
                onMouseEnter={() => setHovered(region.id)}
                onMouseLeave={() => setHovered((prev) => (prev === region.id ? null : prev))}
                onClick={() => onSelectRegion(region.id)}
                className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--wb-accent-soft)] border-[var(--wb-accent-ring)] text-[var(--text-primary)]'
                    : 'bg-[var(--bg-app)]/50 border-[var(--wb-border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--wb-accent-ring)]/60'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: region.color }}
                />
                <span className="text-[10px] font-medium truncate flex-1">{region.label}</span>
                {hasContent && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] shrink-0"
                    aria-label="Região preenchida"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
