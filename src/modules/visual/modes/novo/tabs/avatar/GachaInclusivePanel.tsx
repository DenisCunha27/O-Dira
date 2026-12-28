/**
 * GachaInclusivePanel — Modular, compact UI control blocks for body diversity,
 * afro/curly hair library, inclusive facial details, accessibility gear, and expanded fantasy packs.
 * Strict TypeScript (zero any), zero native title attributes, semantic --cg-* tokens.
 */

import type { CSSProperties } from 'react';
import {
  Accessibility,
  Check,
  Ear,
  Eye,
  HeartHandshake,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type {
  GachaAdjustableSlotId,
  GachaBlushCalibration,
  GachaBodyType,
  GachaBustContour,
  GachaExtraCapeId,
  GachaExtraTailId,
  GachaExtraWingsId,
  GachaFangsStyle,
  GachaHearingAidSide,
  GachaInclusiveConfig,
  GachaMobilityAidStyle,
  GachaPartAdjustment,
  GachaProsthesisConfig,
  GachaProsthesisStyle,
  GachaVitiligoPattern,
  GachaWheelchairStyle,
} from '../../../../../../shared/utils/gachaNebulaTypes';
import { getSlotAdjustment } from '../../../../../../shared/utils/gachaDirectEdit';
import { AccessibleTooltip } from '../../../../../../shared/ui';
import { GachaAdjustPanel } from './GachaAdjustPanel';

export interface GachaInclusiveSlotAdjustBridge {
  adjustments: Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>>;
  hiddenSlots?: Partial<Record<GachaAdjustableSlotId, boolean>>;
  onChange: (slot: GachaAdjustableSlotId, next: GachaPartAdjustment) => void;
  onToggleHidden: (slot: GachaAdjustableSlotId) => void;
  onReset: (slot: GachaAdjustableSlotId) => void;
}

function renderSlotAdjust(
  bridge: GachaInclusiveSlotAdjustBridge | undefined,
  slotId: GachaAdjustableSlotId,
  slotLabel: string
) {
  if (!bridge) return null;
  return (
    <GachaAdjustPanel
      slotId={slotId}
      slotLabel={slotLabel}
      adjustment={getSlotAdjustment(bridge.adjustments, slotId)}
      hidden={Boolean(bridge.hiddenSlots?.[slotId])}
      onChange={(adj) => bridge.onChange(slotId, adj)}
      onToggleHidden={() => bridge.onToggleHidden(slotId)}
      onReset={() => bridge.onReset(slotId)}
    />
  );
}

/* ── Shared compact helpers ─────────────────────────────────────────────────── */

function sliderStyle(value: number, min: number, max: number): CSSProperties {
  const pct = max > min ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0;
  return { ['--slider-progress' as string]: `${pct}%` };
}

interface PillOption<T extends string> {
  id: T;
  label: string;
  hint?: string;
  swatch?: string;
}

function PillGroup<T extends string>({
  ariaLabel,
  options,
  value,
  onChange,
  columns,
}: {
  ariaLabel: string;
  options: ReadonlyArray<PillOption<T>>;
  value: T;
  onChange: (next: T) => void;
  columns?: 2 | 3 | 4 | 'wrap';
}) {
  const layoutClass =
    columns === 2
      ? 'grid grid-cols-2 gap-1.5'
      : columns === 3
        ? 'grid grid-cols-3 gap-1'
        : columns === 4
          ? 'grid grid-cols-2 sm:grid-cols-4 gap-1'
          : 'flex flex-wrap gap-1';

  return (
    <div role="radiogroup" aria-label={ariaLabel} className={layoutClass}>
      {options.map((opt) => {
        const active = value === opt.id;
        const btn = (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.id)}
            className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 min-h-[28px] rounded-lg border text-[11px] font-medium leading-tight text-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
            style={{
              backgroundColor: active ? 'var(--cg-accent-soft)' : 'var(--cg-surface-soft)',
              borderColor: active ? 'var(--cg-accent)' : 'var(--cg-border)',
              color: active ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
            }}
          >
            {opt.swatch ? (
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/20"
                style={{ backgroundColor: opt.swatch }}
              />
            ) : null}
            <span className="truncate">{opt.label}</span>
            {active && columns === 2 ? (
              <Check className="w-3 h-3 shrink-0 ml-auto" aria-hidden="true" />
            ) : null}
          </button>
        );
        return opt.hint ? (
          <AccessibleTooltip key={opt.id} content={opt.hint} side="top">
            {btn}
          </AccessibleTooltip>
        ) : (
          btn
        );
      })}
    </div>
  );
}

