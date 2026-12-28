import type { ProviderKey } from '../shared/models';

export interface ProviderStatusResponse {
  providers: Record<ProviderKey, boolean>;
  liveModelCount: number;
  totalModelCount: number;
}

export interface StreamCompletionMeta {
  provider: string;
  costUsd: number;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export async function fetchProviderStatus(): Promise<ProviderStatusResponse> {
  const resp = await fetch('/api/providers/status');
  if (!resp.ok) {
    throw new Error('Failed to load provider readiness');
  }
  return (await resp.json()) as ProviderStatusResponse;
}

export async function registerKeyOnServer(
  idToken: string,
  payload: {
    id: string;
    keyHash: string;
    keyPrefix: string;
    name: string;
    creditLimitUsd: number;
  }
): Promise<void> {
  const resp = await fetch('/api/keys/register', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    const err = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to register key on gateway');
  }
}

export async function syncKeysOnServer(
  idToken: string,
  keys: Array<{
    id: string;
    keyHash: string;
    keyPrefix: string;
    name: string;
    status: 'active' | 'revoked';
    creditLimitUsd: number;
    totalRequests: number;
    totalTokens: number;
    totalSpendUsd: number;
  }>
): Promise<void> {
  const resp = await fetch('/api/keys/sync', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ keys }),
  });
  if (!resp.ok) {
    const err = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to sync keys with gateway');
  }
}

export async function revokeKeyOnServer(idToken: string, keyHash: string): Promise<void> {
  const resp = await fetch('/api/keys/revoke', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ keyHash }),
  });
  if (!resp.ok) {
    const err = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to revoke key on gateway');
  }
}

export async function streamPlaygroundCompletion(options: {
  bearerToken: string;
  model: string;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  onDelta: (chunk: string) => void;
}): Promise<{ text: string; meta: StreamCompletionMeta }> {
  const resp = await fetch('/api/playground/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${options.bearerToken}`,
    },
    body: JSON.stringify({
      model: options.model,
      messages: options.messages,
      stream: true,
    }),
  });

  if (!resp.ok) {
    const errBody = (await resp.json().catch(() => ({}))) as {
      error?: { message?: string };
    };
    throw new Error(errBody.error?.message || `Gateway returned HTTP ${resp.status}`);
  }

  const reader = resp.body?.getReader();
  if (!reader) {
    throw new Error('Streaming response body unavailable');
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';
  let meta: StreamCompletionMeta = {
    provider: 'Add Cat',
    costUsd: 0,
    latencyMs: 0,
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const dataStr = line.slice(5).trim();
      if (!dataStr || dataStr === '[DONE]') continue;

      const parsed = JSON.parse(dataStr) as {
        error?: { message?: string };
        choices?: Array<{ delta?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
        omnirouter?: { provider?: string; cost_usd?: number; latency_ms?: number };
      };

      if (parsed.error?.message) {
        throw new Error(parsed.error.message);
      }

      const delta = parsed.choices?.[0]?.delta?.content;
      if (delta) {
        text += delta;
        options.onDelta(delta);
      }

      if (parsed.usage) {
        meta.promptTokens = parsed.usage.prompt_tokens ?? meta.promptTokens;
        meta.completionTokens = parsed.usage.completion_tokens ?? meta.completionTokens;
        meta.totalTokens = parsed.usage.total_tokens ?? meta.totalTokens;
      }
      if (parsed.omnirouter) {
        meta.provider = parsed.omnirouter.provider ?? meta.provider;
        meta.costUsd = parsed.omnirouter.cost_usd ?? meta.costUsd;
        meta.latencyMs = parsed.omnirouter.latency_ms ?? meta.latencyMs;
      }
    }
  }

  return { text, meta };
}
