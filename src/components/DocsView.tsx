import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { ProviderKey } from '../shared/models';
import type { AppLang, CopyBundle } from '../lib/i18n';

interface DocsViewProps {
  providerStatus: Record<ProviderKey, boolean>;
  lang: AppLang;
  copy: CopyBundle;
}

type CodeLang = 'curl' | 'python' | 'node';

const PROVIDER_META: Array<{ key: ProviderKey; label: string; envName: string; modelsCovered: string }> = [
  { key: 'gemini', label: 'Add Cat Core (Live)', envName: 'GEMINI_API_KEY', modelsCovered: 'Add Cat 4.3, Add Cat 4.6, Add Cat 5.3, Cat Chat 4.6, Cat 5.0' },
  { key: 'openrouter', label: 'OpenRouter Upstream', envName: 'OPENROUTER_API_KEY', modelsCovered: 'Optional external fallback routing' },
  { key: 'anthropic', label: 'Anthropic Direct', envName: 'ANTHROPIC_API_KEY', modelsCovered: 'Optional direct upstream' },
  { key: 'openai', label: 'OpenAI Direct', envName: 'OPENAI_API_KEY', modelsCovered: 'Optional direct upstream' },
  { key: 'deepseek', label: 'DeepSeek Direct', envName: 'DEEPSEEK_API_KEY', modelsCovered: 'Optional direct upstream' },
];

export function DocsView({ providerStatus, lang, copy }: DocsViewProps) {
  const [codeLang, setCodeLang] = useState<CodeLang>('curl');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const baseUrl = `${window.location.origin}/api/v1`;

  const snippets: Record<CodeLang, string> = {
    curl: `curl ${baseUrl}/chat/completions \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer sk-addcat-ai-YOUR_KEY" \\
  -d '{
    "model": "add-cat/4.6",
    "stream": false,
    "messages": [
      { "role": "user", "content": "Explain API gateways in 2 sentences." }
    ]
  }'`,
    python: `from openai import OpenAI

client = OpenAI(
    base_url="${baseUrl}",
    api_key="sk-addcat-ai-YOUR_KEY",
)

completion = client.chat.completions.create(
    model="add-cat/5.3",
    messages=[{"role": "user", "content": "Hello from Python!"}],
)

print(completion.choices[0].message.content)`,
    node: `import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "${baseUrl}",
  apiKey: process.env.OMNIROUTER_API_KEY,
});

const stream = await client.chat.completions.create({
  model: "add-cat/5.0",
  stream: true,
  messages: [{ role: "user", content: "Write a concise haiku." }],
});

for await (const chunk of stream) {
  process.stdout.write(chunk.choices[0]?.delta?.content || "");
}`,
  };

  const handleCopy = async (text: string, marker: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(marker);
    setTimeout(() => setCopiedKey((prev) => (prev === marker ? null : prev)), 1500);
  };

  return (
    <div className="w-full px-5 py-6 md:px-10 md:py-8">
      <h1 className="text-[28px] font-semibold leading-none tracking-tight text-white md:text-[32px]">
        {copy.docsTitle}
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-[#a1a1aa]">{copy.docsSubtitle}</p>

      {/* Base URL bar */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1f1f23] bg-[#0e0e11] px-4 py-3">
        <div>
          <span className="text-xs text-[#71717a]">{copy.endpointUrl}</span>
          <p className="mt-0.5 font-mono text-sm text-white" dir="ltr">
            {baseUrl}
          </p>
        </div>
        <button
          type="button"
          onClick={() => handleCopy(baseUrl, 'base-url')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272a] bg-[#161619] px-3 py-1.5 text-xs text-[#e4e4e7] hover:bg-[#1e1e23]"
        >
          {copiedKey === 'base-url' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copiedKey === 'base-url' ? copy.copied : 'Copy'}</span>
        </button>
      </div>

      {/* Code examples */}
      <div className="mt-8">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-[#242429] bg-[#111114] p-0.5">
            {(['curl', 'python', 'node'] as CodeLang[]).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setCodeLang(item)}
                className={`rounded-md px-3 py-1 text-xs font-medium uppercase transition-colors ${
                  codeLang === item
                    ? 'bg-[#27272a] text-white'
                    : 'text-[#71717a] hover:text-[#d4d4d8]'
                }`}
              >
                {item}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => handleCopy(snippets[codeLang], 'snippet')}
            className="inline-flex items-center gap-1.5 text-xs text-[#a1a1aa] hover:text-white"
          >
            {copiedKey === 'snippet' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedKey === 'snippet' ? copy.copied : 'Copy'}</span>
          </button>
        </div>

        <pre
          className="overflow-x-auto rounded-xl border border-[#1f1f23] bg-[#070709] p-4 font-mono text-xs leading-relaxed text-[#d4d4d8]"
          dir="ltr"
        >
          {snippets[codeLang]}
        </pre>
      </div>

      {/* Upstream provider readiness */}
      <div className="mt-10">
        <h2 className="text-base font-semibold text-white">
          {lang === 'ar' ? 'حالة مزودي المنبع (Server Secrets)' : 'Upstream Provider Routing'}
        </h2>
        <p className="mt-1 text-xs text-[#a1a1aa]">
          {lang === 'ar'
            ? 'أضف أي مفتاح مزود إضافي في لوحة الأسرار (Settings > Secrets) لتفعيل التوجيه المباشر لنماذجه تلقائياً.'
            : 'Add optional upstream provider keys in Settings > Secrets to activate live routing for those model families.'}
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-[#1c1c20] text-xs font-medium text-[#a1a1aa]">
                <th className="py-3 pe-4 text-start font-medium">{lang === 'ar' ? 'المزود' : 'Provider'}</th>
                <th className="px-3 py-3 text-start font-medium">{lang === 'ar' ? 'متغير البيئة' : 'Server Env Variable'}</th>
                <th className="px-3 py-3 text-start font-medium">{lang === 'ar' ? 'النماذج المدعومة' : 'Models Routed'}</th>
                <th className="py-3 ps-3 text-end font-medium">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
              </tr>
            </thead>
            <tbody>
              {PROVIDER_META.map((item) => {
                const active = providerStatus[item.key];
                return (
                  <tr key={item.key} className="border-b border-[#18181c]">
                    <td className="py-3.5 pe-4 text-sm font-medium text-white">{item.label}</td>
                    <td className="px-3 py-3.5 font-mono text-xs text-[#a1a1aa]" dir="ltr">
                      {item.envName}
                    </td>
                    <td className="px-3 py-3.5 text-xs text-[#a1a1aa]">{item.modelsCovered}</td>
                    <td
                      className={`py-3.5 ps-3 text-end text-xs font-medium ${
                        active ? 'text-emerald-400' : 'text-[#71717a]'
                      }`}
                    >
                      {active ? copy.liveNow : copy.needsSecret}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
