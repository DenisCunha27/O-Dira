import { describe, expect, it } from 'vitest';
import {
  AI_PROVIDER_PRESETS,
  createDefaultAiConfig,
  detectLikelyServerRefusal,
  extractJsonFromAiText,
  isAiReady,
  requestAiCompletion,
  switchAiProvider,
} from '../services/aiService';
import {
  DEFAULT_PROCEDURAL_SFX_RECIPE,
  sanitizeProceduralSfxRecipe,
} from '../shared/utils/musicLogic';

describe('Central de IA Opcional (aiService)', () => {
  it('inicia desligada por padrão e degrada limpo sem lançar erro', async () => {
    const cfg = createDefaultAiConfig();
    expect(cfg.enabled).toBe(false);
    expect(isAiReady(cfg)).toBe(false);

    const res = await requestAiCompletion(
      { messages: [{ role: 'user', content: 'Oi' }] },
      cfg
    );
    expect(res.ok).toBe(false);
  });

  it('valida prontidão corretamente para provedores locais e nuvem', () => {
    const base = createDefaultAiConfig();
    expect(isAiReady({ ...base, enabled: true, provider: 'ollama' })).toBe(true);

    const cloudNoKey = switchAiProvider({ ...base, enabled: true }, 'openrouter');
    expect(isAiReady(cloudNoKey)).toBe(false);

    const cloudWithKey = { ...cloudNoKey, apiKey: 'sk-or-test-123' };
    expect(isAiReady(cloudWithKey)).toBe(true);
  });

  it('preserva chaves e modelos ao alternar entre provedores', () => {
    let cfg = createDefaultAiConfig();
    cfg = switchAiProvider(cfg, 'openrouter');
    cfg = { ...cfg, apiKey: 'or-key-abc', model: 'gryphe/mythomax-l2-13b' };

    cfg = switchAiProvider(cfg, 'groq');
    expect(cfg.baseUrl).toBe(AI_PROVIDER_PRESETS.groq.defaultBaseUrl);
    expect(cfg.apiKey).toBe('');
    cfg = { ...cfg, apiKey: 'gsk-key-xyz' };

    cfg = switchAiProvider(cfg, 'openrouter');
    expect(cfg.apiKey).toBe('or-key-abc');
    expect(cfg.model).toBe('gryphe/mythomax-l2-13b');
  });

  it('detecta recusas típicas de filtro do servidor sem falsos positivos em falas normais', () => {
    expect(detectLikelyServerRefusal("I'm sorry, but I cannot assist with explicit content.")).toBe(
      true
    );
    expect(detectLikelyServerRefusal('Como uma IA, não posso gerar conteúdo adulto.')).toBe(true);
    expect(detectLikelyServerRefusal('A espada brilhou sob a lua cheia enquanto ela sorria.')).toBe(
      false
    );
  });

  it('extrai JSON estruturado mesmo quando envolto em markdown fences', () => {
    const parsed = extractJsonFromAiText<{ name: string; startFreq: number }>(
      'Aqui está a receita:\n```json\n{"name": "Moeda 8-bit", "startFreq": 980}\n```'
    );
    expect(parsed).toEqual({ name: 'Moeda 8-bit', startFreq: 980 });
  });

  it('sanitiza e limita valores extremos em ProceduralSfxRecipe', () => {
    const recipe = sanitizeProceduralSfxRecipe({
      name: 'Laser extremo',
      waveform: 'square',
      startFreq: 999999,
      endFreq: -10,
      duration: 99,
      noiseMix: 5,
      gain: 10,
    });
    expect(recipe.name).toBe('Laser extremo');
    expect(recipe.waveform).toBe('square');
    expect(recipe.startFreq).toBeLessThanOrEqual(8000);
    expect(recipe.endFreq).toBeGreaterThanOrEqual(20);
    expect(recipe.duration).toBeLessThanOrEqual(3);
    expect(recipe.noiseMix).toBeLessThanOrEqual(1);
    expect(recipe.gain).toBeLessThanOrEqual(1);
    expect(DEFAULT_PROCEDURAL_SFX_RECIPE.duration).toBeGreaterThan(0);
  });
});
