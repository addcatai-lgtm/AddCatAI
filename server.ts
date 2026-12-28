import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import cors from 'cors';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  UNIFIED_MODELS,
  calculateCostUsd,
  findModelById,
  type AIModelSpec,
  type ProviderKey,
} from './src/shared/models.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

// Load Firebase projectId for ID token audience verification
let FIREBASE_PROJECT_ID = '';
try {
  const cfgRaw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
  const cfg = JSON.parse(cfgRaw) as { projectId?: string };
  FIREBASE_PROJECT_ID = cfg.projectId || '';
} catch {
  FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || '';
}

// Shared server-side Gemini client (API key stays strictly on the server)
const geminiClient = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface RegisteredKeyRecord {
  id: string;
  ownerId: string;
  keyHash: string;
  keyPrefix: string;
  name: string;
  status: 'active' | 'revoked';
  creditLimitUsd: number;
  totalRequests: number;
  totalTokens: number;
  totalSpendUsd: number;
}

// In-memory SHA-256 hash verifier registry (raw plaintext API keys are never stored)
const keyRegistry = new Map<string, RegisteredKeyRecord>();

// Cached Google public JWKs for Firebase ID token RS256 verification
interface JwkCache {
  keys: Array<Record<string, unknown> & { kid?: string }>;
  expiresAt: number;
}
let jwkCache: JwkCache = { keys: [], expiresAt: 0 };

async function getFirebasePublicKeys(): Promise<Array<Record<string, unknown> & { kid?: string }>> {
  const now = Date.now();
  if (jwkCache.keys.length > 0 && jwkCache.expiresAt > now) {
    return jwkCache.keys;
  }
  const resp = await fetch(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Failed to fetch Firebase public verification keys');
  }
  const data = (await resp.json()) as { keys?: Array<Record<string, unknown> & { kid?: string }> };
  const keys = Array.isArray(data.keys) ? data.keys : [];
  jwkCache = { keys, expiresAt: now + 3600_000 };
  return keys;
}

