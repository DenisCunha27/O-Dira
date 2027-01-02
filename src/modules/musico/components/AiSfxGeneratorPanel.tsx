import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  Play,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Square,
  Wand2,
} from 'lucide-react';
import type { SfxIconId } from '../../../core/types/vault';
import { useAiConfig } from '../../../core/hooks/useAiConfig';
import {
  extractJsonFromAiText,
  requestAiCompletion,
} from '../../../services/aiService';
import { AiOptionalBanner } from '../../../shared/components/AiOptionalBanner';
import { AccessibleTooltip } from '../../../shared/ui';
import {
  DEFAULT_PROCEDURAL_SFX_RECIPE,
  mapProceduralCategoryToFolderCategory,
  playCustomProceduralSfxLive,
  renderCustomProceduralSfxWav,
  sanitizeProceduralSfxRecipe,
  SFX_ICON_OPTIONS,
  type ProceduralSfxCategory,
  type ProceduralSfxRecipe,
  type ProceduralSfxWaveform,
} from '../../../shared/utils/musicLogic';
import { MusicAudioHub } from '../engine/audioHub';

interface AiSfxGeneratorPanelProps {
  onSaveSfx: (payload: {
    name: string;
    blob: Blob;
    duration: number;
    category: string;
    iconId: SfxIconId;
  }) => Promise<void>;
  onNotify: (msg: string) => void;
}

interface QuickExampleItem {
  label: string;
  prompt: string;
  fallbackRecipe: ProceduralSfxRecipe;
}

const QUICK_EXAMPLES: QuickExampleItem[] = [
  {
    label: 'Moeda 8-bit',
    prompt: 'moeda 8-bit retrô brilhante coletada em jogo arcade',
    fallbackRecipe: DEFAULT_PROCEDURAL_SFX_RECIPE,
  },
  {
    label: 'Porta de metal batendo',
    prompt: 'porta de metal pesada batendo com impacto grave e reverberação metálica',
    fallbackRecipe: {
      name: 'Porta de Metal',
      category: 'efeitos',
      iconId: 'explosion',
      waveform: 'sawtooth',
      startFreq: 190,
      endFreq: 42,
      duration: 0.58,
      attack: 0.004,
      decay: 0.52,
      noiseMix: 0.62,
      filterFreq: 1350,
      filterQ: 4.8,
      modRate: 24,
      modDepth: 48,
      gain: 0.85,
    },
  },
  {
    label: 'Feitiço cristalino',
    prompt: 'feitiço cristalino mágico ascendente com brilho cintilante',
    fallbackRecipe: {
      name: 'Feitiço Cristalino',
      category: 'magia',
      iconId: 'magic',
      waveform: 'sine',
      startFreq: 660,
      endFreq: 1760,
      duration: 0.95,
      attack: 0.02,
      decay: 0.88,
      noiseMix: 0.08,
      filterFreq: 9200,
      filterQ: 2.5,
      modRate: 14,
      modDepth: 28,
      pitchSteps: [1, 1.25, 1.5, 2, 2.5],
      gain: 0.74,
    },
  },
  {
    label: 'Laser sci-fi',
    prompt: 'disparo laser futurista rápido descendente',
    fallbackRecipe: {
      name: 'Laser Sci-Fi',
      category: 'combate',
      iconId: 'laser',
      waveform: 'sawtooth',
      startFreq: 1850,
      endFreq: 140,
      duration: 0.34,
      attack: 0.003,
      decay: 0.31,
      noiseMix: 0.14,
      filterFreq: 5400,
      filterQ: 3.4,
      modRate: 32,
      modDepth: 65,
      gain: 0.76,
    },
  },
  {
    label: 'Clique UI suave',
    prompt: 'clique tátil minimalista para botão de interface',
    fallbackRecipe: {
      name: 'Clique UI Suave',
      category: 'interface',
      iconId: 'click',
      waveform: 'triangle',
      startFreq: 1280,
      endFreq: 520,
      duration: 0.09,
      attack: 0.002,
      decay: 0.08,
      noiseMix: 0.18,
      filterFreq: 4800,
      filterQ: 1.5,
      modRate: 0,
      modDepth: 0,
      gain: 0.68,
    },
  },
];

