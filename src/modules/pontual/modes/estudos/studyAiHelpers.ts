import type { BlackboardPhoto, StudyDocument } from '../../../../core/types/vault';
import { getBlob } from '../../../../core/store/blobDb';
import {
  extractJsonFromAiText,
  requestAiCompletion,
  type AiChatMessage,
} from '../../../../services/aiService';
import { generateId } from '../../../../shared/utils/vaultLogic';

export interface AiStudySummaryResult {
  ok: boolean;
  summary?: string;
  error?: string;
  hint?: string;
}

export interface AiFlashcardDraft {
  id: string;
  front: string;
  back: string;
  hint?: string;
  subject: string;
  sourceTitle: string;
}

export interface AiFlashcardsResult {
  ok: boolean;
  cards?: AiFlashcardDraft[];
  error?: string;
  hint?: string;
}

export type AiFlashcardSourceType = 'doc' | 'blackboard' | 'topic';

export interface GenerateAiFlashcardsParams {
  sourceType: AiFlashcardSourceType;
  doc?: StudyDocument;
  photo?: BlackboardPhoto;
  topic?: string;
  subject?: string;
  count?: number;
}

async function blobToResizedDataUrl(blob: Blob, maxSide = 1280): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas context unavailable');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err);
    };
    img.src = objectUrl;
  });
}

export async function getBlackboardImageDataUrl(
  photo: BlackboardPhoto
): Promise<string | undefined> {
  if (photo.blobId) {
    try {
      const blob = await getBlob(photo.blobId);
      if (blob) {
        return await blobToResizedDataUrl(blob, 1280);
      }
    } catch {
      // Fallback to thumbnail if blob read or resize fails
    }
  }
  return photo.thumbDataUrl || undefined;
}

export function extractStudyDocumentPlainText(doc: StudyDocument, maxChars = 7000): string {
  const parts: string[] = [];
  if (doc.title.trim()) parts.push(`Título: ${doc.title.trim()}`);
  if (doc.subject.trim()) parts.push(`Matéria: ${doc.subject.trim()}`);
  if (doc.date.trim()) parts.push(`Data: ${doc.date.trim()}`);
  if (doc.tags.length > 0) parts.push(`Tags: ${doc.tags.join(', ')}`);

  const blockLines: string[] = [];
  for (const block of doc.blocks) {
    if (block.type === 'divider' || block.type === 'page_break') continue;
    if (block.type === 'table' && block.tableData && block.tableData.length > 0) {
      const rows = block.tableData
        .map((row) => row.map((cell) => cell.trim()).join(' | '))
        .filter((line) => line.replace(/\|/g, '').trim().length > 0);
      if (rows.length > 0) {
        blockLines.push(rows.join('\n'));
      }
      continue;
    }
    const content = (block.content || '').trim();
    if (!content) continue;
    if (block.type === 'h1' || block.type === 'h2' || block.type === 'h3') {
      blockLines.push(`## ${content}`);
    } else if (block.type === 'bullet' || block.type === 'numbered') {
      blockLines.push(`- ${content}`);
    } else if (block.type === 'task') {
      blockLines.push(`[${block.checked ? 'x' : ' '}] ${content}`);
    } else {
      blockLines.push(content);
    }
  }

  if (blockLines.length > 0) {
    parts.push('Conteúdo:\n' + blockLines.join('\n'));
  }

  const combined = parts.join('\n').trim();
  if (combined.length <= maxChars) return combined;
  return `${combined.slice(0, maxChars)}\n[...]`;
}

