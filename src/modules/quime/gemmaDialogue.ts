import type { TimeOfDay } from './types';

const OLLAMA_ENDPOINT = 'http://127.0.0.1:11434/api/generate';
const DEFAULT_MODEL = 'gemma4:e2b';

interface OllamaGenerateResponse {
  response?: string;
}

/**
 * Gancho opcional e seguro para gerar 1 fala curta em personagem usando Gemma local.
 * Se o Ollama estiver desligado, indisponível ou demorar demais, retorna null para cair
 * automaticamente nas falas fixas offline.
 */
export async function generateNpcLineWithGemma(params: {
  name: string;
  personality: string;
  timeOfDay: TimeOfDay;
  mapName: string;
}): Promise<string | null> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 3500);

  const periodLabel =
    params.timeOfDay === 'manha'
      ? 'manhã'
      : params.timeOfDay === 'tarde'
        ? 'fim de tarde dourado'
        : 'noite estrelada';

  const prompt = [
    `Você é ${params.name}, morador de uma vila acolhedora estilo Stardew Valley chamada Quimê.`,
    `Personalidade: ${params.personality || 'calmo e acolhedor'}.`,
    `Local: ${params.mapName}. Horário: ${periodLabel}.`,
    'Escreva APENAS 1 frase curta em português do Brasil (máximo 120 caracteres), sem aspas e sem narração.',
  ].join('\n');

  try {
    const res = await fetch(OLLAMA_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model: DEFAULT_MODEL,
        prompt,
        stream: false,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as OllamaGenerateResponse;
    const text = data.response?.trim().replace(/^["'“”]+|["'“”]+$/g, '') ?? '';
    return text.length > 0 ? text.slice(0, 180) : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}
