import { useState } from 'react';
import { Check, Copy, KeyRound, Plus, Trash2, XCircle } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AppLang, CopyBundle } from '../lib/i18n';

export interface ApiKeyDoc {
  id: string;
  ownerId: string;
  name: string;
  keyPrefix: string;
  keyHash: string;
  status: 'active' | 'revoked';
  creditLimitUsd: number;
  totalRequests: number;
  totalTokens: number;
  totalSpendUsd: number;
}

interface KeysViewProps {
  user: User | null;
  keys: ApiKeyDoc[];
  loading: boolean;
  onSignIn: () => void;
  onCreateKey: (name: string, creditLimitUsd: number) => Promise<string>;
  onRevokeKey: (keyDoc: ApiKeyDoc) => Promise<void>;
  onDeleteKey: (keyDoc: ApiKeyDoc) => Promise<void>;
  lang: AppLang;
  copy: CopyBundle;
}

export function KeysView({
  user,
  keys,
  loading,
  onSignIn,
  onCreateKey,
  onRevokeKey,
  onDeleteKey,
  lang,
  copy,
}: KeysViewProps) {
  const [name, setName] = useState('');
  const [creditLimit, setCreditLimit] = useState('25');
  const [creating, setCreating] = useState(false);
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const limitNum = Number(creditLimit);
    if (!Number.isFinite(limitNum) || limitNum < 0 || limitNum > 100000) {
      setError(lang === 'ar' ? 'أدخل حداً رقمياً صالحاً.' : 'Enter a valid numeric credit limit.');
      return;
    }
    setError(null);
    setCreating(true);
    try {
      const rawKey = await onCreateKey(trimmed, limitNum);
      setRevealedSecret(rawKey);
      setName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create API key.');
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async () => {
    if (!revealedSecret) return;
    await navigator.clipboard.writeText(revealedSecret);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  if (!user) {
    return (
      <div className="w-full px-5 py-10 md:px-10">
        <div className="max-w-lg rounded-xl border border-[#1f1f23] bg-[#0e0e11] p-8">
          <KeyRound className="h-6 w-6 text-[#a1a1aa]" aria-hidden="true" />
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
    <div className="w-full px-5 py-6 md:px-10 md:py-8">
      <h1 className="text-[28px] font-semibold leading-none tracking-tight text-white md:text-[32px]">
        {copy.keysTitle}
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-[#a1a1aa]">{copy.keysSubtitle}</p>

      {/* One-time revealed key banner */}
      {revealedSecret && (
        <div className="mt-6 rounded-xl border border-emerald-500/30 bg-[#0d1411] p-5">
          <p className="text-xs font-medium text-emerald-300">{copy.keyOnceWarning}</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <code
              className="flex-1 min-w-[240px] overflow-x-auto rounded-lg border border-[#27272a] bg-[#070709] px-3 py-2 font-mono text-xs text-white"
              dir="ltr"
            >
              {revealedSecret}
            </code>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-black transition-colors hover:bg-zinc-200"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? copy.copied : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={() => setRevealedSecret(null)}
              className="rounded-lg border border-[#27272a] px-3 py-2 text-xs text-[#a1a1aa] hover:text-white"
            >
              {copy.close}
            </button>
          </div>
        </div>
      )}

      {/* Create key form */}
      <form
        onSubmit={handleSubmit}
        className="mt-6 flex flex-wrap items-end gap-3 border-b border-[#1c1c20] pb-6"
      >
        <div className="flex-1 min-w-[220px]">
          <label className="mb-1.5 block text-xs text-[#a1a1aa]">
            {lang === 'ar' ? 'اسم المفتاح' : 'Name'}
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            placeholder={copy.keyNamePlaceholder}
            required
            className="w-full rounded-lg border border-[#242429] bg-[#111114] px-3 py-2 text-sm text-white placeholder-[#71717a] outline-none focus:border-[#3f3f46]"
          />
        </div>
        <div className="w-44">
          <label className="mb-1.5 block text-xs text-[#a1a1aa]">{copy.creditLimitLabel}</label>
          <input
            type="number"
            min="0"
            max="100000"
            step="1"
            value={creditLimit}
            onChange={(e) => setCreditLimit(e.target.value)}
            className="w-full rounded-lg border border-[#242429] bg-[#111114] px-3 py-2 text-sm text-white tabular-nums outline-none focus:border-[#3f3f46]"
          />
        </div>
        <button
          type="submit"
          disabled={creating || !name.trim()}
          className="inline-flex h-[38px] items-center gap-1.5 rounded-lg bg-white px-4 text-sm font-semibold text-black transition-colors hover:bg-zinc-200 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{copy.createKey}</span>
        </button>
      </form>

      {error && <p className="mt-3 text-xs text-red-400">{error}</p>}

      {/* Keys list */}
      {loading ? (
        <div className="mt-6 space-y-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded-lg bg-[#111114]" />
          ))}
        </div>
      ) : keys.length === 0 ? (
        <div className="mt-8 rounded-xl border border-[#1f1f23] bg-[#0e0e11] p-10 text-center">
          <h2 className="text-sm font-semibold text-white">{copy.noKeysTitle}</h2>
          <p className="mt-1.5 text-xs text-[#a1a1aa]">{copy.noKeysDesc}</p>
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse">
            <thead>
              <tr className="border-b border-[#1c1c20] text-xs font-medium text-[#a1a1aa]">
                <th className="py-3 pe-4 text-start font-medium">{lang === 'ar' ? 'الاسم' : 'Name'}</th>
                <th className="px-3 py-3 text-start font-medium">{lang === 'ar' ? 'المفتاح' : 'Key'}</th>
                <th className="px-3 py-3 text-start font-medium">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                <th className="px-3 py-3 text-end font-medium">{copy.totalRequests}</th>
                <th className="px-3 py-3 text-end font-medium">{copy.totalSpend}</th>
                <th className="py-3 ps-3 text-end font-medium">{lang === 'ar' ? 'إجراء' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {keys.map((k) => (
                <tr key={k.id} className="border-b border-[#18181c] hover:bg-[#111114]">
                  <td className="py-3.5 pe-4 text-sm font-medium text-white">{k.name}</td>
                  <td className="px-3 py-3.5 font-mono text-xs text-[#a1a1aa]" dir="ltr">
                    {k.keyPrefix}
                  </td>
                  <td
                    className={`px-3 py-3.5 text-xs font-medium ${
                      k.status === 'active' ? 'text-emerald-400' : 'text-[#71717a]'
                    }`}
                  >
                    {k.status === 'active' ? copy.active : copy.revoked}
                  </td>
                  <td className="px-3 py-3.5 text-end text-sm text-[#e4e4e7]">
                    {k.totalRequests.toLocaleString()}
                  </td>
                  <td className="px-3 py-3.5 text-end text-sm text-[#e4e4e7]">
                    ${k.totalSpendUsd.toFixed(4)} / ${k.creditLimitUsd}
                  </td>
                  <td className="py-3.5 ps-3 text-end">
                    <div className="inline-flex items-center gap-2">
                      {k.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => onRevokeKey(k)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#27272a] px-2.5 py-1 text-xs text-[#d4d4d8] hover:border-amber-500/40 hover:text-amber-300"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{copy.revokeKey}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteKey(k)}
                        aria-label={copy.deleteKey}
                        className="inline-flex items-center gap-1 rounded-md border border-[#27272a] px-2.5 py-1 text-xs text-[#a1a1aa] hover:border-red-500/40 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