export async function summarizeBlackboardPhotoWithAi(
  photo: BlackboardPhoto,
  imageDataUrlOverride?: string
): Promise<AiStudySummaryResult> {
  const imageDataUrl = imageDataUrlOverride ?? (await getBlackboardImageDataUrl(photo));
  const contextLines: string[] = [];
  if (photo.subject.trim()) contextLines.push(`Matéria: ${photo.subject.trim()}`);
  if (photo.date.trim()) contextLines.push(`Data da aula: ${photo.date.trim()}`);
  if (photo.caption?.trim()) contextLines.push(`Legenda: ${photo.caption.trim()}`);
  if (photo.notes?.trim()) contextLines.push(`Notas atuais: ${photo.notes.trim()}`);

  const userPrompt = imageDataUrl
    ? [
        'Analise a imagem desta lousa/quadro de aula e gere um resumo de estudo estruturado e limpo em português.',
        contextLines.length > 0 ? `Contexto informado:\n${contextLines.join('\n')}` : '',
        'Formato desejado:',
        '- 1 linha com o tema principal',
        '- Lista curta com os pontos-chave, definições, fórmulas ou etapas visíveis na lousa',
        '- Seja objetivo, fiel ao que está escrito e sem saudações ou texto introdutório.',
      ]
        .filter(Boolean)
        .join('\n\n')
    : [
        'Não foi possível anexar a imagem da lousa; gere um resumo de estudo estruturado e conciso em português com base apenas nos metadados abaixo.',
        contextLines.join('\n') || 'Sem metadados adicionais.',
        'Retorne apenas o resumo estruturado em tópicos curtos, sem saudações.',
      ].join('\n\n');

  const messages: AiChatMessage[] = [
    {
      role: 'system',
      content:
        'Você é um assistente de estudos objetivo. Gere resumos claros, organizados e prontos para revisão em português do Brasil, sem introduções desnecessárias.',
    },
    {
      role: 'user',
      content: userPrompt,
      ...(imageDataUrl ? { imageDataUrl } : {}),
    },
  ];

  const result = await requestAiCompletion({
    messages,
    temperature: 0.35,
    maxTokens: 700,
    timeoutMs: 60000,
  });

  if (!result.ok) {
    return { ok: false, error: result.message, hint: result.hint };
  }

  return { ok: true, summary: result.text.trim() };
}

export async function summarizeStudyDocumentWithAi(
  doc: StudyDocument
): Promise<AiStudySummaryResult> {
  const plainText = extractStudyDocumentPlainText(doc);
  if (!plainText) {
    return {
      ok: false,
      error: 'Adicione um título ou conteúdo nos blocos antes de gerar o resumo.',
    };
  }

  const messages: AiChatMessage[] = [
    {
      role: 'system',
      content:
        'Você é um assistente de estudos objetivo. Sintetize anotações acadêmicas em um resumo estruturado, limpo e direto em português do Brasil, sem saudações ou comentários meta.',
    },
    {
      role: 'user',
      content: [
        'Gere um resumo conciso e estruturado do material de estudo abaixo (ideal para o campo de resumo do documento).',
        'Use no máximo 1 frase de síntese seguida de 2 a 5 tópicos curtos com os conceitos essenciais.',
        '',
        plainText,
      ].join('\n'),
    },
  ];

  const result = await requestAiCompletion({
    messages,
    temperature: 0.3,
    maxTokens: 500,
    timeoutMs: 45000,
  });

  if (!result.ok) {
    return { ok: false, error: result.message, hint: result.hint };
  }

  return { ok: true, summary: result.text.trim() };
}