function ColorSwatchRow({
  label,
  swatches,
  value,
  onChange,
  allowCustom = true,
}: {
  label: string;
  swatches: ReadonlyArray<{ hex: string; name: string }>;
  value: string;
  onChange: (hex: string) => void;
  allowCustom?: boolean;
}) {
  const normalized = value.toLowerCase();
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[10px] font-medium text-[var(--cg-ink-muted)] mr-0.5">{label}</span>
      {swatches.map((swatch) => {
        const active = normalized === swatch.hex.toLowerCase();
        return (
          <AccessibleTooltip key={swatch.hex} content={swatch.name} side="top">
            <button
              type="button"
              onClick={() => onChange(swatch.hex)}
              aria-label={`${label}: ${swatch.name}`}
              aria-pressed={active}
              className="w-5 h-5 rounded-full border cursor-pointer transition-transform duration-150 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
              style={{
                backgroundColor: swatch.hex,
                borderColor: active ? 'var(--cg-accent)' : 'var(--cg-border)',
                boxShadow: active ? '0 0 0 2px var(--cg-accent)' : undefined,
              }}
            />
          </AccessibleTooltip>
        );
      })}
      {allowCustom ? (
        <AccessibleTooltip content={`Escolher cor personalizada (${label})`} side="top">
          <label className="relative w-5 h-5 rounded-full border border-[var(--cg-border)] overflow-hidden cursor-pointer inline-flex items-center justify-center shrink-0">
            <input
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#64748b'}
              onChange={(e) => onChange(e.target.value)}
              aria-label={`Cor personalizada para ${label}`}
              className="absolute inset-0 w-8 h-8 -translate-x-1 -translate-y-1 cursor-pointer opacity-0"
            />
            <span
              aria-hidden="true"
              className="w-full h-full"
              style={{
                background:
                  'conic-gradient(#f43f5e, #f59e0b, #10b981, #38bdf8, #a855f7, #f43f5e)',
              }}
            />
          </label>
        </AccessibleTooltip>
      ) : null}
    </div>
  );
}

function SectionLabel({ text }: { text: string }) {
  return (
    <div className="text-[11px] font-semibold text-[var(--cg-ink)] tracking-tight">{text}</div>
  );
}

/* ── 1. Body Diversity & Continuous Joints ─────────────────────────────────── */

const BODY_TYPE_OPTIONS: ReadonlyArray<PillOption<GachaBodyType>> = [
  { id: 'esguio', label: 'Esguio' },
  { id: 'medio', label: 'Médio' },
  { id: 'curvilineo', label: 'Curvilíneo' },
  { id: 'plus_size', label: 'Plus Size' },
  { id: 'atletico', label: 'Atlético' },
];

const BUST_CONTOUR_OPTIONS: ReadonlyArray<PillOption<GachaBustContour>> = [
  { id: 'nenhum', label: 'Nenhum' },
  { id: 'suave', label: 'Suave' },
  { id: 'medio', label: 'Médio' },
  { id: 'acentuado', label: 'Acentuado' },
];

export interface GachaBodyDiversityControlsProps {
  inclusive: GachaInclusiveConfig;
  onPatchInclusive: (patch: Partial<GachaInclusiveConfig>) => void;
  slotAdjust?: GachaInclusiveSlotAdjustBridge;
}

