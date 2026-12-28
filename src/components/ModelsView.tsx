import { useMemo, useState } from 'react';
import {
  Check,
  ChevronsUpDown,
  Copy,
  LayoutGrid,
  List,
  Scale,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { formatPrice, type AIModelSpec, type ProviderKey } from '../shared/models';
import type { AppLang, CopyBundle } from '../lib/i18n';
import { AuthorGlyph } from './AuthorGlyph';

type SortOption = 'newest' | 'popular' | 'cheapest' | 'context';
type ViewMode = 'table' | 'grid';

interface ModelsViewProps {
  models: AIModelSpec[];
  providerStatus: Record<ProviderKey, boolean>;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  zdrOnly: boolean;
  selectedProviders: string[];
  selectedAuthors: string[];
  onClearFilters: () => void;
  onTryModel: (modelId: string) => void;
  onRunComparePrompt: (modelIds: string[]) => void;
  lang: AppLang;
  copy: CopyBundle;
}

export function isModelLiveClient(
  model: AIModelSpec,
  status: Record<ProviderKey, boolean>
): boolean {
  if (model.upstreamType === 'gemini') return status.gemini;
  if (model.upstreamType === 'openai') return status.openai || status.openrouter;
  if (model.upstreamType === 'anthropic') return status.anthropic || status.openrouter;
  if (model.upstreamType === 'deepseek') return status.deepseek || status.openrouter;
  return status.openrouter;
}

export function ModelsView({
  models,
  providerStatus,
  searchQuery,
  onSearchChange,
  zdrOnly,
  selectedProviders,
  selectedAuthors,
  onClearFilters,
  onTryModel,
  onRunComparePrompt,
  lang,
  copy,
}: ModelsViewProps) {
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [selectedModel, setSelectedModel] = useState<AIModelSpec | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([
    'add-cat/4.6',
    'add-cat/5.3',
  ]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredModels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = models.filter((m) => {
      if (zdrOnly && !m.zeroDataRetention) return false;
      if (selectedProviders.length > 0 && !selectedProviders.includes(m.provider)) return false;
      if (selectedAuthors.length > 0 && !selectedAuthors.includes(m.author)) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.author.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    if (sortBy === 'newest') {
      sorted.sort((a, b) => b.releasedAt.localeCompare(a.releasedAt));
    } else if (sortBy === 'popular') {
      sorted.sort((a, b) => b.weeklyTokensNumeric - a.weeklyTokensNumeric);
    } else if (sortBy === 'cheapest') {
      sorted.sort((a, b) => a.inputPricePer1M - b.inputPricePer1M);
    } else if (sortBy === 'context') {
      sorted.sort((a, b) => b.contextLength - a.contextLength);
    }
    return sorted;
  }, [models, searchQuery, zdrOnly, selectedProviders, selectedAuthors, sortBy]);

  const handleCopy = async (text: string, marker: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(marker);
    setTimeout(() => setCopiedId((prev) => (prev === marker ? null : prev)), 1500);
  };

  const toggleCompareId = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const comparedModels = useMemo(
    () => compareIds.map((id) => models.find((m) => m.id === id)).filter(Boolean) as AIModelSpec[],
    [compareIds, models]
  );

  const hasFilters =
    Boolean(searchQuery.trim()) ||
    zdrOnly ||
    selectedProviders.length > 0 ||
    selectedAuthors.length > 0;

  return (
    <div className="w-full px-5 py-6 md:px-10 md:py-8">
      {/* Header row matching the attached OpenRouter directory */}
      <div className="flex flex-wrap items-center gap-3 md:gap-4">
        <h1 className="text-[28px] font-semibold leading-none tracking-tight text-white md:text-[32px]">
          {copy.modelsTitle}
        </h1>

        <div className="relative flex-1 min-w-[200px] max-w-[420px]">
          <Search
            className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717a] start-3"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={copy.modelsSearchPlaceholder}
            className="w-full rounded-lg border border-[#242429] bg-[#111114] py-2 pe-3 ps-9 text-sm text-white placeholder-[#71717a] outline-none transition-colors focus:border-[#3f3f46]"
          />
        </div>

        <div className="ms-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCompareOpen(true)}
            className="inline-flex h-9 items-center gap-2 whitespace-nowrap shrink-0 rounded-lg border border-[#242429] bg-[#141417] px-3.5 text-sm font-medium text-[#e4e4e7] transition-colors hover:border-[#3f3f46] hover:bg-[#1c1c21]"
          >
            <Scale className="h-4 w-4 text-[#a1a1aa]" aria-hidden="true" />
            <span>{copy.compare}</span>
          </button>

          <div
            className="inline-flex h-9 items-center rounded-lg border border-[#242429] bg-[#111114] p-0.5"
            role="group"
            aria-label="Layout view"
          >
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Table view"
              className={`inline-flex h-7 w-8 items-center justify-center rounded-md transition-colors ${
                viewMode === 'table'
                  ? 'bg-[#27272a] text-white'
                  : 'text-[#71717a] hover:text-[#d4d4d8]'
              }`}
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`inline-flex h-7 w-8 items-center justify-center rounded-md transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[#27272a] text-white'
                  : 'text-[#71717a] hover:text-[#d4d4d8]'
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Sub-header row: count + sort */}
      <div className="mt-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-sm text-[#a1a1aa] tabular-nums">
          <span>{copy.modelsCount(filteredModels.length)}</span>
          {hasFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="text-xs text-[#a1a1aa] underline decoration-[#52525b] underline-offset-4 transition-colors hover:text-white"
            >
              {copy.clearFilters}
            </button>
          )}
        </div>

        <label className="relative inline-flex items-center">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="appearance-none bg-transparent pe-5 text-sm font-medium text-[#d4d4d8] outline-none transition-colors hover:text-white cursor-pointer"
          >
            <option value="newest" className="bg-[#111114] text-white">
              {copy.sortNewest}
            </option>
            <option value="popular" className="bg-[#111114] text-white">
              {copy.sortPopular}
            </option>
            <option value="cheapest" className="bg-[#111114] text-white">
              {copy.sortCheapest}
            </option>
            <option value="context" className="bg-[#111114] text-white">
              {copy.sortContext}
            </option>
          </select>
          <ChevronsUpDown
            className="pointer-events-none h-3.5 w-3.5 text-[#71717a] absolute end-0"
            aria-hidden="true"
          />
        </label>
      </div>

      {/* Empty state */}
      {filteredModels.length === 0 ? (
        <div className="mt-10 rounded-xl border border-[#1f1f23] bg-[#0e0e11] p-10 text-center">
          <p className="text-sm text-[#a1a1aa]">
            {lang === 'ar'
              ? 'لا توجد نماذج مطابقة للبحث أو الفلاتر الحالية.'
              : 'No models match your current search or filters.'}
          </p>
          <button
            type="button"
            onClick={onClearFilters}
            className="mt-4 rounded-lg border border-[#27272a] bg-[#18181b] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#27272a]"
          >
            {copy.clearFilters}
          </button>
        </div>
      ) : viewMode === 'table' ? (
        /* Table view mirroring the attached OpenRouter directory */
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse">
            <thead>
              <tr className="border-b border-[#1c1c20] text-start text-xs font-medium text-[#a1a1aa]">
                <th className="py-3 pe-4 text-start font-medium">{copy.colModelName}</th>
                <th className="w-[130px] px-3 py-3 text-end font-medium">{copy.colWeeklyTokens}</th>
                <th className="w-[120px] px-3 py-3 text-end font-medium">{copy.colInputPrice}</th>
                <th className="w-[130px] px-3 py-3 text-end font-medium">{copy.colOutputPrice}</th>
                <th className="w-[100px] py-3 ps-3 text-end font-medium">{copy.colContext}</th>
              </tr>
            </thead>
            <tbody>
              {filteredModels.map((model) => {
                const live = isModelLiveClient(model, providerStatus);
                return (
                  <tr
                    key={model.id}
                    onClick={() => setSelectedModel(model)}
                    className="group cursor-pointer border-b border-[#18181c] transition-colors hover:bg-[#111114]"
                  >
                    <td className="py-4 pe-4">
                      <div className="flex items-center gap-3">
                        <AuthorGlyph model={model} />
                        <span className="text-[14px] font-medium text-[#d4d4d8] underline decoration-[#52525b] underline-offset-4 transition-colors group-hover:text-white group-hover:decoration-white">
                          {model.name}
                        </span>
                        <span className="text-xs text-[#71717a]" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={`text-xs font-medium ${
                            live ? 'text-emerald-400' : 'text-[#71717a]'
                          }`}
                        >
                          {live ? copy.liveNow : copy.needsSecret}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-4 text-end text-sm text-[#e4e4e7] tabular-nums">
                      {model.weeklyTokensDisplay}
                    </td>
                    <td className="px-3 py-4 text-end text-sm text-[#e4e4e7] tabular-nums">
                      {formatPrice(model.inputPricePer1M)}
                    </td>
                    <td className="px-3 py-4 text-end text-sm text-[#e4e4e7] tabular-nums">
                      {formatPrice(model.outputPricePer1M)}
                    </td>
                    <td className="py-4 ps-3 text-end text-sm text-[#e4e4e7] tabular-nums">
                      {model.contextDisplay}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        /* Grid card view */
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredModels.map((model) => {
            const live = isModelLiveClient(model, providerStatus);
            return (
              <div
                key={model.id}
                onClick={() => setSelectedModel(model)}
                className="cursor-pointer rounded-xl border border-[#1f1f23] bg-[#0e0e11] p-5 transition-colors hover:border-[#3f3f46] hover:bg-[#121216]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <AuthorGlyph model={model} />
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-white">
                        {model.name}
                      </h3>
                      <p className="truncate font-mono text-xs text-[#71717a]">{model.id}</p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-medium ${
                      live ? 'text-emerald-400' : 'text-[#71717a]'
                    }`}
                  >
                    {live ? copy.liveNow : copy.needsSecret}
                  </span>
                </div>

                <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[#a1a1aa]">
                  {lang === 'ar' ? model.descriptionAr : model.descriptionEn}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#1c1c20] pt-3 text-xs text-[#d4d4d8] tabular-nums">
                  <span>{formatPrice(model.inputPricePer1M)} / 1M in</span>
                  <span className="text-[#52525b]" aria-hidden="true">·</span>
                  <span>{formatPrice(model.outputPricePer1M)} / 1M out</span>
                  <span className="text-[#52525b]" aria-hidden="true">·</span>
                  <span>{model.contextDisplay} ctx</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Model Inspector Drawer */}
      {selectedModel && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/70"
          onClick={() => setSelectedModel(null)}
        >
          <div
            className="flex h-full w-full max-w-lg flex-col overflow-y-auto border-s border-[#242429] bg-[#0b0b0e] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <AuthorGlyph model={selectedModel} />
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-semibold text-white">
                    {selectedModel.name}
                  </h2>
                  <p className="font-mono text-xs text-[#71717a]">{selectedModel.id}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedModel(null)}
                aria-label={copy.close}
                className="rounded-lg p-1.5 text-[#a1a1aa] transition-colors hover:bg-[#1c1c21] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#a1a1aa]">
              {lang === 'ar' ? selectedModel.descriptionAr : selectedModel.descriptionEn}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-[#a1a1aa]">
              {selectedModel.capabilities.map((cap, idx) => (
                <span key={cap} className="inline-flex items-center gap-2">
                  {idx > 0 && <span aria-hidden="true">·</span>}
                  <span>{cap}</span>
                </span>
              ))}
              {selectedModel.zeroDataRetention && (
                <span className="inline-flex items-center gap-1.5 text-[#d4d4d8]">
                  <span aria-hidden="true">·</span>
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  <span>{copy.zeroDataRetention}</span>
                </span>
              )}
            </div>

            <div className="mt-6 grid grid-cols-3 gap-4 border-y border-[#1f1f23] py-4 tabular-nums">
              <div>
                <div className="text-xs text-[#71717a]">{copy.colInputPrice}</div>
                <div className="mt-1 text-base font-semibold text-white">
                  {formatPrice(selectedModel.inputPricePer1M)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#71717a]">{copy.colOutputPrice}</div>
                <div className="mt-1 text-base font-semibold text-white">
                  {formatPrice(selectedModel.outputPricePer1M)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#71717a]">{copy.colContext}</div>
                <div className="mt-1 text-base font-semibold text-white">
                  {selectedModel.contextDisplay}
                </div>
              </div>
            </div>

            {!isModelLiveClient(selectedModel, providerStatus) && (
              <div className="mt-5 rounded-lg border border-[#27272a] bg-[#141418] p-3.5 text-xs leading-relaxed text-[#a1a1aa]">
                {lang === 'ar'
                  ? `لتشغيل هذا النموذج مباشرة، أضف مفتاح ${selectedModel.upstreamType.toUpperCase()}_API_KEY أو OPENROUTER_API_KEY في إعدادات الأسرار (Settings > Secrets). جميع إصدارات Add Cat نشطة حالياً.`
                  : `To route requests directly to this model, add ${selectedModel.upstreamType.toUpperCase()}_API_KEY or OPENROUTER_API_KEY in Settings > Secrets. All Add Cat releases are live now.`}
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  const id = selectedModel.id;
                  setSelectedModel(null);
                  onTryModel(id);
                }}
                className="rounded-lg bg-white px-4 py-2 text-xs font-semibold text-black transition-colors hover:bg-zinc-200"
              >
                {copy.tryInPlayground}
              </button>
              <button
                type="button"
                onClick={() => handleCopy(selectedModel.id, 'drawer-id')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272a] bg-[#141417] px-3.5 py-2 text-xs font-medium text-[#e4e4e7] transition-colors hover:bg-[#1e1e23]"
              >
                {copiedId === 'drawer-id' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedId === 'drawer-id' ? copy.copied : copy.copyModelId}</span>
              </button>
            </div>

            <div className="mt-6">
              <div className="mb-2 flex items-center justify-between text-xs text-[#a1a1aa]">
                <span>cURL (OpenAI-compatible)</span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      `curl ${window.location.origin}/api/v1/chat/completions \\\n  -H "Content-Type: application/json" \\\n  -H "Authorization: Bearer $OMNIROUTER_API_KEY" \\\n  -d '{"model":"${selectedModel.id}","messages":[{"role":"user","content":"Hello"}]}'`,
                      'drawer-curl'
                    )
                  }
                  className="text-xs text-[#a1a1aa] hover:text-white"
                >
                  {copiedId === 'drawer-curl' ? copy.copied : 'Copy'}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-lg border border-[#1f1f23] bg-[#070709] p-3.5 font-mono text-[11px] leading-relaxed text-[#d4d4d8]" dir="ltr">
{`curl ${window.location.origin}/api/v1/chat/completions \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $OMNIROUTER_API_KEY" \\
  -d '{
    "model": "${selectedModel.id}",
    "messages": [{"role": "user", "content": "Hello"}]
  }'`}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Compare Modal */}
      {compareOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setCompareOpen(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-xl border border-[#242429] bg-[#0b0b0e] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-white">{copy.compareTitle}</h2>
                <p className="mt-1 text-xs text-[#a1a1aa]">{copy.selectUpTo3}</p>
              </div>
              <button
                type="button"
                onClick={() => setCompareOpen(false)}
                className="rounded-lg p-1.5 text-[#a1a1aa] hover:bg-[#1c1c21] hover:text-white"
                aria-label={copy.close}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {models.map((m) => {
                const active = compareIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleCompareId(m.id)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                      active
                        ? 'border-white bg-white text-black font-medium'
                        : 'border-[#242429] bg-[#141417] text-[#a1a1aa] hover:border-[#3f3f46] hover:text-white'
                    }`}
                  >
                    {m.name}
                  </button>
                );
              })}
            </div>

            {comparedModels.length > 0 && (
              <div className="mt-6 overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#1f1f23] text-xs text-[#71717a]">
                      <th className="py-2.5 pe-4 text-start font-medium">Attribute</th>
                      {comparedModels.map((m) => (
                        <th key={m.id} className="px-4 py-2.5 text-start font-medium text-white">
                          {m.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    <tr className="border-b border-[#18181c]">
                      <td className="py-3 pe-4 text-xs text-[#a1a1aa]">Status</td>
                      {comparedModels.map((m) => {
                        const live = isModelLiveClient(m, providerStatus);
                        return (
                          <td
                            key={m.id}
                            className={`px-4 py-3 text-xs font-medium ${
                              live ? 'text-emerald-400' : 'text-[#71717a]'
                            }`}
                          >
                            {live ? copy.liveNow : copy.needsSecret}
                          </td>
                        );
                      })}
                    </tr>
                    <tr className="border-b border-[#18181c]">
                      <td className="py-3 pe-4 text-xs text-[#a1a1aa]">{copy.colInputPrice}</td>
                      {comparedModels.map((m) => (
                        <td key={m.id} className="px-4 py-3 text-[#e4e4e7]">
                          {formatPrice(m.inputPricePer1M)}
                        </td>
                      ))}
                    </tr>
                    <tr className="border-b border-[#18181c]">
                      <td className="py-3 pe-4 text-xs text-[#a1a1aa]">{copy.colOutputPrice}</td>
                      {comparedModels.map((m) => (
                        <td key={m.id} className="px-4 py-3 text-[#e4e4e7]">
                          {formatPrice(m.outputPricePer1M)}
                        </td>
                      ))}
                    </tr>
                    <tr className="border-b border-[#18181c]">
                      <td className="py-3 pe-4 text-xs text-[#a1a1aa]">{copy.colContext}</td>
                      {comparedModels.map((m) => (
                        <td key={m.id} className="px-4 py-3 text-[#e4e4e7]">
                          {m.contextDisplay}
                        </td>
                      ))}
                    </tr>
                    <tr className="border-b border-[#18181c]">
                      <td className="py-3 pe-4 text-xs text-[#a1a1aa]">{copy.zeroDataRetention}</td>
                      {comparedModels.map((m) => (
                        <td key={m.id} className="px-4 py-3 text-xs text-[#d4d4d8]">
                          {m.zeroDataRetention ? copy.supported : 'Standard'}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setCompareOpen(false)}
                className="rounded-lg border border-[#27272a] bg-[#141417] px-4 py-2 text-xs font-medium text-[#d4d4d8] hover:bg-[#1c1c21]"
              >
                {copy.close}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCompareOpen(false);
                  onRunComparePrompt(compareIds);
                }}
                disabled={compareIds.length === 0}
                className="rounded-lg bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-50"
              >
                {copy.runComparison}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