const CATEGORY_OPTIONS: Array<{ id: ProceduralSfxCategory; label: string }> = [
  { id: 'efeitos', label: 'Efeitos' },
  { id: 'interface', label: 'Interface' },
  { id: 'combate', label: 'Combate' },
  { id: 'ambiente', label: 'Ambiente' },
  { id: 'magia', label: 'Magia' },
];

const WAVEFORM_OPTIONS: Array<{ id: ProceduralSfxWaveform; label: string; tip: string }> = [
  { id: 'sine', label: 'Sine', tip: 'Onda senoidal pura e suave' },
  { id: 'triangle', label: 'Tri', tip: 'Onda triangular cálida e equilibrada' },
  { id: 'square', label: 'Square', tip: 'Onda quadrada retrô 8-bit' },
  { id: 'sawtooth', label: 'Saw', tip: 'Dente de serra rica em harmônicos' },
];

const PITCH_STEP_PRESETS: Array<{ label: string; steps: number[] | undefined }> = [
  { label: 'Sem arpejo', steps: undefined },
  { label: 'Moeda (2x)', steps: [1, 1.335] },
  { label: 'Arpejo +', steps: [1, 1.25, 1.5, 2] },
  { label: 'Queda -', steps: [1.5, 1.25, 1, 0.75] },
];

const AI_SFX_SYSTEM_PROMPT = `Você é um designer de som especialista em síntese procedural Web Audio API.
Dado um prompt descrevendo um efeito sonoro (SFX), responda APENAS com um objeto JSON válido (sem markdown extra, sem explicações) seguindo exatamente este schema:
{
  "name": string (nome curto em português, máx 36 caracteres),
  "category": "efeitos" | "interface" | "combate" | "ambiente" | "magia",
  "iconId": "explosion" | "sword" | "spark" | "wind" | "footstep" | "water" | "fire" | "thunder" | "bell" | "magic" | "laser" | "click" | "heart" | "skull" | "music",
  "waveform": "sine" | "square" | "sawtooth" | "triangle",
  "startFreq": number (25 a 8000 Hz),
  "endFreq": number (25 a 8000 Hz),
  "duration": number (0.05 a 3.0 segundos),
  "attack": number (0.001 a 1.0 segundos),
  "decay": number (0.02 a 3.0 segundos),
  "noiseMix": number (0 a 1),
  "filterFreq": number (80 a 16000 Hz),
  "filterQ": number (0.1 a 20),
  "modRate": number (0 a 80 Hz, vibrato/FM),
  "modDepth": number (0 a 1200 Hz),
  "pitchSteps": number[] opcional (multiplicadores entre 0.25 e 4.0, ex: [1, 1.335] para moeda 8-bit ou [1, 1.25, 1.5, 2] para magia),
  "gain": number (0.1 a 1.0)
}
Escolha parâmetros fisicamente coerentes com o som pedido.`;

