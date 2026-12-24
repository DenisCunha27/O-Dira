export interface ParsedAiFlashcard {
  id: string;
  subject: string;
  sourceTitle: string;
  front: string;
  back: string;
  hint?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function extractJsonFromAiText(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  const firstObj = candidate.indexOf('{');
  const firstArr = candidate.indexOf('[');
  let start = -1;
  let openChar = '{';
  let closeChar = '}';

  if (firstArr !== -1 && (firstObj === -1 || firstArr < firstObj)) {
    start = firstArr;
    openChar = '[';
    closeChar = ']';
  } else if (firstObj !== -1) {
    start = firstObj;
    openChar = '{';
    closeChar = '}';
  }

  if (start === -1) return candidate;

  let depth = 0;
  let inString = false;
  let escapeNext = false;

  for (let i = start; i < candidate.length; i += 1) {
    const ch = candidate[i];
    if (escapeNext) {
      escapeNext = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escapeNext = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === openChar) depth += 1;
    else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) {
        return candidate.slice(start, i + 1);
      }
    }
  }

  const lastClose = candidate.lastIndexOf(closeChar);
  if (lastClose > start) {
    return candidate.slice(start, lastClose + 1);
  }
  return candidate.slice(start);
}

function safeJsonParse(raw: string): unknown {
  const extracted = extractJsonFromAiText(raw);
  if (!extracted) return null;
  try {
    return JSON.parse(extracted);
  } catch {
    return null;
  }
}

export function parseAiFlashcardsJson(
  raw: string,
  fallbackSubject: string,
  sourceTitle: string,
  maxCards = 20
): ParsedAiFlashcard[] {
  const parsed = safeJsonParse(raw);
  const listRaw = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) && Array.isArray(parsed.cards)
      ? parsed.cards
      : isRecord(parsed) && Array.isArray(parsed.flashcards)
        ? parsed.flashcards
        : [];

  const result: ParsedAiFlashcard[] = [];
  const seen = new Set<string>();
  const cleanSubject = fallbackSubject.trim() || 'Estudos';
  const cleanSource = sourceTitle.trim() || 'Gerado por IA';

  for (const item of listRaw) {
    if (!isRecord(item)) continue;
    const front =
      typeof item.front === 'string'
        ? item.front.trim()
        : typeof item.pergunta === 'string'
          ? item.pergunta.trim()
          : '';
    const back =
      typeof item.back === 'string'
        ? item.back.trim()
        : typeof item.resposta === 'string'
          ? item.resposta.trim()
          : '';
    const hint =
      typeof item.hint === 'string'
        ? item.hint.trim().slice(0, 180)
        : typeof item.dica === 'string'
          ? item.dica.trim().slice(0, 180)
          : '';
    if (!front || !back) continue;
    const key = front.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    result.push({
      id: `ai_fc_${result.length + 1}_${front.length}`,
      subject: cleanSubject,
      sourceTitle: cleanSource,
      front: front.slice(0, 260),
      back: back.slice(0, 500),
      ...(hint ? { hint } : {}),
    });

    if (result.length >= maxCards) break;
  }

  return result;
}
