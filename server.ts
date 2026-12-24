import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import driveTokenHandler from './api/drive-token';
import turnCredentialsHandler from './api/turn-credentials';
import pinterestBoardHandler from './api/pinterest-board';

type AllowedRoleplayModel = 'gemma-3-27b-it' | 'gemini-2.5-flash';

const ALLOWED_MODELS = new Set<AllowedRoleplayModel>(['gemma-3-27b-it', 'gemini-2.5-flash']);
const MAX_TEXT_LEN = 16000;
const MAX_IMAGE_BASE64_LEN = 5_600_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractApiError(err: unknown): { status: number; message: string } {
  const obj = isRecord(err) ? err : {};
  const status = typeof obj.status === 'number' ? obj.status : 500;
  const rawMessage = typeof obj.message === 'string' ? obj.message : 'Erro ao consultar a Gemini API.';

  if (status === 429 || rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Limite de requisições atingido (429). Tente novamente em instantes.',
    };
  }
  if (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    rawMessage.includes('API_KEY_INVALID') ||
    rawMessage.includes('PERMISSION_DENIED')
  ) {
    return {
      status: status === 400 ? 400 : 403,
      message: 'Chave Gemini API inválida ou sem permissão. Verifique em Settings > Secrets.',
    };
  }
  return { status, message: rawMessage };
}

interface SanitizedGeneralPrompt {
  prompt: string;
  systemPrompt?: string;
  model: AllowedRoleplayModel;
  expectJson: boolean;
  temperature: number;
  maxOutputTokens: number;
  imageBase64?: string;
  imageMimeType?: string;
}

function sanitizeGeneralPrompt(raw: unknown): SanitizedGeneralPrompt | null {
  if (!isRecord(raw) || typeof raw.prompt !== 'string') return null;
  const prompt = raw.prompt.trim().slice(0, MAX_TEXT_LEN);
  if (!prompt) return null;

  const systemPrompt =
    typeof raw.systemPrompt === 'string' && raw.systemPrompt.trim()
      ? raw.systemPrompt.trim().slice(0, 8000)
      : undefined;

  let imageBase64: string | undefined;
  let imageMimeType: string | undefined;
  if (typeof raw.imageBase64 === 'string' && raw.imageBase64.trim()) {
    const cleanB64 = raw.imageBase64.trim().replace(/^data:[^;]+;base64,/, '');
    if (cleanB64.length > 0 && cleanB64.length <= MAX_IMAGE_BASE64_LEN) {
      imageBase64 = cleanB64;
      imageMimeType =
        typeof raw.imageMimeType === 'string' && /^image\/[a-z0-9.+-]+$/i.test(raw.imageMimeType)
          ? raw.imageMimeType
          : 'image/png';
    }
  }

  const requestedModel: AllowedRoleplayModel = imageBase64
    ? 'gemini-2.5-flash'
    : typeof raw.model === 'string' && ALLOWED_MODELS.has(raw.model as AllowedRoleplayModel)
      ? (raw.model as AllowedRoleplayModel)
      : 'gemma-3-27b-it';

  const expectJson = raw.expectJson === true;
  const temperature =
    typeof raw.temperature === 'number' && Number.isFinite(raw.temperature)
      ? Math.min(1.5, Math.max(0, raw.temperature))
      : expectJson
        ? 0.35
        : 0.7;
  const maxOutputTokens =
    typeof raw.maxOutputTokens === 'number' && Number.isFinite(raw.maxOutputTokens)
      ? Math.min(4096, Math.max(64, Math.round(raw.maxOutputTokens)))
      : 1024;

  return {
    prompt,
    systemPrompt,
    model: requestedModel,
    expectJson,
    temperature,
    maxOutputTokens,
    imageBase64,
    imageMimeType,
  };
}

async function generateGeneralWithSdk(
  ai: GoogleGenAI,
  model: AllowedRoleplayModel,
  opts: SanitizedGeneralPrompt
): Promise<string> {
  const effectiveModel: AllowedRoleplayModel = opts.imageBase64 ? 'gemini-2.5-flash' : model;
  const isGemma = effectiveModel.startsWith('gemma-');
  const foldedUserText =
    isGemma && opts.systemPrompt
      ? `[INSTRUÇÕES]\n${opts.systemPrompt}\n\n[SOLICITAÇÃO]\n${opts.prompt}`
      : opts.prompt;

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
    { text: foldedUserText },
  ];
  if (opts.imageBase64) {
    parts.push({
      inlineData: {
        mimeType: opts.imageMimeType || 'image/png',
        data: opts.imageBase64,
      },
    });
  }

  const response = await ai.models.generateContent({
    model: effectiveModel,
    contents: [{ role: 'user', parts }],
    config: {
      ...(!isGemma && opts.systemPrompt ? { systemInstruction: opts.systemPrompt } : {}),
      ...(!isGemma && opts.expectJson ? { responseMimeType: 'application/json' } : {}),
      temperature: opts.temperature,
      maxOutputTokens: opts.maxOutputTokens,
    },
  });
  return (response.text ?? '').trim();
}

async function startServer(): Promise<void> {
  const app = express();
  const httpServer = http.createServer(app);
  const port = Number(process.env.PORT || 3000);
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const distDir = path.resolve(__dirname, 'dist');

  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()) });
  });

  app.all('/api/drive-token', async (req: Request, res: Response) => {
    await driveTokenHandler(req, res);
  });

  app.all('/api/turn-credentials', async (req: Request, res: Response) => {
    await turnCredentialsHandler(req, res);
  });

  app.all('/api/pinterest-board', async (req: Request, res: Response) => {
    await pinterestBoardHandler(req as never, res as never);
  });

  app.post('/api/ai/generate', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'Chave Gemini API não configurada no servidor. Verifique Settings > Secrets.',
      });
      return;
    }

    const opts = sanitizeGeneralPrompt(req.body);
    if (!opts) {
      res.status(400).json({ error: 'Prompt inválido ou vazio.' });
      return;
    }

    const fallbackModel: AllowedRoleplayModel =
      opts.imageBase64 || opts.model === 'gemma-3-27b-it' ? 'gemini-2.5-flash' : 'gemma-3-27b-it';

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    try {
      const text = await generateGeneralWithSdk(ai, opts.model, opts);
      if (!text) {
        res.status(502).json({ error: 'Resposta vazia do modelo de IA.' });
        return;
      }
      res.json({ text, modelUsed: opts.model, retriedFrom429: false });
    } catch (primaryErr) {
      const parsedPrimary = extractApiError(primaryErr);
      if (parsedPrimary.status === 429 && fallbackModel !== opts.model) {
        try {
          const retryText = await generateGeneralWithSdk(ai, fallbackModel, opts);
          if (retryText) {
            res.json({ text: retryText, modelUsed: fallbackModel, retriedFrom429: true });
            return;
          }
        } catch (retryErr) {
          const parsedRetry = extractApiError(retryErr);
          res.status(parsedRetry.status).json({ error: parsedRetry.message });
          return;
        }
      }
      res.status(parsedPrimary.status).json({ error: parsedPrimary.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/.*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`O-Dirã server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