export function GachaBodyDiversityControls({
  inclusive,
  onPatchInclusive,
  slotAdjust,
}: GachaBodyDiversityControlsProps) {
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <SectionLabel text="Tipo Corporal Anatômico" />
        <PillGroup
          ariaLabel="Tipo corporal anatômico"
          options={BODY_TYPE_OPTIONS}
          value={inclusive.bodyType}
          onChange={(bodyType) => onPatchInclusive({ bodyType })}
          columns="wrap"
        />
      </div>

      <div className="space-y-1.5">
        <SectionLabel text="Contorno do Busto" />
        <PillGroup
          ariaLabel="Contorno do busto desacoplado"
          options={BUST_CONTOUR_OPTIONS}
          value={inclusive.bustContour}
          onChange={(bustContour) => onPatchInclusive({ bustContour })}
          columns={4}
        />
        {inclusive.bustContour !== 'nenhum' || inclusive.bodyType !== 'medio'
          ? renderSlotAdjust(slotAdjust, 'bustContour', 'Contorno de Busto')
          : null}
      </div>

      {slotAdjust ? (
        <div className="space-y-1.5">
          <SectionLabel text="Tronco Dividido (Ajuste Fino)" />
          {renderSlotAdjust(slotAdjust, 'torsoSkin', 'Torso Superior')}
          {renderSlotAdjust(slotAdjust, 'torsoLowerSkin', 'Torso Inferior / Cintura')}
        </div>
      ) : null}
    </div>
  );
}

/* ── 2. Inclusive Face Details ─────────────────────────────────────────────── */

const BLUSH_CALIBRATION_OPTIONS: ReadonlyArray<PillOption<GachaBlushCalibration>> = [
  { id: 'padrao', label: 'Padrão', swatch: '#F48CA0' },
  { id: 'pele_escura_quente', label: 'Quente', swatch: '#D95D39' },
  { id: 'pele_escura_vinho', label: 'Vinho/Berry', swatch: '#8E2949' },
  { id: 'terracota', label: 'Terracota', swatch: '#B55239' },
];

const FANGS_OPTIONS: ReadonlyArray<PillOption<GachaFangsStyle>> = [
  { id: 'nenhum', label: 'Off' },
  { id: 'pequenas', label: 'Pequenas' },
  { id: 'vampiro', label: 'Vampiro' },
];

const BRACES_SWATCHES: ReadonlyArray<{ hex: string; name: string }> = [
  { hex: '#38BDF8', name: 'Azul Celeste' },
  { hex: '#F472B6', name: 'Rosa' },
  { hex: '#A855F7', name: 'Roxo' },
  { hex: '#10B981', name: 'Esmeralda' },
  { hex: '#E2E8F0', name: 'Prata' },
  { hex: '#F59E0B', name: 'Dourado' },
];

const VITILIGO_OPTIONS: ReadonlyArray<PillOption<GachaVitiligoPattern>> = [
  { id: 'nenhum', label: 'Off' },
  { id: 'rosto', label: 'Rosto' },
  { id: 'corpo', label: 'Corpo' },
  { id: 'rosto_e_corpo', label: 'Ambos' },
  { id: 'assimetrico', label: 'Assimétrico' },
];

const VITILIGO_SWATCHES: ReadonlyArray<{ hex: string; name: string }> = [
  { hex: '#FFF3EB', name: 'Marfim Suave' },
  { hex: '#FCE4D6', name: 'Pêssego Claro' },
  { hex: '#F7D8C4', name: 'Bege Claro' },
  { hex: '#FFF9F5', name: 'Porcelana' },
];

export interface GachaFaceInclusiveDetailsProps {
  inclusive: GachaInclusiveConfig;
  onPatchInclusive: (patch: Partial<GachaInclusiveConfig>) => void;
  slotAdjust?: GachaInclusiveSlotAdjustBridge;
}

