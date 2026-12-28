import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AppLang, CopyBundle } from '../lib/i18n';

export interface UsageLogDoc {
  id: string;
  ownerId: string;
  apiKeyId: string;
  apiKeyPrefix: string;
  modelId: string;
  provider: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd: number;
  latencyMs: number;
  statusCode: number;
  createdAtMs: number;
}

interface ActivityViewProps {
  user: User | null;
  logs: UsageLogDoc[];
  onSignIn: () => void;
  lang: AppLang;
  copy: CopyBundle;
}

export function ActivityView({ user, logs, onSignIn, lang, copy }: ActivityViewProps) {
  const stats = useMemo(() => {
    const totalRequests = logs.length;
    const totalTokens = logs.reduce((sum, l) => sum + l.totalTokens, 0);
    const totalSpend = logs.reduce((sum, l) => sum + l.costUsd, 0);
    const avgLatency =
      totalRequests > 0
        ? Math.round(logs.reduce((sum, l) => sum + l.latencyMs, 0) / totalRequests)
        : 0;
    return { totalRequests, totalTokens, totalSpend, avgLatency };
  }, [logs]);

  const chartData = useMemo(() => {
    const byModel = new Map<string, number>();
    for (const log of logs) {
      const short = log.modelId.split('/')[1] || log.modelId;
      byModel.set(short, (byModel.get(short) || 0) + log.totalTokens);
    }
    return Array.from(byModel.entries()).map(([model, tokens]) => ({
      model,
      tokens,
    }));
  }, [logs]);

  if (!user) {
    return (
      <div className="w-full px-5 py-10 md:px-10">
        <div className="max-w-lg rounded-xl border border-[#1f1f23] bg-[#0e0e11] p-8">
          <Activity className="h-6 w-6 text-[#a1a1aa]" aria-hidden="true" />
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
        {copy.activityTitle}
      </h1>
      <p className="mt-2 text-sm text-[#a1a1aa]">{copy.activitySubtitle}</p>

      {/* Clean KPI strip */}
      <div className="mt-6 grid grid-cols-2 gap-4 border-y border-[#1c1c20] py-5 lg:grid-cols-4 tabular-nums">
        <div>
          <div className="text-xs text-[#71717a]">{copy.totalRequests}</div>
          <div className="mt-1 text-2xl font-semibold text-white">
            {stats.totalRequests.toLocaleString()}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#71717a]">{copy.totalTokens}</div>
          <div className="mt-1 text-2xl font-semibold text-white">
            {stats.totalTokens.toLocaleString()}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#71717a]">{copy.totalSpend}</div>
          <div className="mt-1 text-2xl font-semibold text-white">
            ${stats.totalSpend.toFixed(6)}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#71717a]">{copy.avgLatency}</div>
          <div className="mt-1 text-2xl font-semibold text-white">{stats.avgLatency}ms</div>
        </div>
      </div>

      {logs.length === 0 ? (
        <div className="mt-8 rounded-xl border border-[#1f1f23] bg-[#0e0e11] p-10 text-center text-sm text-[#a1a1aa]">
          {copy.noActivity}
        </div>
      ) : (
        <>
          {chartData.length > 0 && (
            <div className="mt-8 rounded-xl border border-[#1f1f23] bg-[#0e0e11] p-5">
              <h2 className="mb-4 text-xs font-medium text-[#a1a1aa]">
                {lang === 'ar' ? 'الرموز حسب النموذج' : 'Tokens by Model'}
              </h2>
              <div className="h-[220px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid stroke="#1c1c20" vertical={false} />
                    <XAxis
                      dataKey="model"
                      tick={{ fill: '#a1a1aa', fontSize: 11 }}
                      axisLine={{ stroke: '#27272a' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#71717a', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111114',
                        border: '1px solid #27272a',
                        borderRadius: '8px',
                        color: '#fff',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="tokens" fill="#e4e4e7" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="mt-8 overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse">
              <thead>
                <tr className="border-b border-[#1c1c20] text-xs font-medium text-[#a1a1aa]">
                  <th className="py-3 pe-4 text-start font-medium">{lang === 'ar' ? 'الوقت' : 'Time'}</th>
                  <th className="px-3 py-3 text-start font-medium">{lang === 'ar' ? 'النموذج' : 'Model'}</th>
                  <th className="px-3 py-3 text-start font-medium">{lang === 'ar' ? 'المزود' : 'Provider'}</th>
                  <th className="px-3 py-3 text-end font-medium">{copy.totalTokens}</th>
                  <th className="px-3 py-3 text-end font-medium">{copy.totalSpend}</th>
                  <th className="px-3 py-3 text-end font-medium">{lang === 'ar' ? 'الزمن' : 'Latency'}</th>
                  <th className="py-3 ps-3 text-end font-medium">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="tabular-nums text-sm">
                {logs.map((log) => (
                  <tr key={log.id} className="border-b border-[#18181c] hover:bg-[#111114]">
                    <td className="py-3 pe-4 font-mono text-xs text-[#a1a1aa]">
                      {new Date(log.createdAtMs).toLocaleTimeString()}
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-white">{log.modelId}</td>
                    <td className="px-3 py-3 text-xs text-[#a1a1aa]">{log.provider}</td>
                    <td className="px-3 py-3 text-end text-[#e4e4e7]">
                      {log.totalTokens.toLocaleString()}
                    </td>
                    <td className="px-3 py-3 text-end text-[#e4e4e7]">
                      ${log.costUsd.toFixed(6)}
                    </td>
                    <td className="px-3 py-3 text-end text-[#a1a1aa]">{log.latencyMs}ms</td>
                    <td
                      className={`py-3 ps-3 text-end font-mono text-xs ${
                        log.statusCode < 400 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {log.statusCode}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
