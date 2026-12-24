export interface ParsedAiFlashcard {
  id: string;
  subject: string;
  sourceTitle: string;
  front: string;
  back: string;
  hint?: string;
}

export interface ParsedNeighborProfile {
  greeting: string;
  alibi: string;
  reason?: string;
}

export interface ParsedPocketChoice {
  label: string;
  outcomeText: string;
  coinsDelta: number;
  healPct: number;
}

export interface ParsedPocketEncounter {
  title: string;
  description: string;
  choices: ParsedPocketChoice[];
}

export interface ParsedDailyChallenge {
  gameId: string;
  title: string;
  goal: string;
  twist: string;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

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

export function chessCoordToPair(coord: unknown): [number, number] | null {
  if (typeof coord === 'string') {
    const clean = coord.trim().toLowerCase();
    if (!/^[a-h][1-8]$/.test(clean)) return null;
    const c = FILES.indexOf(clean[0]);
    const rank = Number(clean[1]);
    const r = 8 - rank;
    if (c >= 0 && c < 8 && r >= 0 && r < 8) return [r, c];
    return null;
  }
  if (
    Array.isArray(coord) &&
    coord.length === 2 &&
    typeof coord[0] === 'number' &&
    typeof coord[1] === 'number'
  ) {
    const [r, c] = coord;
    if (Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < 8 && c >= 0 && c < 8) {
      return [r, c];
    }
  }
  return null;
}

export function pairToChessCoord(pair: [number, number]): string {
  return `${FILES[pair[1]] ?? 'a'}${8 - pair[0]}`;
}

export interface ChessMoveRef {
  from: [number, number];
  to: [number, number];
  promotion?: 'Q' | 'R' | 'B' | 'N';
}

export function parseChessBotMoveJson(
  raw: string,
  legalMoves: ChessMoveRef[]
): { move: ChessMoveRef | null; reaction: string } {
  const parsed = safeJsonParse(raw);
  if (!isRecord(parsed)) return { move: null, reaction: '' };

  const reaction =
    typeof parsed.reaction === 'string'
      ? parsed.reaction.trim().slice(0, 110)
      : typeof parsed.fala === 'string'
        ? parsed.fala.trim().slice(0, 110)
        : '';

  const fromPair = chessCoordToPair(parsed.from);
  const toPair = chessCoordToPair(parsed.to);
  if (!fromPair || !toPair) return { move: null, reaction };

  const matched = legalMoves.find(
    (m) =>
      m.from[0] === fromPair[0] &&
      m.from[1] === fromPair[1] &&
      m.to[0] === toPair[0] &&
      m.to[1] === toPair[1]
  );
  if (!matched) return { move: null, reaction };

  const rawPromo = typeof parsed.promotion === 'string' ? parsed.promotion.trim().toUpperCase() : '';
  const promotion: ChessMoveRef['promotion'] =
    rawPromo === 'Q' || rawPromo === 'R' || rawPromo === 'B' || rawPromo === 'N'
      ? rawPromo
      : undefined;

  return {
    move: promotion ? { ...matched, promotion } : matched,
    reaction,
  };
}

export function parseArkBotDecisionJson(
  raw: string,
  validActionIds: string[]
): { actionId: string | null; reaction: string } {
  const parsed = safeJsonParse(raw);
  if (!isRecord(parsed)) return { actionId: null, reaction: '' };

  const rawId =
    typeof parsed.actionId === 'string'
      ? parsed.actionId.trim()
      : typeof parsed.acao === 'string'
        ? parsed.acao.trim()
        : '';
  const reaction =
    typeof parsed.reaction === 'string'
      ? parsed.reaction.trim().slice(0, 110)
      : typeof parsed.fala === 'string'
        ? parsed.fala.trim().slice(0, 110)
        : '';

  const actionId = validActionIds.includes(rawId) ? rawId : null;
  return { actionId, reaction };
}

export function parseNeighborProfileJson(raw: string): ParsedNeighborProfile | null {
  const parsed = safeJsonParse(raw);
  if (!isRecord(parsed)) return null;
  const greeting =
    typeof parsed.greeting === 'string'
      ? parsed.greeting.trim().slice(0, 220)
      : typeof parsed.saudacao === 'string'
        ? parsed.saudacao.trim().slice(0, 220)
        : '';
  const alibi =
    typeof parsed.alibi === 'string'
      ? parsed.alibi.trim().slice(0, 240)
      : typeof parsed.historia === 'string'
        ? parsed.historia.trim().slice(0, 240)
        : '';
  const reason =
    typeof parsed.reason === 'string'
      ? parsed.reason.trim().slice(0, 90)
      : typeof parsed.motivo === 'string'
        ? parsed.motivo.trim().slice(0, 90)
        : undefined;

  if (!greeting && !alibi) return null;
  return {
    greeting: greeting || alibi,
    alibi: alibi || greeting,
    ...(reason ? { reason } : {}),
  };
}

export function parsePocketEncounterJson(raw: string): ParsedPocketEncounter | null {
  const parsed = safeJsonParse(raw);
  if (!isRecord(parsed)) return null;
  const title = typeof parsed.title === 'string' ? parsed.title.trim().slice(0, 72) : '';
  const description =
    typeof parsed.description === 'string' ? parsed.description.trim().slice(0, 260) : '';
  const rawChoices = Array.isArray(parsed.choices) ? parsed.choices : [];
  const choices: ParsedPocketChoice[] = [];

  for (const ch of rawChoices) {
    if (!isRecord(ch)) continue;
    const label = typeof ch.label === 'string' ? ch.label.trim().slice(0, 64) : '';
    const outcomeText =
      typeof ch.outcomeText === 'string' ? ch.outcomeText.trim().slice(0, 180) : '';
    if (!label || !outcomeText) continue;
    const rawCoins = typeof ch.coinsDelta === 'number' && Number.isFinite(ch.coinsDelta) ? ch.coinsDelta : 0;
    const rawHeal = typeof ch.healPct === 'number' && Number.isFinite(ch.healPct) ? ch.healPct : 0;
    choices.push({
      label,
      outcomeText,
      coinsDelta: Math.max(-20, Math.min(45, Math.round(rawCoins))),
      healPct: Math.max(0, Math.min(40, Math.round(rawHeal))),
    });
    if (choices.length >= 3) break;
  }

  if (!title || !description || choices.length < 2) return null;
  return { title, description, choices };
}

export function parseDailyChallengeJson(
  raw: string,
  validGameIds: string[]
): ParsedDailyChallenge | null {
  const parsed = safeJsonParse(raw);
  if (!isRecord(parsed)) return null;
  const gameIdRaw = typeof parsed.gameId === 'string' ? parsed.gameId.trim() : '';
  const gameId = validGameIds.includes(gameIdRaw) ? gameIdRaw : validGameIds[0] || '';
  const title = typeof parsed.title === 'string' ? parsed.title.trim().slice(0, 72) : '';
  const goal = typeof parsed.goal === 'string' ? parsed.goal.trim().slice(0, 160) : '';
  const twist = typeof parsed.twist === 'string' ? parsed.twist.trim().slice(0, 160) : '';
  if (!gameId || !title || !goal) return null;
  return {
    gameId,
    title,
    goal,
    twist: twist || 'Sem modificador adicional — jogue no seu ritmo.',
  };
}
