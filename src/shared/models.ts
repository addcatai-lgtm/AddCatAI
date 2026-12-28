export type ProviderKey =
  | 'gemini'
  | 'anthropic'
  | 'openai'
  | 'openrouter'
  | 'deepseek';

export interface AIModelSpec {
  id: string;
  name: string;
  author: string;
  provider: string;
  upstreamType: ProviderKey;
  upstreamModelId: string;
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
  weeklyTokensDisplay: string;
  weeklyTokensNumeric: number;
  inputPricePer1M: number;
  outputPricePer1M: number;
  contextLength: number;
  contextDisplay: string;
  zeroDataRetention: boolean;
  releasedAt: string;
  descriptionEn: string;
  descriptionAr: string;
  capabilities: string[];
  accentColor: string;
  glyph: string;
}

export const UNIFIED_MODELS: AIModelSpec[] = [
  {
    id: 'add-cat/4.3',
    name: 'Add Cat 4.3',
    author: 'Add Cat',
    provider: 'Add Cat',
    upstreamType: 'gemini',
    upstreamModelId: 'gemini-3.5-flash-lite',
    weeklyTokensDisplay: '41.2B',
    weeklyTokensNumeric: 41200000000,
    inputPricePer1M: 0.08,
    outputPricePer1M: 0.30,
    contextLength: 262000,
    contextDisplay: '262K',
    zeroDataRetention: true,
    releasedAt: '2026-10-12',
    descriptionEn: 'Fast, cost-efficient release built for high-throughput chat, automation, and instant API responses.',
    descriptionAr: 'إصدار سريع ومنخفض التكلفة مخصص للأتمتة والمحادثات السريعة واستجابات الـ API الفورية.',
    capabilities: ['Fast', 'Streaming', 'JSON Mode'],
    accentColor: '#38bdf8',
    glyph: '4.3',
  },
  {
    id: 'add-cat/4.6',
    name: 'Add Cat 4.6',
    author: 'Add Cat',
    provider: 'Add Cat',
    upstreamType: 'gemini',
    upstreamModelId: 'gemini-helium',
    thinkingLevel: 'medium',
    weeklyTokensDisplay: '86.5B',
    weeklyTokensNumeric: 86500000000,
    inputPricePer1M: 0.20,
    outputPricePer1M: 0.80,
    contextLength: 512000,
    contextDisplay: '512K',
    zeroDataRetention: true,
    releasedAt: '2026-11-18',
    descriptionEn: 'Balanced flagship release combining strong reasoning, coding accuracy, and responsive streaming.',
    descriptionAr: 'إصدار متوازن يجمع بين قوة التحليل ودقة البرمجة وسرعة البث المباشر.',
    capabilities: ['Balanced', 'Coding', 'Streaming'],
    accentColor: '#e4e4e7',
    glyph: '4.6',
  },
  {
    id: 'add-cat/5.3',
    name: 'Add Cat 5.3',
    author: 'Add Cat',
    provider: 'Add Cat',
    upstreamType: 'gemini',
    upstreamModelId: 'gemini-helium',
    thinkingLevel: 'high',
    weeklyTokensDisplay: '142B',
    weeklyTokensNumeric: 142000000000,
    inputPricePer1M: 0.50,
    outputPricePer1M: 2.00,
    contextLength: 1000000,
    contextDisplay: '1M',
    zeroDataRetention: true,
    releasedAt: '2026-12-22',
    descriptionEn: 'Most capable Add Cat release with deep reasoning depth, 1M context window, and complex problem solving.',
    descriptionAr: 'أقوى إصدار في Add Cat بعمق تفكير عالٍ ونافذة سياق مليون رمز لحل المهام المعقدة.',
    capabilities: ['Deep Reasoning', 'Coding', '1M Context'],
    accentColor: '#a78bfa',
    glyph: '5.3',
  },
  {
    id: 'add-cat/chat-4.6',
    name: 'Cat Chat 4.6',
    author: 'Add Cat',
    provider: 'Add Cat Chat',
    upstreamType: 'gemini',
    upstreamModelId: 'gemini-helium',
    thinkingLevel: 'low',
    weeklyTokensDisplay: '94.8B',
    weeklyTokensNumeric: 94800000000,
    inputPricePer1M: 0.15,
    outputPricePer1M: 0.60,
    contextLength: 512000,
    contextDisplay: '512K',
    zeroDataRetention: true,
    releasedAt: '2026-11-28',
    descriptionEn: 'Conversational chat edition tuned for fluent Arabic and English dialogue with low response latency.',
    descriptionAr: 'نسخة محادثة مخصّصة للحوار السلس بالعربية والإنجليزية بزمن استجابة منخفض.',
    capabilities: ['Chat', 'Arabic & English', 'Low Latency'],
    accentColor: '#34d399',
    glyph: 'C4',
  },
  {
    id: 'add-cat/5.0',
    name: 'Cat 5.0',
    author: 'Add Cat',
    provider: 'Add Cat',
    upstreamType: 'gemini',
    upstreamModelId: 'gemini-helium',
    thinkingLevel: 'medium',
    weeklyTokensDisplay: '118B',
    weeklyTokensNumeric: 118000000000,
    inputPricePer1M: 0.35,
    outputPricePer1M: 1.40,
    contextLength: 1000000,
    contextDisplay: '1M',
    zeroDataRetention: true,
    releasedAt: '2026-12-10',
    descriptionEn: 'Next-generation Cat 5.0 release designed for multi-step workflows, synthesis, and large-context analysis.',
    descriptionAr: 'إصدار الجيل الجديد Cat 5.0 المصمّم للمهام متعددة الخطوات وتحليل السياقات الضخمة.',
    capabilities: ['Next-Gen', 'Multilingual', '1M Context'],
    accentColor: '#fbbf24',
    glyph: '5.0',
  },
];

export function formatPrice(price: number): string {
  if (price === 0) return '$0';
  if (Number.isInteger(price)) return `$${price}`;
  if (price >= 1) return `$${price.toFixed(2).replace(/\.00$/, '')}`;
  return `$${price.toFixed(2)}`;
}

export function calculateCostUsd(
  model: AIModelSpec | undefined,
  promptTokens: number,
  completionTokens: number
): number {
  if (!model) return 0;
  const cost =
    (promptTokens / 1_000_000) * model.inputPricePer1M +
    (completionTokens / 1_000_000) * model.outputPricePer1M;
  return Number(cost.toFixed(6));
}

export function findModelById(modelId: string): AIModelSpec | undefined {
  return UNIFIED_MODELS.find((m) => m.id === modelId);
}