function base64UrlToBuffer(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseUser | null> {
  if (!token || !FIREBASE_PROJECT_ID) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;

  try {
    const header = JSON.parse(base64UrlToBuffer(headerB64).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;

    const payload = JSON.parse(base64UrlToBuffer(payloadB64).toString('utf8')) as {
      iss?: string;
      aud?: string;
      sub?: string;
      exp?: number;
      email?: string;
      email_verified?: boolean;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (!payload.sub || typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;

    const keys = await getFirebasePublicKeys();
    const matchedJwk = keys.find((k) => k.kid === header.kid);
    if (!matchedJwk) return null;

    const publicKey = crypto.createPublicKey({
      key: matchedJwk as crypto.JsonWebKey,
      format: 'jwk',
    });

    const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
    const signature = base64UrlToBuffer(sigB64);
    const verified = crypto.verify('RSA-SHA256', signingInput, publicKey, signature);
    if (!verified) return null;

    return {
      uid: payload.sub,
      email: payload.email || '',
      emailVerified: Boolean(payload.email_verified),
    };
  } catch {
    return null;
  }
}

function sha256Hex(raw: string): string {
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
}

function extractBearerToken(req: Request): string {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return '';
  if (!header.toLowerCase().startsWith('bearer ')) return '';
  return header.slice(7).trim();
}

function getProviderAvailability(): Record<ProviderKey, boolean> {
  return {
    gemini: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
    openai: Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim().length > 0),
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim().length > 0),
    deepseek: Boolean(process.env.DEEPSEEK_API_KEY && process.env.DEEPSEEK_API_KEY.trim().length > 0),
    openrouter: Boolean(process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_API_KEY.trim().length > 0),
  };
}

function isModelLive(model: AIModelSpec, status: Record<ProviderKey, boolean>): boolean {
  if (model.upstreamType === 'gemini') return status.gemini;
  if (model.upstreamType === 'openai') return status.openai || status.openrouter;
  if (model.upstreamType === 'anthropic') return status.anthropic || status.openrouter;
  if (model.upstreamType === 'deepseek') return status.deepseek || status.openrouter;
  return status.openrouter;
}

function getMissingEnvHint(model: AIModelSpec): string {
  if (model.upstreamType === 'gemini') return 'GEMINI_API_KEY';
  if (model.upstreamType === 'openai') return 'OPENAI_API_KEY or OPENROUTER_API_KEY';
  if (model.upstreamType === 'anthropic') return 'ANTHROPIC_API_KEY or OPENROUTER_API_KEY';
  if (model.upstreamType === 'deepseek') return 'DEEPSEEK_API_KEY or OPENROUTER_API_KEY';
  return 'OPENROUTER_API_KEY';
}

function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

interface ChatMessageInput {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

function normalizeMessages(raw: unknown): ChatMessageInput[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 60) return null;
  const normalized: ChatMessageInput[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') return null;
    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;
    if (role !== 'system' && role !== 'user' && role !== 'assistant') return null;
    if (typeof content !== 'string' || content.trim().length === 0) return null;
    if (content.length > 24000) return null;
    normalized.push({ role, content: content.trim() });
  }
  return normalized;
}

function buildGeminiPromptInput(messages: ChatMessageInput[]): {
  systemInstruction: string | undefined;
  promptText: string;
} {
  const systemParts = messages.filter((m) => m.role === 'system').map((m) => m.content);
  const dialogue = messages.filter((m) => m.role !== 'system');
  const promptText =
    dialogue.length === 1 && dialogue[0].role === 'user'
      ? dialogue[0].content
      : dialogue
          .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
          .join('\n\n');
  return {
    systemInstruction: systemParts.length > 0 ? systemParts.join('\n\n') : undefined,
    promptText,
  };
}

function writeSseChunk(res: Response, payload: unknown): void {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

async function handleModelExecution(
  res: Response,
  model: AIModelSpec,
  messages: ChatMessageInput[],
  stream: boolean,
  keyRecord: RegisteredKeyRecord | null
): Promise<void> {
  const startedAt = Date.now();
  const availability = getProviderAvailability();
  const completionId = `chatcmpl-${crypto.randomBytes(12).toString('hex')}`;
  const createdTs = Math.floor(Date.now() / 1000);

  if (!isModelLive(model, availability)) {
    res.status(503).json({
      error: {
        message: `Provider for ${model.id} is not configured on this server. Add ${getMissingEnvHint(model)} in Settings > Secrets, or choose a live model such as add-cat/4.6 or add-cat/5.3.`,
        type: 'provider_not_configured',
        code: 'provider_not_configured',
        required_secret: getMissingEnvHint(model),
      },
    });
    return;
  }

  const promptJoined = messages.map((m) => m.content).join('\n');
  const promptTokens = estimateTokens(promptJoined);

  const recordUsage = (completionText: string, pTokens: number, cTokens: number, routedProvider: string) => {
    const totalTokens = pTokens + cTokens;
    const costUsd = calculateCostUsd(model, pTokens, cTokens);
    const latencyMs = Date.now() - startedAt;
    if (keyRecord) {
      keyRecord.totalRequests += 1;
      keyRecord.totalTokens += totalTokens;
      keyRecord.totalSpendUsd = Number((keyRecord.totalSpendUsd + costUsd).toFixed(6));
    }
    return { totalTokens, costUsd, latencyMs, routedProvider, completionText };
  };

  // Route 1: Built-in live Gemini server-side SDK (@google/genai Interactions API)
  if (model.upstreamType === 'gemini') {
    const { systemInstruction, promptText } = buildGeminiPromptInput(messages);

    if (stream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      let fullOutput = '';
      try {
        const sdkStream = await geminiClient.interactions.create({
          model: model.upstreamModelId,
          input: promptText,
          ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
          ...(model.upstreamModelId === 'gemini-helium' && model.thinkingLevel
            ? { generation_config: { thinking_level: model.thinkingLevel } }
            : {}),
          stream: true,
          store: false,
        });

        for await (const event of sdkStream) {
          if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
            fullOutput += event.delta.text;
            writeSseChunk(res, {
              id: completionId,
              object: 'chat.completion.chunk',
              created: createdTs,
              model: model.id,
              choices: [
                {
                  index: 0,
                  delta: { content: event.delta.text },
                  finish_reason: null,
                },
              ],
            });
          }
        }

        const cTokens = estimateTokens(fullOutput);
        const meta = recordUsage(fullOutput, promptTokens, cTokens, 'Google AI');

        writeSseChunk(res, {
          id: completionId,
          object: 'chat.completion.chunk',
          created: createdTs,
          model: model.id,
          choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
          usage: {
            prompt_tokens: promptTokens,
            completion_tokens: cTokens,
            total_tokens: meta.totalTokens,
          },
          omnirouter: {
            provider: meta.routedProvider,
            cost_usd: meta.costUsd,
            latency_ms: meta.latencyMs,
          },
        });
        res.write('data: [DONE]\n\n');
        res.end();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Upstream Gemini stream failed';
        writeSseChunk(res, {
          error: {
            message,
            type: 'upstream_error',
          },
        });
        res.write('data: [DONE]\n\n');
        res.end();
      }
      return;
    }

    try {
      const interaction = await geminiClient.interactions.create({
        model: model.upstreamModelId,
        input: promptText,
        ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
        ...(model.upstreamModelId === 'gemini-helium' && model.thinkingLevel
          ? { generation_config: { thinking_level: model.thinkingLevel } }
          : {}),
        store: false,
      });

      const outputText = interaction.output_text ?? '';
      const cTokens = estimateTokens(outputText);
      const meta = recordUsage(outputText, promptTokens, cTokens, 'Google AI');

      res.json({
        id: completionId,
        object: 'chat.completion',
        created: createdTs,
        model: model.id,
        choices: [
          {
            index: 0,
            message: {
              role: 'assistant',
              content: outputText,
            },
            finish_reason: 'stop',
          },
        ],
        usage: {
          prompt_tokens: promptTokens,
          completion_tokens: cTokens,
          total_tokens: meta.totalTokens,
        },
        omnirouter: {
          provider: meta.routedProvider,
          cost_usd: meta.costUsd,
          latency_ms: meta.latencyMs,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Upstream Gemini request failed';
      res.status(502).json({
        error: {
          message,
          type: 'upstream_error',
        },
      });
    }
    return;
  }

  // Route 2: Direct Anthropic forwarding when ANTHROPIC_API_KEY is configured
  if (model.upstreamType === 'anthropic' && availability.anthropic) {
    try {
      const systemContent = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
      const anthropicMsgs = messages
        .filter((m) => m.role !== 'system')
        .map((m) => ({ role: m.role, content: m.content }));

      const resp = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': process.env.ANTHROPIC_API_KEY as string,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: model.upstreamModelId,
          max_tokens: 2048,
          ...(systemContent ? { system: systemContent } : {}),
          messages: anthropicMsgs,
        }),
      });

      const data = (await resp.json()) as {
        content?: Array<{ type: string; text?: string }>;
        usage?: { input_tokens?: number; output_tokens?: number };
        error?: { message?: string };
      };
      if (!resp.ok) {
        res.status(resp.status).json({ error: { message: data.error?.message || 'Anthropic request failed', type: 'upstream_error' } });
        return;
      }

      const outputText = (data.content || [])
        .filter((c) => c.type === 'text' && typeof c.text === 'string')
        .map((c) => c.text)
        .join('');
      const pTokens = data.usage?.input_tokens ?? promptTokens;
      const cTokens = data.usage?.output_tokens ?? estimateTokens(outputText);
      const meta = recordUsage(outputText, pTokens, cTokens, 'Anthropic');

      if (stream) {
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.flushHeaders?.();
        writeSseChunk(res, {
          id: completionId,
          object: 'chat.completion.chunk',
          created: createdTs,
          model: model.id,
          choices: [{ index: 0, delta: { content: outputText }, finish_reason: 'stop' }],
          usage: { prompt_tokens: pTokens, completion_tokens: cTokens, total_tokens: meta.totalTokens },
          omnirouter: { provider: meta.routedProvider, cost_usd: meta.costUsd, latency_ms: meta.latencyMs },
        });
        res.write('data: [DONE]\n\n');
        res.end();
        return;
      }

      res.json({
        id: completionId,
        object: 'chat.completion',
        created: createdTs,
        model: model.id,
        choices: [{ index: 0, message: { role: 'assistant', content: outputText }, finish_reason: 'stop' }],
        usage: { prompt_tokens: pTokens, completion_tokens: cTokens, total_tokens: meta.totalTokens },
        omnirouter: { provider: meta.routedProvider, cost_usd: meta.costUsd, latency_ms: meta.latencyMs },
      });
    } catch (err) {
      res.status(502).json({ error: { message: err instanceof Error ? err.message : 'Anthropic error', type: 'upstream_error' } });
    }
    return;
  }

  // Route 3: OpenAI / DeepSeek / OpenRouter OpenAI-compatible forwarding
  let targetUrl = 'https://openrouter.ai/api/v1/chat/completions';
  let targetKey = process.env.OPENROUTER_API_KEY || '';
  let targetModel = model.id;
  let routedLabel = 'OpenRouter Upstream';

  if (model.upstreamType === 'openai' && availability.openai) {
    targetUrl = 'https://api.openai.com/v1/chat/completions';
    targetKey = process.env.OPENAI_API_KEY as string;
    targetModel = model.upstreamModelId;
    routedLabel = 'OpenAI';
  } else if (model.upstreamType === 'deepseek' && availability.deepseek) {
    targetUrl = 'https://api.deepseek.com/chat/completions';
    targetKey = process.env.DEEPSEEK_API_KEY as string;
    targetModel = model.upstreamModelId;
    routedLabel = 'DeepSeek';
  }

  try {
    const resp = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${targetKey}`,
      },
      body: JSON.stringify({
        model: targetModel,
        messages,
        stream: false,
      }),
    });

    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      error?: { message?: string };
    };
    if (!resp.ok) {
      res.status(resp.status).json({ error: { message: data.error?.message || 'Upstream provider error', type: 'upstream_error' } });
      return;
    }

    const outputText = data.choices?.[0]?.message?.content || '';
    const pTokens = data.usage?.prompt_tokens ?? promptTokens;
    const cTokens = data.usage?.completion_tokens ?? estimateTokens(outputText);
    const meta = recordUsage(outputText, pTokens, cTokens, routedLabel);

    if (stream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.flushHeaders?.();
      writeSseChunk(res, {
        id: completionId,
        object: 'chat.completion.chunk',
        created: createdTs,
        model: model.id,
        choices: [{ index: 0, delta: { content: outputText }, finish_reason: 'stop' }],
        usage: { prompt_tokens: pTokens, completion_tokens: cTokens, total_tokens: meta.totalTokens },
        omnirouter: { provider: meta.routedProvider, cost_usd: meta.costUsd, latency_ms: meta.latencyMs },
      });
      res.write('data: [DONE]\n\n');
      res.end();
      return;
    }

    res.json({
      id: completionId,
      object: 'chat.completion',
      created: createdTs,
      model: model.id,
      choices: [{ index: 0, message: { role: 'assistant', content: outputText }, finish_reason: 'stop' }],
      usage: { prompt_tokens: pTokens, completion_tokens: cTokens, total_tokens: meta.totalTokens },
      omnirouter: { provider: meta.routedProvider, cost_usd: meta.costUsd, latency_ms: meta.latencyMs },
    });
  } catch (err) {
    res.status(502).json({ error: { message: err instanceof Error ? err.message : 'Upstream forwarding failed', type: 'upstream_error' } });
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Health & upstream readiness (booleans only, never secrets)
  app.get('/api/providers/status', (_req, res) => {
    const status = getProviderAvailability();
    res.json({
      providers: status,
      liveModelCount: UNIFIED_MODELS.filter((m) => isModelLive(m, status)).length,
      totalModelCount: UNIFIED_MODELS.length,
    });
  });

  // Register a hashed API key (requires verified Firebase ID token)
  app.post('/api/keys/register', async (req, res) => {
    const idToken = extractBearerToken(req);
    const user = await verifyFirebaseIdToken(idToken);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Valid verified sign-in required.' });
      return;
    }
    const { id, keyHash, keyPrefix, name, creditLimitUsd } = req.body as Partial<RegisteredKeyRecord>;
    if (
      typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(id) ||
      typeof keyHash !== 'string' || !/^[a-f0-9]{64}$/.test(keyHash) ||
      typeof keyPrefix !== 'string' || keyPrefix.length < 8 || keyPrefix.length > 40 ||
      typeof name !== 'string' || name.trim().length === 0 || name.length > 80 ||
      typeof creditLimitUsd !== 'number' || !Number.isFinite(creditLimitUsd) || creditLimitUsd < 0
    ) {
      res.status(400).json({ error: 'Invalid API key registration payload.' });
      return;
    }

    keyRegistry.set(keyHash, {
      id,
      ownerId: user.uid,
      keyHash,
      keyPrefix,
      name: name.trim(),
      status: 'active',
      creditLimitUsd,
      totalRequests: 0,
      totalTokens: 0,
      totalSpendUsd: 0,
    });

    res.status(201).json({ ok: true, id, keyPrefix });
  });

  // Sync user's active key hashes from Firestore metadata into memory verifier
  app.post('/api/keys/sync', async (req, res) => {
    const idToken = extractBearerToken(req);
    const user = await verifyFirebaseIdToken(idToken);
    if (!user) {
      res.status(401).json({ error: 'Valid sign-in required.' });
      return;
    }
    const { keys } = req.body as { keys?: unknown };
    if (!Array.isArray(keys) || keys.length > 100) {
      res.status(400).json({ error: 'Invalid keys array.' });
      return;
    }
    let synced = 0;
    for (const k of keys) {
      if (!k || typeof k !== 'object') continue;
      const rec = k as Partial<RegisteredKeyRecord>;
      if (
        typeof rec.id !== 'string' ||
        typeof rec.keyHash !== 'string' || !/^[a-f0-9]{64}$/.test(rec.keyHash) ||
        typeof rec.keyPrefix !== 'string' ||
        typeof rec.name !== 'string' ||
        (rec.status !== 'active' && rec.status !== 'revoked')
      ) {
        continue;
      }
      const existing = keyRegistry.get(rec.keyHash);
      if (existing && existing.ownerId !== user.uid) continue;
      keyRegistry.set(rec.keyHash, {
        id: rec.id,
        ownerId: user.uid,
        keyHash: rec.keyHash,
        keyPrefix: rec.keyPrefix,
        name: rec.name.slice(0, 80),
        status: existing?.status === 'revoked' ? 'revoked' : rec.status,
        creditLimitUsd: typeof rec.creditLimitUsd === 'number' ? Math.max(0, rec.creditLimitUsd) : 10,
        totalRequests: Math.max(existing?.totalRequests ?? 0, typeof rec.totalRequests === 'number' ? rec.totalRequests : 0),
        totalTokens: Math.max(existing?.totalTokens ?? 0, typeof rec.totalTokens === 'number' ? rec.totalTokens : 0),
        totalSpendUsd: Math.max(existing?.totalSpendUsd ?? 0, typeof rec.totalSpendUsd === 'number' ? rec.totalSpendUsd : 0),
      });
      synced += 1;
    }
    res.json({ ok: true, synced });
  });

  // Revoke key hash immediately on server
  app.post('/api/keys/revoke', async (req, res) => {
    const idToken = extractBearerToken(req);
    const user = await verifyFirebaseIdToken(idToken);
    if (!user) {
      res.status(401).json({ error: 'Valid sign-in required.' });
      return;
    }
    const { keyHash } = req.body as { keyHash?: unknown };
    if (typeof keyHash !== 'string' || !/^[a-f0-9]{64}$/.test(keyHash)) {
      res.status(400).json({ error: 'Invalid key hash.' });
      return;
    }
    const existing = keyRegistry.get(keyHash);
    if (existing && existing.ownerId !== user.uid) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    if (existing) {
      existing.status = 'revoked';
    }
    res.json({ ok: true });
  });

  // Public OpenAI-compatible API surface (/api/v1/*) authenticated solely via Bearer API key (no cookies)
  const v1Router = express.Router();
  v1Router.use(cors({ origin: true, credentials: false, allowedHeaders: ['Content-Type', 'Authorization'] }));

  v1Router.get('/models', (_req, res) => {
    const status = getProviderAvailability();
    res.json({
      object: 'list',
      data: UNIFIED_MODELS.map((m) => ({
        id: m.id,
        object: 'model',
        created: Math.floor(new Date(m.releasedAt).getTime() / 1000),
        owned_by: m.author.toLowerCase(),
        name: m.name,
        context_length: m.contextLength,
        zero_data_retention: m.zeroDataRetention,
        live: isModelLive(m, status),
        pricing: {
          prompt: (m.inputPricePer1M / 1_000_000).toFixed(8),
          completion: (m.outputPricePer1M / 1_000_000).toFixed(8),
        },
      })),
    });
  });

  v1Router.post('/chat/completions', async (req, res) => {
    const apiKey = extractBearerToken(req);
    if (!apiKey || !apiKey.startsWith('sk-addcat-ai-')) {
      res.status(401).json({
        error: {
          message: 'Missing or invalid API key. Pass Authorization: Bearer sk-addcat-ai-...',
          type: 'authentication_error',
          code: 'invalid_api_key',
        },
      });
      return;
    }

    const keyHash = sha256Hex(apiKey);
    const keyRecord = keyRegistry.get(keyHash);
    if (!keyRecord || keyRecord.status !== 'active') {
      res.status(401).json({
        error: {
          message: 'API key not found or has been revoked. Generate or sync an active key in the Add Cat dashboard.',
          type: 'authentication_error',
          code: 'invalid_api_key',
        },
      });
      return;
    }

    if (keyRecord.creditLimitUsd > 0 && keyRecord.totalSpendUsd >= keyRecord.creditLimitUsd) {
      res.status(402).json({
        error: {
          message: 'API key credit limit reached.',
          type: 'billing_error',
          code: 'credit_limit_exceeded',
        },
      });
      return;
    }

    const { model: modelId, messages: rawMessages, stream = false } = req.body as {
      model?: unknown;
      messages?: unknown;
      stream?: unknown;
    };

    if (typeof modelId !== 'string') {
      res.status(400).json({ error: { message: 'Field "model" is required.', type: 'invalid_request_error' } });
      return;
    }

    const model = findModelById(modelId);
    if (!model) {
      res.status(404).json({
        error: {
          message: `Unknown model "${modelId}". Call GET /api/v1/models for available models.`,
          type: 'invalid_request_error',
          code: 'model_not_found',
        },
      });
      return;
    }

    const messages = normalizeMessages(rawMessages);
    if (!messages) {
      res.status(400).json({
        error: {
          message: 'Field "messages" must be a non-empty array of { role, content } objects.',
          type: 'invalid_request_error',
        },
      });
      return;
    }

    await handleModelExecution(res, model, messages, Boolean(stream), keyRecord);
  });

  app.use('/api/v1', v1Router);

  // Playground execution endpoint (accepts verified Firebase ID token OR valid API key)
  app.post('/api/playground/chat', async (req, res) => {
    const token = extractBearerToken(req);
    let keyRecord: RegisteredKeyRecord | null = null;
    if (token.startsWith('sk-addcat-ai-')) {
      const rec = keyRegistry.get(sha256Hex(token));
      if (!rec || rec.status !== 'active') {
        res.status(401).json({ error: { message: 'API key invalid or revoked.' } });
        return;
      }
      keyRecord = rec;
    } else {
      const user = await verifyFirebaseIdToken(token);
      if (!user) {
        res.status(401).json({ error: { message: 'Please sign in with Google to run live playground requests.' } });
        return;
      }
    }

    const { model: modelId, messages: rawMessages, stream = true } = req.body as {
      model?: unknown;
      messages?: unknown;
      stream?: unknown;
    };

    if (typeof modelId !== 'string') {
      res.status(400).json({ error: { message: 'Model ID is required.' } });
      return;
    }

    const model = findModelById(modelId);
    if (!model) {
      res.status(404).json({ error: { message: `Unknown model "${modelId}".` } });
      return;
    }

    const messages = normalizeMessages(rawMessages);
    if (!messages) {
      res.status(400).json({ error: { message: 'Valid messages array required.' } });
      return;
    }

    await handleModelExecution(res, model, messages, Boolean(stream), keyRecord);
  });

  // Mount Vite middleware in development or serve static build in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Add Cat server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Add Cat server:', err);
  process.exit(1);
});