export function AiSfxGeneratorPanel({
  onSaveSfx,
  onNotify,
}: AiSfxGeneratorPanelProps) {
  const { ready } = useAiConfig();
  const [prompt, setPrompt] = useState('');
  const [recipe, setRecipe] = useState<ProceduralSfxRecipe>(DEFAULT_PROCEDURAL_SFX_RECIPE);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const previewHandleRef = useRef<{ stop: () => void } | null>(null);

  const stopPreview = useCallback(() => {
    const handle = previewHandleRef.current;
    previewHandleRef.current = null;
    if (handle) {
      handle.stop();
    }
    setIsPreviewing(false);
    if (MusicAudioHub.getActiveOwner() === 'sfx') {
      MusicAudioHub.stopOwner('sfx');
    }
  }, []);

  useEffect(() => {
    return () => {
      const handle = previewHandleRef.current;
      previewHandleRef.current = null;
      handle?.stop();
    };
  }, []);

  const handlePlayPreview = useCallback(
    (targetRecipe?: ProceduralSfxRecipe) => {
      stopPreview();
      const activeRecipe = targetRecipe ?? recipe;
      try {
        const ctx = MusicAudioHub.getContext();
        const master = MusicAudioHub.getMasterInput();
        setIsPreviewing(true);
        const handle = playCustomProceduralSfxLive(activeRecipe, ctx, master, () => {
          previewHandleRef.current = null;
          setIsPreviewing(false);
          if (MusicAudioHub.getActiveOwner() === 'sfx') {
            MusicAudioHub.stopOwner('sfx');
          }
        });
        MusicAudioHub.claimPlayback('sfx', stopPreview);
        previewHandleRef.current = handle;
      } catch {
        setIsPreviewing(false);
        onNotify('Não foi possível reproduzir a prévia procedural.');
      }
    },
    [recipe, stopPreview, onNotify]
  );

  const handleGenerateWithAi = useCallback(
    async (customPrompt?: string) => {
      const text = (customPrompt ?? prompt).trim();
      if (!text) {
        setErrorMsg('Descreva o efeito sonoro desejado antes de gerar.');
        return;
      }
      if (!ready) {
        setErrorMsg('IA desligada ou não configurada. Ajuste o sintetizador manual abaixo.');
        return;
      }

      setErrorMsg(null);
      setIsGenerating(true);

      const result = await requestAiCompletion({
        messages: [
          { role: 'system', content: AI_SFX_SYSTEM_PROMPT },
          { role: 'user', content: `Crie uma receita procedural Web Audio para o SFX: "${text}"` },
        ],
        temperature: 0.45,
        maxTokens: 420,
        responseFormat: 'json',
        timeoutMs: 30000,
      });

      setIsGenerating(false);

      if (!result.ok) {
        setErrorMsg(result.hint ? `${result.message} ${result.hint}` : result.message);
        return;
      }

      const parsed = extractJsonFromAiText<Partial<ProceduralSfxRecipe>>(result.text);
      if (!parsed || typeof parsed !== 'object') {
        setErrorMsg('A IA não retornou um JSON válido de síntese. Tente reformular o prompt.');
        return;
      }

      const sanitized = sanitizeProceduralSfxRecipe(parsed, text);
      setRecipe(sanitized);
      onNotify(`Receita "${sanitized.name}" gerada! Clique em Ouvir agora ou ajuste os controles.`);
      handlePlayPreview(sanitized);
    },
    [prompt, ready, onNotify, handlePlayPreview]
  );

  const handleApplyQuickExample = (example: QuickExampleItem) => {
    setPrompt(example.prompt);
    setErrorMsg(null);
    if (ready) {
      void handleGenerateWithAi(example.prompt);
    } else {
      setRecipe(example.fallbackRecipe);
      handlePlayPreview(example.fallbackRecipe);
    }
  };

  const handleSaveToProject = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const safe = sanitizeProceduralSfxRecipe(recipe, recipe.name);
      const { blob, duration } = await renderCustomProceduralSfxWav(safe);
      await onSaveSfx({
        name: safe.name,
        blob,
        duration,
        category: mapProceduralCategoryToFolderCategory(safe.category),
        iconId: safe.iconId,
      });
    } catch {
      onNotify('Falha ao renderizar o WAV procedural.');
    } finally {
      setIsSaving(false);
    }
  };

  const updateRecipe = <K extends keyof ProceduralSfxRecipe>(
    key: K,
    value: ProceduralSfxRecipe[K]
  ) => {
    setRecipe((prev) => ({ ...prev, [key]: value }));
  };

  const activeStepsKey = recipe.pitchSteps ? recipe.pitchSteps.join(',') : '';

  return (
    <section
      aria-label="Gerador Procedural de SFX com IA"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 flex flex-col gap-3"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#F472B6]/15 text-[#F472B6] flex items-center justify-center shrink-0">
            <Wand2 className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-[var(--cg-ink)] truncate">
              Sintetizador Procedural de SFX {ready ? '· IA Pronta' : '· Modo Manual'}
            </h3>
            <p className="text-[11px] text-[var(--cg-ink-muted)] truncate">
              Descreva um efeito sonoro para a IA montar a receita Web Audio ou ajuste manualmente e salve em WAV.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <AccessibleTooltip content={isPreviewing ? 'Parar prévia atual' : 'Ouvir síntese Web Audio agora'} side="top">
            <button
              type="button"
              onClick={() => (isPreviewing ? stopPreview() : handlePlayPreview())}
              aria-label={isPreviewing ? 'Parar prévia do SFX' : 'Ouvir agora o SFX procedural'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#F472B6]/45 bg-[#F472B6]/12 px-2.5 py-1.5 text-xs font-semibold text-[#F472B6] hover:bg-[#F472B6]/20 transition-colors cursor-pointer"
            >
              {isPreviewing ? (
                <Square className="w-3.5 h-3.5" strokeWidth={1.75} />
              ) : (
                <Play className="w-3.5 h-3.5" strokeWidth={1.75} />
              )}
              <span>{isPreviewing ? 'Parar' : 'Ouvir agora'}</span>
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Renderizar em .WAV e salvar na biblioteca de SFX do projeto" side="top">
            <button
              type="button"
              onClick={() => void handleSaveToProject()}
              disabled={isSaving}
              aria-label="Salvar SFX procedural no projeto"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F472B6] px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:brightness-105 disabled:opacity-60 transition-all cursor-pointer active:scale-[0.98]"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
              ) : (
                <Save className="w-3.5 h-3.5" strokeWidth={1.75} />
              )}
              <span>Salvar no projeto</span>
            </button>
          </AccessibleTooltip>
        </div>
      </div>

      {/* Optional AI Banner when offline/disabled */}
      {!ready && (
        <AiOptionalBanner
          compact
          message="IA opcional desligada — o sintetizador manual abaixo continua 100% funcional."
        />
      )}

      {/* Prompt Bar + Quick Example Chips */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && ready && !isGenerating) {
                void handleGenerateWithAi();
              }
            }}
            placeholder='Descreva o SFX (ex.: "moeda 8-bit", "porta de metal batendo", "feitiço cristalino")...'
            aria-label="Prompt de texto para gerar SFX com IA"
            className="min-w-[200px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-3 py-2 text-xs text-[var(--cg-ink)] placeholder:text-[var(--cg-ink-muted)] focus:outline-none focus:border-[#F472B6]"
          />

          <AccessibleTooltip
            content={
              ready
                ? 'Gerar receita procedural Web Audio via IA'
                : 'Ative um provedor em Configurações → IA para gerar por prompt'
            }
            side="top"
          >
            <button
              type="button"
              onClick={() => void handleGenerateWithAi()}
              disabled={!ready || isGenerating || !prompt.trim()}
              aria-label="Gerar SFX com IA"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F472B6]/18 border border-[#F472B6]/45 px-3.5 py-2 text-xs font-semibold text-[#F472B6] hover:bg-[#F472B6]/26 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
            >
              {isGenerating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
              ) : (
                <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
              )}
              <span>{isGenerating ? 'Gerando...' : 'Gerar com IA'}</span>
            </button>
          </AccessibleTooltip>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--cg-ink-muted)] mr-0.5">
            Exemplos:
          </span>
          {QUICK_EXAMPLES.map((ex) => (
            <button
              key={ex.label}
              type="button"
              onClick={() => handleApplyQuickExample(ex)}
              disabled={isGenerating}
              className="rounded-full border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-2.5 py-0.5 text-[11px] text-[var(--cg-ink-muted)] hover:border-[#F472B6]/50 hover:text-[var(--cg-ink)] transition-colors cursor-pointer disabled:opacity-50"
            >
              {ex.label}
            </button>
          ))}
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-300"
          >
            {errorMsg}
          </div>
        )}
      </div>

      {/* Manual Synth Controls (always usable) */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)]/60 p-3 flex flex-col gap-3">
        {/* Identity Row: Name + Category + Waveform + Reset */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[1.2fr_0.9fr_1.2fr_auto] items-end">
          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
              Nome do SFX
            </span>
            <input
              type="text"
              value={recipe.name}
              onChange={(e) => updateRecipe('name', e.target.value)}
              maxLength={48}
              aria-label="Nome do SFX procedural"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--cg-ink)] focus:outline-none focus:border-[#F472B6]"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
              Categoria
            </span>
            <select
              value={recipe.category}
              onChange={(e) =>
                updateRecipe('category', e.target.value as ProceduralSfxCategory)
              }
              aria-label="Categoria do SFX procedural"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--cg-ink)] focus:outline-none focus:border-[#F472B6]"
            >
              {CATEGORY_OPTIONS.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
              Forma de Onda
            </span>
            <div className="grid grid-cols-4 gap-1">
              {WAVEFORM_OPTIONS.map((wf) => {
                const active = recipe.waveform === wf.id;
                return (
                  <AccessibleTooltip key={wf.id} content={wf.tip} side="top">
                    <button
                      type="button"
                      onClick={() => updateRecipe('waveform', wf.id)}
                      aria-label={`Forma de onda ${wf.label}`}
                      aria-pressed={active}
                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[#F472B6]/60 bg-[#F472B6]/18 text-[#F472B6]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                      }`}
                    >
                      {wf.label}
                    </button>
                  </AccessibleTooltip>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-1 justify-end">
            <AccessibleTooltip content="Restaurar receita padrão (Moeda 8-bit)" side="top">
              <button
                type="button"
                onClick={() => setRecipe(DEFAULT_PROCEDURAL_SFX_RECIPE)}
                aria-label="Restaurar parâmetros padrão do sintetizador"
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[#F472B6]/45 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </AccessibleTooltip>
            <AccessibleTooltip
              content={showAdvanced ? 'Ocultar ajustes finos (envelope, filtro, modulação e ícone)' : 'Mostrar ajustes finos (envelope, filtro, modulação e ícone)'}
              side="top"
            >
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                aria-label={showAdvanced ? 'Ocultar ajustes avançados' : 'Mostrar ajustes avançados'}
                aria-expanded={showAdvanced}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-[11px] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[#F472B6]/45 transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />
                {showAdvanced ? (
                  <ChevronUp className="w-3 h-3" strokeWidth={1.75} />
                ) : (
                  <ChevronDown className="w-3 h-3" strokeWidth={1.75} />
                )}
              </button>
            </AccessibleTooltip>
          </div>
        </div>

        {/* Core Sliders */}
        <div className="grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--cg-ink-muted)]">Freq. Inicial</span>
              <span className="font-mono tabular-nums text-[var(--cg-ink)]">{recipe.startFreq} Hz</span>
            </div>
            <input
              type="range"
              min={30}
              max={4000}
              step={10}
              value={recipe.startFreq}
              onChange={(e) => updateRecipe('startFreq', Number(e.target.value))}
              aria-label="Frequência inicial em Hertz"
              className="w-full accent-[#F472B6]"
            />
          </label>

          <label className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--cg-ink-muted)]">Freq. Final</span>
              <span className="font-mono tabular-nums text-[var(--cg-ink)]">{recipe.endFreq} Hz</span>
            </div>
            <input
              type="range"
              min={30}
              max={4000}
              step={10}
              value={recipe.endFreq}
              onChange={(e) => updateRecipe('endFreq', Number(e.target.value))}
              aria-label="Frequência final em Hertz"
              className="w-full accent-[#F472B6]"
            />
          </label>

          <label className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--cg-ink-muted)]">Duração</span>
              <span className="font-mono tabular-nums text-[var(--cg-ink)]">{recipe.duration.toFixed(2)}s</span>
            </div>
            <input
              type="range"
              min={0.05}
              max={3.0}
              step={0.05}
              value={recipe.duration}
              onChange={(e) => updateRecipe('duration', Number(e.target.value))}
              aria-label="Duração em segundos"
              className="w-full accent-[#F472B6]"
            />
          </label>

          <label className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--cg-ink-muted)]">Ruído</span>
              <span className="font-mono tabular-nums text-[var(--cg-ink)]">{Math.round(recipe.noiseMix * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={recipe.noiseMix}
              onChange={(e) => updateRecipe('noiseMix', Number(e.target.value))}
              aria-label="Mistura de ruído"
              className="w-full accent-[#F472B6]"
            />
          </label>
        </div>

        {/* Advanced Sliders: Filter, Modulation, Envelope, Pitch Steps, Icon */}
        {showAdvanced && (
          <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-col gap-3">
            <div className="grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <label className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--cg-ink-muted)]">Filtro Low-Pass</span>
                  <span className="font-mono tabular-nums text-[var(--cg-ink)]">{recipe.filterFreq} Hz</span>
                </div>
                <input
                  type="range"
                  min={100}
                  max={14000}
                  step={50}
                  value={recipe.filterFreq}
                  onChange={(e) => updateRecipe('filterFreq', Number(e.target.value))}
                  aria-label="Frequência de corte do filtro"
                  className="w-full accent-[#F472B6]"
                />
              </label>

              <label className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--cg-ink-muted)]">Ressonância (Q)</span>
                  <span className="font-mono tabular-nums text-[var(--cg-ink)]">{recipe.filterQ.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={20}
                  step={0.1}
                  value={recipe.filterQ}
                  onChange={(e) => updateRecipe('filterQ', Number(e.target.value))}
                  aria-label="Ressonância Q do filtro"
                  className="w-full accent-[#F472B6]"
                />
              </label>

              <label className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--cg-ink-muted)]">Modulação (Rate)</span>
                  <span className="font-mono tabular-nums text-[var(--cg-ink)]">{recipe.modRate.toFixed(1)} Hz</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={60}
                  step={0.5}
                  value={recipe.modRate}
                  onChange={(e) => updateRecipe('modRate', Number(e.target.value))}
                  aria-label="Taxa de modulação em Hertz"
                  className="w-full accent-[#F472B6]"
                />
              </label>

              <label className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--cg-ink-muted)]">Modulação (Depth)</span>
                  <span className="font-mono tabular-nums text-[var(--cg-ink)]">{recipe.modDepth} Hz</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={600}
                  step={5}
                  value={recipe.modDepth}
                  onChange={(e) => updateRecipe('modDepth', Number(e.target.value))}
                  aria-label="Profundidade de modulação em Hertz"
                  className="w-full accent-[#F472B6]"
                />
              </label>

              <label className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--cg-ink-muted)]">Ataque</span>
                  <span className="font-mono tabular-nums text-[var(--cg-ink)]">{Math.round(recipe.attack * 1000)} ms</span>
                </div>
                <input
                  type="range"
                  min={0.001}
                  max={0.5}
                  step={0.005}
                  value={recipe.attack}
                  onChange={(e) => updateRecipe('attack', Number(e.target.value))}
                  aria-label="Tempo de ataque"
                  className="w-full accent-[#F472B6]"
                />
              </label>

              <label className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--cg-ink-muted)]">Decay</span>
                  <span className="font-mono tabular-nums text-[var(--cg-ink)]">{recipe.decay.toFixed(2)}s</span>
                </div>
                <input
                  type="range"
                  min={0.02}
                  max={3.0}
                  step={0.02}
                  value={recipe.decay}
                  onChange={(e) => updateRecipe('decay', Number(e.target.value))}
                  aria-label="Tempo de decay"
                  className="w-full accent-[#F472B6]"
                />
              </label>

              <label className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--cg-ink-muted)]">Ganho</span>
                  <span className="font-mono tabular-nums text-[var(--cg-ink)]">{Math.round(recipe.gain * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.02}
                  value={recipe.gain}
                  onChange={(e) => updateRecipe('gain', Number(e.target.value))}
                  aria-label="Ganho do efeito sonoro"
                  className="w-full accent-[#F472B6]"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-[var(--cg-ink-muted)]">Ícone</span>
                <select
                  value={recipe.iconId}
                  onChange={(e) => updateRecipe('iconId', e.target.value as SfxIconId)}
                  aria-label="Ícone do efeito sonoro"
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--cg-ink)] focus:outline-none focus:border-[#F472B6]"
                >
                  {SFX_ICON_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Pitch Steps (Arpeggio / 8-bit) */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)] mr-1">
                Passos de Pitch (8-bit):
              </span>
              {PITCH_STEP_PRESETS.map((preset) => {
                const key = preset.steps ? preset.steps.join(',') : '';
                const isSelected = activeStepsKey === key;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => updateRecipe('pitchSteps', preset.steps)}
                    aria-pressed={isSelected}
                    className={`rounded-lg border px-2 py-1 text-[11px] transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#F472B6]/60 bg-[#F472B6]/18 text-[#F472B6] font-medium'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