interface RawFlashcardPayload {
  front?: unknown;
  back?: unknown;
  hint?: unknown;
  pergunta?: unknown;
  resposta?: unknown;
  dica?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseAiFlashcardsResponse(
  rawText: string,
  subject: string,
  sourceTitle: string
): AiFlashcardDraft[] {
  const parsed = extractJsonFromAiText<unknown>(rawText);
  let items: unknown[] = [];

  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (isRecord(parsed)) {
    if (Array.isArray(parsed.cards)) {
      items = parsed.cards;
    } else if (Array.isArray(parsed.flashcards)) {
      items = parsed.flashcards;
    }
  }

  const drafts: AiFlashcardDraft[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    if (!isRecord(item)) continue;
    const raw = item as RawFlashcardPayload;
    const frontRaw =
      typeof raw.front === 'string'
        ? raw.front
        : typeof raw.pergunta === 'string'
          ? raw.pergunta
          : '';
    const backRaw =
      typeof raw.back === 'string'
        ? raw.back
        : typeof raw.resposta === 'string'
          ? raw.resposta
          : '';
    const hintRaw =
      typeof raw.hint === 'string'
        ? raw.hint
        : typeof raw.dica === 'string'
          ? raw.dica
          : '';

    const front = frontRaw.trim();
    const back = backRaw.trim();
    const hint = hintRaw.trim();

    if (!front || !back || front.toLowerCase() === back.toLowerCase()) continue;
    const dedupeKey = `${front.toLowerCase()}::${back.slice(0, 60).toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    drafts.push({
      id: generateId('aifc'),
      front,
      back,
      ...(hint ? { hint } : {}),
      subject: subject.trim() || 'Estudos',
      sourceTitle: sourceTitle.trim() || 'IA',
    });
  }

  return drafts;
}

export async function generateFlashcardsWithAi(
  params: GenerateAiFlashcardsParams
): Promise<AiFlashcardsResult> {
  const count = Math.max(2, Math.min(12, Math.round(params.count ?? 6)));
  let subject = params.subject?.trim() || 'Estudos';
  let sourceTitle = 'Tópico IA';
  let imageDataUrl: string | undefined;
  let sourceContext = '';

  if (params.sourceType === 'doc') {
    if (!params.doc) {
      return { ok: false, error: 'Selecione um material de estudo.' };
    }
    subject = params.doc.subject.trim() || subject;
    sourceTitle = params.doc.title.trim() || 'Material de estudo';
    sourceContext = extractStudyDocumentPlainText(params.doc, 6500);
    if (!sourceContext) {
      return { ok: false, error: 'O material selecionado ainda não possui conteúdo.' };
    }
  } else if (params.sourceType === 'blackboard') {
    if (!params.photo) {
      return { ok: false, error: 'Selecione uma foto de lousa.' };
    }
    subject = params.photo.subject.trim() || subject;
    sourceTitle =
      params.photo.caption?.trim() || `Lousa ${params.photo.subject || params.photo.date}`;
    imageDataUrl = await getBlackboardImageDataUrl(params.photo);
    const meta = [
      `Matéria: ${subject}`,
      params.photo.date ? `Data: ${params.photo.date}` : '',
      params.photo.caption?.trim() ? `Legenda: ${params.photo.caption.trim()}` : '',
      params.photo.notes?.trim() ? `Resumo/Notas da lousa:\n${params.photo.notes.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    sourceContext = meta;
    if (!imageDataUrl && !params.photo.notes?.trim() && !params.photo.caption?.trim()) {
      return {
        ok: false,
        error: 'A lousa selecionada não possui imagem nem anotações disponíveis.',
      };
    }
  } else {
    const topic = params.topic?.trim() || '';
    if (!topic) {
      return { ok: false, error: 'Digite um tópico ou conteúdo para gerar os flashcards.' };
    }
    sourceTitle = topic.length > 48 ? `${topic.slice(0, 48).trim()}…` : topic;
    sourceContext = `Matéria: ${subject}\nTópico solicitado:\n${topic}`;
  }

  const userContent = [
    `Crie exatamente ${count} flashcards de estudo de alta qualidade em português do Brasil com base no conteúdo ${imageDataUrl ? 'da imagem da lousa e contexto' : ''} abaixo.`,
    'Regras:',
    '- Cada flashcard deve ter uma pergunta clara e objetiva na frente ("front"), uma resposta direta e completa no verso ("back") e uma dica curta opcional ("hint").',
    '- Evite perguntas triviais ou repetitivas; priorize conceitos-chave, definições, relações de causa/efeito e fórmulas.',
    '- Responda APENAS com JSON válido no formato:',
    '{"cards":[{"front":"...","back":"...","hint":"..."}]}',
    '',
    sourceContext,
  ].join('\n');

  const messages: AiChatMessage[] = [
    {
      role: 'system',
      content:
        'Você é um tutor especialista em aprendizagem ativa e repetição espaçada (FSRS). Retorne exclusivamente JSON válido no formato {"cards":[{"front":"...","back":"...","hint":"..."}]}.',
    },
    {
      role: 'user',
      content: userContent,
      ...(imageDataUrl ? { imageDataUrl } : {}),
    },
  ];

  const result = await requestAiCompletion({
    messages,
    temperature: 0.4,
    maxTokens: 1400,
    timeoutMs: 60000,
    responseFormat: 'json',
  });

  if (!result.ok) {
    return { ok: false, error: result.message, hint: result.hint };
  }

  const cards = parseAiFlashcardsResponse(result.text, subject, sourceTitle);
  if (cards.length === 0) {
    return {
      ok: false,
      error: 'A IA não retornou flashcards no formato esperado.',
      hint: 'Tente novamente ou use um modelo com melhor suporte a JSON.',
    };
  }

  return { ok: true, cards };
}