export function GachaFaceInclusiveDetails({
  inclusive,
  onPatchInclusive,
  slotAdjust,
}: GachaFaceInclusiveDetailsProps) {
  const hasCustomPupil =
    Math.abs(inclusive.pupilScaleLeft - 1) > 0.001 ||
    Math.abs(inclusive.pupilScaleRight - 1) > 0.001;

  return (
    <div className="space-y-3.5">
      {/* Anisocoria */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--cg-ink)]">
            <Eye className="w-3.5 h-3.5 text-[var(--cg-accent)] shrink-0" aria-hidden="true" />
            <span>Anisocoria (Pupilas)</span>
          </span>
          {hasCustomPupil ? (
            <AccessibleTooltip content="Restaurar ambas pupilas para 1.00x" side="top">
              <button
                type="button"
                onClick={() => onPatchInclusive({ pupilScaleLeft: 1, pupilScaleRight: 1 })}
                aria-label="Restaurar dilatação das pupilas para padrão"
                className="inline-flex items-center gap-1 px-1.5 h-5 rounded-md border text-[10px] font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
                style={{
                  backgroundColor: 'var(--cg-surface-soft)',
                  borderColor: 'var(--cg-border)',
                  color: 'var(--cg-ink-muted)',
                }}
              >
                <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </AccessibleTooltip>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-[var(--cg-ink-muted)]">Pupila Esq.</span>
              <span
                className="font-mono text-[var(--cg-ink)]"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {inclusive.pupilScaleLeft.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              min={0.45}
              max={1.6}
              step={0.05}
              value={inclusive.pupilScaleLeft}
              onChange={(e) => onPatchInclusive({ pupilScaleLeft: Number(e.target.value) })}
              onDoubleClick={() => onPatchInclusive({ pupilScaleLeft: 1 })}
              style={sliderStyle(inclusive.pupilScaleLeft, 0.45, 1.6)}
              aria-label="Dilatação da pupila esquerda"
              className="odira-range w-full"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-[var(--cg-ink-muted)]">Pupila Dir.</span>
              <span
                className="font-mono text-[var(--cg-ink)]"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {inclusive.pupilScaleRight.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              min={0.45}
              max={1.6}
              step={0.05}
              value={inclusive.pupilScaleRight}
              onChange={(e) => onPatchInclusive({ pupilScaleRight: Number(e.target.value) })}
              onDoubleClick={() => onPatchInclusive({ pupilScaleRight: 1 })}
              style={sliderStyle(inclusive.pupilScaleRight, 0.45, 1.6)}
              aria-label="Dilatação da pupila direita"
              className="odira-range w-full"
            />
          </div>
        </div>
      </div>

      {/* Blush calibration for dark skin */}
      <div className="space-y-1.5">
        <SectionLabel text="Blush para Peles Escuras" />
        <PillGroup
          ariaLabel="Calibração de blush para peles escuras"
          options={BLUSH_CALIBRATION_OPTIONS}
          value={inclusive.blushCalibration}
          onChange={(blushCalibration) => onPatchInclusive({ blushCalibration })}
          columns={2}
        />
      </div>

      {/* Fangs */}
      <div className="space-y-1.5">
        <SectionLabel text="Presas (qualquer boca)" />
        <PillGroup
          ariaLabel="Estilo de presas"
          options={FANGS_OPTIONS}
          value={inclusive.fangs}
          onChange={(fangs) => onPatchInclusive({ fangs })}
          columns={3}
        />
      </div>

      {/* Dental braces */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <SectionLabel text="Aparelho Dentário" />
          <AccessibleTooltip
            content={inclusive.braces ? 'Desativar aparelho dentário' : 'Ativar aparelho dentário'}
            side="top"
          >
            <button
              type="button"
              role="switch"
              aria-checked={inclusive.braces}
              aria-label="Alternar aparelho dentário"
              onClick={() => onPatchInclusive({ braces: !inclusive.braces })}
              className="px-2.5 h-6 rounded-md border text-[11px] font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
              style={{
                backgroundColor: inclusive.braces
                  ? 'var(--cg-accent-soft)'
                  : 'var(--cg-surface-soft)',
                borderColor: inclusive.braces ? 'var(--cg-accent)' : 'var(--cg-border)',
                color: inclusive.braces ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
              }}
            >
              {inclusive.braces ? 'Ativo' : 'Off'}
            </button>
          </AccessibleTooltip>
        </div>

        {inclusive.braces ? (
          <ColorSwatchRow
            label="Borrachinhas"
            swatches={BRACES_SWATCHES}
            value={inclusive.bracesColor}
            onChange={(bracesColor) => onPatchInclusive({ bracesColor })}
            allowCustom={false}
          />
        ) : null}
      </div>

      {/* Vitiligo */}
      <div className="space-y-2">
        <SectionLabel text="Vitiligo" />
        <PillGroup
          ariaLabel="Padrão de vitiligo"
          options={VITILIGO_OPTIONS}
          value={inclusive.vitiligo}
          onChange={(vitiligo) => onPatchInclusive({ vitiligo })}
          columns="wrap"
        />

        {inclusive.vitiligo !== 'nenhum' ? (
          <div
            className="rounded-lg border p-2 space-y-2"
            style={{
              backgroundColor: 'var(--cg-surface-soft)',
              borderColor: 'var(--cg-border)',
            }}
          >
            <ColorSwatchRow
              label="Tom"
              swatches={VITILIGO_SWATCHES}
              value={inclusive.vitiligoColor}
              onChange={(vitiligoColor) => onPatchInclusive({ vitiligoColor })}
            />
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-[var(--cg-ink-muted)]">Opacidade</span>
                <span
                  className="font-mono text-[var(--cg-ink)]"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {Math.round(inclusive.vitiligoOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={inclusive.vitiligoOpacity}
                onChange={(e) => onPatchInclusive({ vitiligoOpacity: Number(e.target.value) })}
                style={sliderStyle(inclusive.vitiligoOpacity, 0.15, 1)}
                aria-label="Opacidade das manchas de vitiligo"
                className="odira-range w-full"
              />
            </div>
          </div>
        ) : null}
        {inclusive.fangs !== 'nenhum' ? renderSlotAdjust(slotAdjust, 'fangs', 'Presas') : null}
        {inclusive.braces ? renderSlotAdjust(slotAdjust, 'braces', 'Aparelho Dentário') : null}
        {inclusive.vitiligo === 'rosto' ||
        inclusive.vitiligo === 'rosto_e_corpo' ||
        inclusive.vitiligo === 'assimetrico'
          ? renderSlotAdjust(slotAdjust, 'vitiligoHead', 'Vitiligo (Rosto)')
          : null}
        {inclusive.vitiligo === 'corpo' ||
        inclusive.vitiligo === 'rosto_e_corpo' ||
        inclusive.vitiligo === 'assimetrico'
          ? renderSlotAdjust(slotAdjust, 'vitiligoBody', 'Vitiligo (Corpo)')
          : null}
      </div>
    </div>
  );
}

/* ── 4. Accessibility & Inclusive Accessories ──────────────────────────────── */

const WHEELCHAIR_OPTIONS: ReadonlyArray<PillOption<GachaWheelchairStyle>> = [
  { id: 'nenhum', label: 'Nenhuma' },
  { id: 'esportiva', label: 'Esportiva' },
  { id: 'classica', label: 'Clássica' },
];

const GEAR_COLOR_SWATCHES: ReadonlyArray<{ hex: string; name: string }> = [
  { hex: '#334155', name: 'Grafite' },
  { hex: '#1E293B', name: 'Preto Fosco' },
  { hex: '#2563EB', name: 'Azul Cobalto' },
  { hex: '#DC2626', name: 'Vermelho' },
  { hex: '#10B981', name: 'Esmeralda' },
  { hex: '#A855F7', name: 'Violeta' },
  { hex: '#E2E8F0', name: 'Prata' },
  { hex: '#F59E0B', name: 'Dourado' },
];

const PROSTHESIS_STYLE_OPTIONS: ReadonlyArray<PillOption<GachaProsthesisStyle>> = [
  { id: 'nenhum', label: 'Off' },
  { id: 'bionica', label: 'Biônica' },
  { id: 'esportiva_lamina', label: 'Lâmina' },
  { id: 'classica', label: 'Clássica' },
];

const PROSTHESIS_LIMBS: ReadonlyArray<{
  key: keyof Pick<GachaProsthesisConfig, 'armLeft' | 'armRight' | 'legLeft' | 'legRight'>;
  label: string;
}> = [
  { key: 'armLeft', label: 'Braço Esq.' },
  { key: 'armRight', label: 'Braço Dir.' },
  { key: 'legLeft', label: 'Perna Esq.' },
  { key: 'legRight', label: 'Perna Dir.' },
];

const PROSTHESIS_ACCENT_SWATCHES: ReadonlyArray<{ hex: string; name: string }> = [
  { hex: '#38BDF8', name: 'Ciano Neon' },
  { hex: '#F59E0B', name: 'Âmbar' },
  { hex: '#F43F5E', name: 'Carmesim' },
  { hex: '#10B981', name: 'Menta' },
  { hex: '#A855F7', name: 'Lilás' },
  { hex: '#E2E8F0', name: 'Titânio' },
];

const MOBILITY_AID_OPTIONS: ReadonlyArray<PillOption<GachaMobilityAidStyle>> = [
  { id: 'nenhum', label: 'Nenhuma' },
  { id: 'muleta_esq', label: 'Muleta Esq.' },
  { id: 'muleta_dir', label: 'Muleta Dir.' },
  { id: 'muletas_par', label: 'Par Muletas' },
  { id: 'bengala_esq', label: 'Bengala Esq.' },
  { id: 'bengala_dir', label: 'Bengala Dir.' },
];

const SIDE_OPTIONS: ReadonlyArray<PillOption<GachaHearingAidSide>> = [
  { id: 'nenhum', label: 'Off' },
  { id: 'esq', label: 'Esq.' },
  { id: 'dir', label: 'Dir.' },
  { id: 'ambos', label: 'Ambos' },
];

const RING_SWATCHES: ReadonlyArray<{ hex: string; name: string }> = [
  { hex: '#F59E0B', name: 'Ouro' },
  { hex: '#E2E8F0', name: 'Prata' },
  { hex: '#FB7185', name: 'Ouro Rosé' },
  { hex: '#38BDF8', name: 'Safira' },
  { hex: '#1E293B', name: 'Ônix' },
];

export interface GachaAccessibilityControlsProps {
  inclusive: GachaInclusiveConfig;
  onPatchInclusive: (patch: Partial<GachaInclusiveConfig>) => void;
  onApplySeatedPose?: () => void;
  slotAdjust?: GachaInclusiveSlotAdjustBridge;
}

export function GachaAccessibilityControls({
  inclusive,
  onPatchInclusive,
  onApplySeatedPose,
  slotAdjust,
}: GachaAccessibilityControlsProps) {
  const hasAnyProsthesis =
    inclusive.prosthesis.armLeft !== 'nenhum' ||
    inclusive.prosthesis.armRight !== 'nenhum' ||
    inclusive.prosthesis.legLeft !== 'nenhum' ||
    inclusive.prosthesis.legRight !== 'nenhum';

  const patchProsthesis = (partial: Partial<GachaProsthesisConfig>) => {
    onPatchInclusive({
      prosthesis: {
        ...inclusive.prosthesis,
        ...partial,
      },
    });
  };

  return (
    <div className="space-y-4">
      {/* Wheelchair */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5">
          <Accessibility className="w-3.5 h-3.5 text-[var(--cg-accent)] shrink-0" aria-hidden="true" />
          <SectionLabel text="Cadeira de Rodas" />
        </div>
        <PillGroup
          ariaLabel="Estilo de cadeira de rodas"
          options={WHEELCHAIR_OPTIONS}
          value={inclusive.wheelchair}
          onChange={(wheelchair) => onPatchInclusive({ wheelchair })}
          columns={3}
        />
        {inclusive.wheelchair !== 'nenhum' ? (
          <div
            className="rounded-lg border p-2 space-y-2"
            style={{
              backgroundColor: 'var(--cg-surface-soft)',
              borderColor: 'var(--cg-border)',
            }}
          >
            <ColorSwatchRow
              label="Cor"
              swatches={GEAR_COLOR_SWATCHES}
              value={inclusive.wheelchairColor}
              onChange={(wheelchairColor) => onPatchInclusive({ wheelchairColor })}
            />
            {onApplySeatedPose ? (
              <AccessibleTooltip
                content="Ajusta automaticamente pernas e braços para a pose sentada na cadeira"
                side="top"
              >
                <button
                  type="button"
                  onClick={onApplySeatedPose}
                  className="w-full inline-flex items-center justify-center gap-1.5 h-7 px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-[transform,opacity] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
                  style={{
                    backgroundColor: 'var(--cg-accent)',
                    borderColor: 'var(--cg-accent)',
                    color: '#ffffff',
                  }}
                >
                  <Accessibility className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Aplicar Pose Sentada</span>
                </button>
              </AccessibleTooltip>
            ) : null}
            {renderSlotAdjust(slotAdjust, 'wheelchair', 'Cadeira de Rodas')}
          </div>
        ) : null}
      </div>

      {/* Adjustable Prostheses */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5">
          <HeartHandshake className="w-3.5 h-3.5 text-[var(--cg-accent)] shrink-0" aria-hidden="true" />
          <SectionLabel text="Próteses Ajustáveis" />
        </div>
        <div className="space-y-1.5">
          {PROSTHESIS_LIMBS.map((limb) => (
            <div
              key={limb.key}
              className="rounded-lg border p-1.5 space-y-1"
              style={{
                backgroundColor: 'var(--cg-surface-soft)',
                borderColor: 'var(--cg-border)',
              }}
            >
              <div className="text-[10px] font-medium text-[var(--cg-ink-muted)] px-0.5">
                {limb.label}
              </div>
              <PillGroup
                ariaLabel={`Prótese para ${limb.label}`}
                options={PROSTHESIS_STYLE_OPTIONS}
                value={inclusive.prosthesis[limb.key]}
                onChange={(style) => patchProsthesis({ [limb.key]: style })}
                columns={4}
              />
            </div>
          ))}
        </div>

        {hasAnyProsthesis ? (
          <div
            className="rounded-lg border p-2 space-y-2"
            style={{
              backgroundColor: 'var(--cg-surface-soft)',
              borderColor: 'var(--cg-border)',
            }}
          >
            <ColorSwatchRow
              label="Base"
              swatches={GEAR_COLOR_SWATCHES}
              value={inclusive.prosthesis.color}
              onChange={(color) => patchProsthesis({ color })}
            />
            <ColorSwatchRow
              label="Detalhe"
              swatches={PROSTHESIS_ACCENT_SWATCHES}
              value={inclusive.prosthesis.accent}
              onChange={(accent) => patchProsthesis({ accent })}
            />
            {inclusive.prosthesis.armLeft !== 'nenhum'
              ? renderSlotAdjust(slotAdjust, 'armLeftSkin', 'Prótese Braço Esq.')
              : null}
            {inclusive.prosthesis.armRight !== 'nenhum'
              ? renderSlotAdjust(slotAdjust, 'armRightSkin', 'Prótese Braço Dir.')
              : null}
            {inclusive.prosthesis.legLeft !== 'nenhum'
              ? renderSlotAdjust(slotAdjust, 'footLeftSkin', 'Prótese Perna Esq.')
              : null}
            {inclusive.prosthesis.legRight !== 'nenhum'
              ? renderSlotAdjust(slotAdjust, 'footRightSkin', 'Prótese Perna Dir.')
              : null}
          </div>
        ) : null}
      </div>

      {/* Crutches & Canes */}
      <div className="space-y-2">
        <SectionLabel text="Muletas & Bengalas" />
        <PillGroup
          ariaLabel="Muletas e bengalas"
          options={MOBILITY_AID_OPTIONS}
          value={inclusive.mobilityAid}
          onChange={(mobilityAid) => onPatchInclusive({ mobilityAid })}
          columns={2}
        />
        {inclusive.mobilityAid !== 'nenhum' ? (
          <>
            <ColorSwatchRow
              label="Cor"
              swatches={GEAR_COLOR_SWATCHES}
              value={inclusive.mobilityAidColor}
              onChange={(mobilityAidColor) => onPatchInclusive({ mobilityAidColor })}
            />
            {renderSlotAdjust(slotAdjust, 'mobilityAid', 'Muleta / Bengala')}
          </>
        ) : null}
      </div>

      {/* Hearing Aid */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5">
          <Ear className="w-3.5 h-3.5 text-[var(--cg-accent)] shrink-0" aria-hidden="true" />
          <SectionLabel text="Aparelho Auditivo" />
        </div>
        <PillGroup
          ariaLabel="Lado do aparelho auditivo"
          options={SIDE_OPTIONS}
          value={inclusive.hearingAid}
          onChange={(hearingAid) => onPatchInclusive({ hearingAid })}
          columns={4}
        />
        {inclusive.hearingAid !== 'nenhum' ? (
          <>
            <ColorSwatchRow
              label="Cor"
              swatches={GEAR_COLOR_SWATCHES}
              value={inclusive.hearingAidColor}
              onChange={(hearingAidColor) => onPatchInclusive({ hearingAidColor })}
            />
            {inclusive.hearingAid === 'esq' || inclusive.hearingAid === 'ambos'
              ? renderSlotAdjust(slotAdjust, 'hearingAidLeft', 'Aparelho Auditivo Esq.')
              : null}
            {inclusive.hearingAid === 'dir' || inclusive.hearingAid === 'ambos'
              ? renderSlotAdjust(slotAdjust, 'hearingAidRight', 'Aparelho Auditivo Dir.')
              : null}
          </>
        ) : null}
      </div>

      {/* Hand Rings */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[var(--cg-accent)] shrink-0" aria-hidden="true" />
          <SectionLabel text="Anéis nas Mãos" />
        </div>
        <PillGroup
          ariaLabel="Lado dos anéis nas mãos"
          options={SIDE_OPTIONS}
          value={inclusive.rings}
          onChange={(rings) => onPatchInclusive({ rings })}
          columns={4}
        />
        {inclusive.rings !== 'nenhum' ? (
          <>
            <ColorSwatchRow
              label="Metal"
              swatches={RING_SWATCHES}
              value={inclusive.ringsColor}
              onChange={(ringsColor) => onPatchInclusive({ ringsColor })}
              allowCustom={false}
            />
            {inclusive.rings === 'esq' || inclusive.rings === 'ambos'
              ? renderSlotAdjust(slotAdjust, 'ringsLeft', 'Anéis Esq.')
              : null}
            {inclusive.rings === 'dir' || inclusive.rings === 'ambos'
              ? renderSlotAdjust(slotAdjust, 'ringsRight', 'Anéis Dir.')
              : null}
          </>
        ) : null}
      </div>
    </div>
  );
}

/* ── 5. Expanded Procedural Fantasy Packs (Capes, Tails, Wings) ────────────── */

const EXTRA_CAPE_OPTIONS: ReadonlyArray<PillOption<GachaExtraCapeId>> = [
  { id: 'nenhum', label: 'Nenhuma' },
  { id: 'manto_real', label: 'Manto Real' },
  { id: 'capa_rasgada', label: 'Capa Rasgada' },
  { id: 'poncho_viajante', label: 'Poncho Viajante' },
  { id: 'capa_estrelar', label: 'Capa Estrelar' },
];

const EXTRA_TAIL_OPTIONS: ReadonlyArray<PillOption<GachaExtraTailId>> = [
  { id: 'nenhum', label: 'Nenhuma' },
  { id: 'raposa_9_caudas', label: 'Raposa 9 Caudas' },
  { id: 'dragao_escamas', label: 'Dragão Escamas' },
  { id: 'sereia_leque', label: 'Sereia Leque' },
  { id: 'demonio_seta', label: 'Demônio Seta' },
  { id: 'gato_felpudo', label: 'Gato Felpudo' },
];

const EXTRA_WINGS_OPTIONS: ReadonlyArray<PillOption<GachaExtraWingsId>> = [
  { id: 'nenhum', label: 'Nenhuma' },
  { id: 'anjo_penas', label: 'Anjo Penas' },
  { id: 'borboleta_vitral', label: 'Borboleta Vitral' },
  { id: 'morcego_membrana', label: 'Morcego Membrana' },
  { id: 'fada_cristal', label: 'Fada Cristal' },
  { id: 'mecanica_cyber', label: 'Mecânica Cyber' },
];

export interface GachaExtraFantasySelectorProps {
  kind: 'cape' | 'tail' | 'wings';
  value: string;
  onChange: (v: string) => void;
}

export function GachaExtraFantasySelector({
  kind,
  value,
  onChange,
}: GachaExtraFantasySelectorProps) {
  const meta =
    kind === 'cape'
      ? { title: 'Capas Vetoriais Extras', options: EXTRA_CAPE_OPTIONS as ReadonlyArray<PillOption<string>> }
      : kind === 'tail'
        ? { title: 'Caudas Vetoriais Extras', options: EXTRA_TAIL_OPTIONS as ReadonlyArray<PillOption<string>> }
        : { title: 'Asas Vetoriais Extras', options: EXTRA_WINGS_OPTIONS as ReadonlyArray<PillOption<string>> };

  return (
    <div className="space-y-1.5">
      <SectionLabel text={meta.title} />
      <PillGroup
        ariaLabel={meta.title}
        options={meta.options}
        value={value}
        onChange={onChange}
        columns={2}
      />
    </div>
  );
}
