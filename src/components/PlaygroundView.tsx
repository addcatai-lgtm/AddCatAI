import { useEffect, useRef, useState } from 'react';
import { Send, Trash2, Terminal } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AIModelSpec, ProviderKey } from '../shared/models';
import { streamPlaygroundCompletion, type StreamCompletionMeta } from '../lib/apiClient';
import type { AppLang, CopyBundle } from '../lib/i18n';
import { isModelLiveClient } from './ModelsView';

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  modelId: string;
  meta?: StreamCompletionMeta;
  error?: boolean;
}

interface PlaygroundViewProps {
  user: User | null;
  models: AIModelSpec[];
  providerStatus: Record<ProviderKey, boolean>;
  initialModelId: string;
  compareModelIds: string[] | null;
  onClearCompare: () => void;
  onSignIn: () => void;
  onLogUsage: (entry: {
    modelId: string;
    provider: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    costUsd: number;
    latencyMs: number;
    statusCode: number;
  }) => Promise<void>;
  lang: AppLang;
  copy: CopyBundle;
}

export function PlaygroundView({
  user,
  models,
  providerStatus,
  initialModelId,
  compareModelIds,
  onClearCompare,
  onSignIn,
  onLogUsage,
  lang,
  copy,
}: PlaygroundViewProps) {
  const [selectedModelId, setSelectedModelId] = useState(initialModelId || 'add-cat/4.6');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [showSystem, setShowSystem] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [compareResults, setCompareResults] = useState<
    Array<{ modelId: string; content: string; meta?: StreamCompletionMeta; error?: string; loading: boolean }>
  >([]);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialModelId) {
      setSelectedModelId(initialModelId);
    }
  }, [initialModelId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streaming]);

  const activeModel = models.find((m) => m.id === selectedModelId) || models[0];
  const isCompareMode = Boolean(compareModelIds && compareModelIds.length > 0);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const prompt = input.trim();
    if (!prompt || streaming || !user) return;

    setInput('');
    setStreaming(true);

    try {
      const idToken = await user.getIdToken();

      if (isCompareMode && compareModelIds) {
        setCompareResults(
          compareModelIds.map((modelId) => ({
            modelId,
            content: '',
            loading: true,
          }))
        );

        await Promise.all(
          compareModelIds.map(async (modelId) => {
            try {
              const payloadMsgs: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];
              if (systemPrompt.trim()) {
                payloadMsgs.push({ role: 'system', content: systemPrompt.trim() });
              }
              payloadMsgs.push({ role: 'user', content: prompt });

              const result = await streamPlaygroundCompletion({
                bearerToken: idToken,
                model: modelId,
                messages: payloadMsgs,
                onDelta: (chunk) => {
                  setCompareResults((prev) =>
                    prev.map((item) =>
                      item.modelId === modelId ? { ...item, content: item.content + chunk } : item
                    )
                  );
                },
              });

              setCompareResults((prev) =>
                prev.map((item) =>
                  item.modelId === modelId ? { ...item, meta: result.meta, loading: false } : item
                )
              );

              await onLogUsage({
                modelId,
                provider: result.meta.provider,
                promptTokens: result.meta.promptTokens,
                completionTokens: result.meta.completionTokens,
                totalTokens: result.meta.totalTokens,
                costUsd: result.meta.costUsd,
                latencyMs: result.meta.latencyMs,
                statusCode: 200,
              });
            } catch (err) {
              setCompareResults((prev) =>
                prev.map((item) =>
                  item.modelId === modelId
                    ? {
                        ...item,
                        loading: false,
                        error: err instanceof Error ? err.message : 'Request failed',
                      }
                    : item
                )
              );
            }
          })
        );
        return;
      }

      const userTurn: ChatTurn = {
        id: `u_${Date.now()}`,
        role: 'user',
        content: prompt,
        modelId: selectedModelId,
      };
      const assistantId = `a_${Date.now()}`;
      const assistantTurn: ChatTurn = {
        id: assistantId,
        role: 'assistant',
        content: '',
        modelId: selectedModelId,
      };

      const historyForApi: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];
      if (systemPrompt.trim()) {
        historyForApi.push({ role: 'system', content: systemPrompt.trim() });
      }
      for (const turn of messages) {
        if (!turn.error && turn.content.trim()) {
          historyForApi.push({ role: turn.role, content: turn.content });
        }
      }
      historyForApi.push({ role: 'user', content: prompt });

      setMessages((prev) => [...prev, userTurn, assistantTurn]);

      try {
        const result = await streamPlaygroundCompletion({
          bearerToken: idToken,
          model: selectedModelId,
          messages: historyForApi,
          onDelta: (chunk) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + chunk } : m))
            );
          },
        });

        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, meta: result.meta } : m))
        );

        await onLogUsage({
          modelId: selectedModelId,
          provider: result.meta.provider,
          promptTokens: result.meta.promptTokens,
          completionTokens: result.meta.completionTokens,
          totalTokens: result.meta.totalTokens,
          costUsd: result.meta.costUsd,
          latencyMs: result.meta.latencyMs,
          statusCode: 200,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Request failed.';
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content: msg, error: true } : m))
        );
      }
    } finally {
      setStreaming(false);
    }
  };

  if (!user) {
    return (
      <div className="w-full px-5 py-10 md:px-10">
        <div className="max-w-lg rounded-xl border border-[#1f1f23] bg-[#0e0e11] p-8">
          <Terminal className="h-6 w-6 text-[#a1a1aa]" aria-hidden="true" />
          <h1 className="mt-4 text-xl font-semibold text-white">{copy.signInRequiredTitle}</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#a1a1aa]">{copy.signInRequiredDesc}</p>
          <button
            type="button"
            onClick={onSignIn}
            className="mt-6 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-black transition-colors hover:bg-zinc-200"
          >
            {copy.signIn}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-60px)] flex-col px-5 py-5 md:px-10 md:py-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1c1c20] pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            {isCompareMode ? copy.compareTitle : copy.playgroundTitle}
          </h1>
          <p className="mt-1 text-xs text-[#a1a1aa]">{copy.playgroundSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isCompareMode ? (
            <button
              type="button"
              onClick={() => {
                setCompareResults([]);
                onClearCompare();
              }}
              className="rounded-lg border border-[#27272a] bg-[#141417] px-3 py-1.5 text-xs text-[#d4d4d8] hover:bg-[#1c1c21]"
            >
              {lang === 'ar' ? 'العودة للوضع الفردي' : 'Exit Compare'}
            </button>
          ) : (
            <select
              value={selectedModelId}
              onChange={(e) => setSelectedModelId(e.target.value)}
              className="rounded-lg border border-[#242429] bg-[#111114] px-3 py-1.5 text-xs font-medium text-white outline-none focus:border-[#3f3f46]"
            >
              {models.map((m) => {
                const live = isModelLiveClient(m, providerStatus);
                return (
                  <option key={m.id} value={m.id} className="bg-[#111114] text-white">
                    {m.name} {live ? `(${copy.liveNow})` : `(${copy.needsSecret})`}
                  </option>
                );
              })}
            </select>
          )}

          <button
            type="button"
            onClick={() => setShowSystem((s) => !s)}
            className={`rounded-lg border px-3 py-1.5 text-xs transition-colors ${
              showSystem
                ? 'border-[#3f3f46] bg-[#1c1c21] text-white'
                : 'border-[#242429] bg-[#111114] text-[#a1a1aa] hover:text-white'
            }`}
          >
            {copy.systemPrompt}
          </button>

          <button
            type="button"
            onClick={() => {
              setMessages([]);
              setCompareResults([]);
            }}
            aria-label={copy.clearChat}
            className="inline-flex items-center gap-1 rounded-lg border border-[#242429] bg-[#111114] px-3 py-1.5 text-xs text-[#a1a1aa] hover:text-white"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{copy.clearChat}</span>
          </button>
        </div>
      </div>

      {showSystem && (
        <div className="mt-3">
          <textarea
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            rows={2}
            placeholder={
              lang === 'ar'
                ? 'مثال: أجب بإيجاز ووضوح باللغة العربية.'
                : 'e.g. You are a concise senior engineer.'
            }
            className="w-full rounded-lg border border-[#242429] bg-[#0e0e11] px-3 py-2 text-xs text-white placeholder-[#71717a] outline-none focus:border-[#3f3f46]"
          />
        </div>
      )}

      {/* Output area */}
      <div className="mt-4 flex-1 overflow-y-auto pr-1">
        {isCompareMode && compareModelIds ? (
          <div className={`grid grid-cols-1 gap-4 ${compareModelIds.length === 2 ? 'md:grid-cols-2' : 'lg:grid-cols-3'}`}>
            {compareModelIds.map((mId) => {
              const m = models.find((item) => item.id === mId);
              const res = compareResults.find((item) => item.modelId === mId);
              return (
                <div key={mId} className="flex min-h-[260px] flex-col rounded-xl border border-[#1f1f23] bg-[#0e0e11] p-4">
                  <div className="flex items-center justify-between gap-2 border-b border-[#1c1c20] pb-2.5">
                    <span className="truncate text-xs font-semibold text-white">{m?.name || mId}</span>
                    {res?.meta && (
                      <span className="shrink-0 font-mono text-[11px] text-[#71717a] tabular-nums">
                        {res.meta.latencyMs}ms · {res.meta.totalTokens} tok
                      </span>
                    )}
                  </div>
                  <div className="mt-3 flex-1 whitespace-pre-wrap text-sm leading-relaxed text-[#e4e4e7]">
                    {res?.error ? (
                      <span className="text-xs text-red-400">{res.error}</span>
                    ) : res?.content ? (
                      res.content
                    ) : res?.loading ? (
                      <span className="text-xs text-[#71717a]">{copy.sending}</span>
                    ) : (
                      <span className="text-xs text-[#52525b]">
                        {lang === 'ar' ? 'أرسل سؤالاً للمقارنة المباشرة.' : 'Send a prompt below to compare live output.'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center">
            <div className="max-w-md">
              <p className="text-sm font-medium text-[#d4d4d8]">
                {activeModel?.name}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#71717a]">
                {isModelLiveClient(activeModel, providerStatus)
                  ? lang === 'ar'
                    ? 'النموذج متصل ويعمل مباشرة. اكتب رسالتك في الأسفل لتجربة البث الحقيقي.'
                    : 'This model is live on the server gateway. Send a message below to stream a real response.'
                  : lang === 'ar'
                    ? 'هذا النموذج يحتاج إضافة مفتاح المزود الخاص به في إعدادات الأسرار، أو اختر Add Cat 4.6.'
                    : 'This model awaits its upstream provider secret in Settings > Secrets. Switch to Add Cat 4.6 for immediate live output.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {messages.map((turn) => (
              <div
                key={turn.id}
                className={`rounded-xl border p-4 ${
                  turn.role === 'user'
                    ? 'border-[#27272a] bg-[#141418]'
                    : turn.error
                      ? 'border-red-500/30 bg-[#170e0e]'
                      : 'border-[#1f1f23] bg-[#0e0e11]'
                }`}
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#71717a]">
                  <span className="font-medium text-[#a1a1aa]">
                    {turn.role === 'user' ? (lang === 'ar' ? 'أنت' : 'You') : turn.modelId}
                  </span>
                  {turn.meta && (
                    <span className="font-mono text-[11px] tabular-nums">
                      {turn.meta.totalTokens} tok · ${turn.meta.costUsd.toFixed(6)} · {turn.meta.latencyMs}ms
                    </span>
                  )}
                </div>
                <div className={`whitespace-pre-wrap text-sm leading-relaxed ${turn.error ? 'text-red-300' : 'text-[#f4f4f5]'}`}>
                  {turn.content || (streaming ? '...' : '')}
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* Composer */}
      <form onSubmit={handleSend} className="mt-4 flex items-end gap-2 border-t border-[#1c1c20] pt-4">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          rows={2}
          placeholder={copy.promptPlaceholder}
          className="flex-1 resize-none rounded-xl border border-[#242429] bg-[#111114] px-3.5 py-2.5 text-sm text-white placeholder-[#71717a] outline-none focus:border-[#3f3f46]"
        />
        <button
          type="submit"
          disabled={streaming || !input.trim()}
          className="inline-flex h-[44px] items-center gap-2 whitespace-nowrap shrink-0 rounded-xl bg-white px-4 text-sm font-semibold text-black transition-colors hover:bg-zinc-200 disabled:opacity-40"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          <span>{streaming ? copy.sending : copy.send}</span>
        </button>
      </form>
    </div>
  );
}
