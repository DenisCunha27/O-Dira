import type { VaultNote } from '../../core/types/vault';
import {
  isAiReady,
  requestAiCompletion,
  type AiChatMessage,
} from '../../services/aiService';
import type {
  DialogueHistoryTurn,
  LiteraryCharacterSummary,
  TimeOfDay,
  WeatherKind,
} from './types';
import { WEATHER_META } from './weatherSystem';

const PERIOD_LABELS: Record<TimeOfDay, string> = {
  manha: 'manhã clara',
  tarde: 'fim de tarde dourado',
  noite: 'noite estrelada',
};

export interface NpcAiDialogueParams {
  name: string;
  personality?: string;
  appearance?: string;
  voiceTone?: string;
  archetype?: string;
  occupation?: string;
  origin?: string;
  summary?: string;
  loreExcerpt?: string;
  roleplayTone?: string;
  relations?: string[];
  timeOfDay: TimeOfDay;
  weather?: WeatherKind;
  mapName: string;
  playerName?: string;
  history?: DialogueHistoryTurn[];
  playerMessage?: string;
}

/**
 * Extrai um resumo rico da ficha literária (`VaultNote`) para uso nos NPCs do Quimê e prompts de IA.
 */
export function extractLiteraryCharacterSummary(note: VaultNote): LiteraryCharacterSummary {
  const profile = note.characterProfile;
  const primaryVisual =
    profile?.visualLinks?.find((v) => v.isPrimary)?.imageUrl ||
    profile?.visualLinks?.[0]?.imageUrl;
  const avatarUrl = note.customAvatarUrl || note.coverImage || primaryVisual;

  const relations = (profile?.relations ?? [])
    .filter((rel) => rel.targetName.trim().length > 0)
    .slice(0, 6)
    .map((rel) => {
      const kind = rel.kind.trim();
      return kind ? `${rel.targetName.trim()} (${kind})` : rel.targetName.trim();
    });

  const blockTexts = (note.blocks ?? [])
    .map((b) => b.content.trim())
    .filter((txt) => txt.length > 0)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  const loreExcerpt = blockTexts.length > 0 ? blockTexts.slice(0, 320) : undefined;

  return {
    id: note.id,
    name: profile?.fullName?.trim() || note.title?.trim() || 'Sem nome',
    summary: note.summary?.trim() || '',
    avatarUrl,
    personality: profile?.personality?.trim() || undefined,
    appearance: profile?.appearance?.trim() || undefined,
    voiceTone: profile?.voiceTone?.trim() || undefined,
    archetype: profile?.archetype?.trim() || undefined,
    occupation: profile?.occupation?.trim() || undefined,
    origin: profile?.origin?.trim() || undefined,
    roleplayGreeting: profile?.roleplayGreeting?.trim() || undefined,
    roleplayTone: profile?.roleplayTone?.trim() || undefined,
    relations: relations.length > 0 ? relations : undefined,
    loreExcerpt,
  };
}

function sanitizeDialogueOutput(raw: string): string {
  const cleaned = raw
    .replace(/^\s*["'“”«»]+|["'“”«»]+\s*$/g, '')
    .replace(/\*[^*]{1,80}\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  if (cleaned.length <= 220) return cleaned;
  const cut = cleaned.slice(0, 217);
  const lastPunct = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('!'), cut.lastIndexOf('?'));
  if (lastPunct >= 80) return cut.slice(0, lastPunct + 1);
  return `${cut.trimEnd()}...`;
}

/**
 * Gera uma fala curta e natural em personagem usando o serviço unificado de IA (`aiService`).
 * Retorna `null` de forma segura se a IA estiver desligada, não configurada, offline ou falhar,
 * permitindo fallback automático para as falas estáticas do morador.
 */
export async function generateNpcDialogueWithAi(
  params: NpcAiDialogueParams
): Promise<string | null> {
  if (!isAiReady()) return null;

  const periodLabel = PERIOD_LABELS[params.timeOfDay] ?? 'dia';
  const weatherLabel = params.weather ? WEATHER_META[params.weather].label : 'Céu limpo';
  const playerLabel = params.playerName?.trim() || 'Viajante';

  const characterLines: string[] = [
    `Você está interpretando ${params.name}, morador presente no mapa "${params.mapName}" da vila pixel-art Quimê.`,
  ];

  if (params.occupation) characterLines.push(`Ocupação/papel: ${params.occupation}.`);
  if (params.archetype) characterLines.push(`Arquétipo: ${params.archetype}.`);
  if (params.origin) characterLines.push(`Origem: ${params.origin}.`);
  if (params.personality) characterLines.push(`Personalidade: ${params.personality}.`);
  if (params.appearance) characterLines.push(`Aparência: ${params.appearance}.`);
  if (params.voiceTone || params.roleplayTone) {
    characterLines.push(
      `Tom de voz e jeito de falar: ${[params.voiceTone, params.roleplayTone].filter(Boolean).join(' — ')}.`
    );
  }
  if (params.summary) characterLines.push(`Resumo da história: ${params.summary}.`);
  if (params.loreExcerpt) characterLines.push(`Detalhes da ficha: ${params.loreExcerpt}.`);
  if (params.relations && params.relations.length > 0) {
    characterLines.push(`Relações conhecidas: ${params.relations.join(', ')}.`);
  }

  characterLines.push(
    `Contexto atual da vila: Mapa "${params.mapName}", Horário: ${periodLabel}, Clima: ${weatherLabel}. Você está conversando com ${playerLabel}.`,
    'Regras de saída obrigatórias:',
    '- Fale sempre em primeira pessoa, em português do Brasil, fiel à ficha.',
    '- Escreva APENAS 1 ou 2 frases curtas e naturais para uma caixa de diálogo de RPG (máximo 190 caracteres).',
    '- NÃO use aspas, NÃO use asteriscos de narração/ação, NÃO explique que é uma IA.'
  );

  const messages: AiChatMessage[] = [
    { role: 'system', content: characterLines.join('\n') },
  ];

  if (params.history && params.history.length > 0) {
    for (const turn of params.history.slice(-6)) {
      messages.push({ role: turn.role, content: turn.content });
    }
  }

  if (params.playerMessage && params.playerMessage.trim()) {
    messages.push({
      role: 'user',
      content: `${playerLabel} diz: ${params.playerMessage.trim()}`,
    });
  } else {
    messages.push({
      role: 'user',
      content: `${playerLabel} se aproximou para conversar com você agora (${periodLabel}, clima: ${weatherLabel}). Diga uma fala curta de saudação ou comentário natural.`,
    });
  }

  try {
    const result = await requestAiCompletion({
      messages,
      temperature: 0.85,
      maxTokens: 140,
      timeoutMs: 12000,
    });
    if (!result.ok || result.likelyRefusal) return null;
    const text = sanitizeDialogueOutput(result.text);
    return text.length > 0 ? text : null;
  } catch {
    return null;
  }
}

/**
 * Alias de retrocompatibilidade para chamadas legadas.
 */
export async function generateNpcLineWithGemma(params: {
  name: string;
  personality: string;
  timeOfDay: TimeOfDay;
  mapName: string;
  weather?: WeatherKind;
}): Promise<string | null> {
  return generateNpcDialogueWithAi({
    name: params.name,
    personality: params.personality,
    timeOfDay: params.timeOfDay,
    weather: params.weather,
    mapName: params.mapName,
  });
}
