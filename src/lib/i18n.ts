export type AppLang = 'en' | 'ar';

export interface CopyBundle {
  brand: string;
  globalSearchPlaceholder: string;
  navModels: string;
  navPlayground: string;
  navKeys: string;
  navActivity: string;
  navDocs: string;
  signIn: string;
  signOut: string;
  zeroDataRetention: string;
  supported: string;
  providers: string;
  modelAuthors: string;
  modelsTitle: string;
  modelsSearchPlaceholder: string;
  compare: string;
  modelsCount: (n: number) => string;
  sortNewest: string;
  sortPopular: string;
  sortCheapest: string;
  sortContext: string;
  colModelName: string;
  colWeeklyTokens: string;
  colInputPrice: string;
  colOutputPrice: string;
  colContext: string;
  liveNow: string;
  needsSecret: string;
  clearFilters: string;
  tryInPlayground: string;
  copyModelId: string;
  copied: string;
  endpointUrl: string;
  keysTitle: string;
  keysSubtitle: string;
  createKey: string;
  keyNamePlaceholder: string;
  creditLimitLabel: string;
  revokeKey: string;
  deleteKey: string;
  active: string;
  revoked: string;
  noKeysTitle: string;
  noKeysDesc: string;
  keyOnceWarning: string;
  playgroundTitle: string;
  playgroundSubtitle: string;
  promptPlaceholder: string;
  send: string;
  sending: string;
  clearChat: string;
  systemPrompt: string;
  activityTitle: string;
  activitySubtitle: string;
  totalRequests: string;
  totalTokens: string;
  totalSpend: string;
  avgLatency: string;
  noActivity: string;
  docsTitle: string;
  docsSubtitle: string;
  signInRequiredTitle: string;
  signInRequiredDesc: string;
  compareTitle: string;
  selectUpTo3: string;
  close: string;
  runComparison: string;
}

const EN: CopyBundle = {
  brand: 'Add Cat',
  globalSearchPlaceholder: 'Search',
  navModels: 'Models',
  navPlayground: 'Playground',
  navKeys: 'API Keys',
  navActivity: 'Activity',
  navDocs: 'Docs',
  signIn: 'Sign in',
  signOut: 'Sign out',
  zeroDataRetention: 'Zero Data Retention',
  supported: 'Supported',
  providers: 'Providers',
  modelAuthors: 'Model Authors',
  modelsTitle: 'Models',
  modelsSearchPlaceholder: 'Search',
  compare: 'Compare',
  modelsCount: (n) => `${n} models`,
  sortNewest: 'Newest',
  sortPopular: 'Most Popular',
  sortCheapest: 'Lowest Price',
  sortContext: 'Largest Context',
  colModelName: 'Model Name',
  colWeeklyTokens: 'Weekly Tokens',
  colInputPrice: 'Input ($/1M)',
  colOutputPrice: 'Output ($/1M)',
  colContext: 'Context',
  liveNow: 'Live',
  needsSecret: 'Add Key',
  clearFilters: 'Clear filters',
  tryInPlayground: 'Try in Playground',
  copyModelId: 'Copy ID',
  copied: 'Copied',
  endpointUrl: 'Base URL',
  keysTitle: 'API Keys',
  keysSubtitle: 'Generate unified keys to access all configured models through one OpenAI-compatible endpoint.',
  createKey: 'Create Key',
  keyNamePlaceholder: 'Key name (e.g. Production Backend)',
  creditLimitLabel: 'Credit limit (USD)',
  revokeKey: 'Revoke',
  deleteKey: 'Delete',
  active: 'Active',
  revoked: 'Revoked',
  noKeysTitle: 'No API keys yet',
  noKeysDesc: 'Create your first Add Cat API key to start sending requests to /api/v1/chat/completions.',
  keyOnceWarning: 'Copy this key now. For your security, only its SHA-256 hash is stored and it will not be shown again.',
  playgroundTitle: 'Playground',
  playgroundSubtitle: 'Send live streaming requests through the real server gateway and inspect token cost and latency.',
  promptPlaceholder: 'Ask any model anything...',
  send: 'Send',
  sending: 'Streaming...',
  clearChat: 'Clear',
  systemPrompt: 'System prompt',
  activityTitle: 'Activity',
  activitySubtitle: 'Real request logs, token volume, latency, and spend recorded from your API calls.',
  totalRequests: 'Requests',
  totalTokens: 'Tokens',
  totalSpend: 'Spend',
  avgLatency: 'Avg Latency',
  noActivity: 'No requests logged yet. Send a message in Playground or call /api/v1/chat/completions.',
  docsTitle: 'API Documentation',
  docsSubtitle: 'Drop-in OpenAI-compatible endpoints powered by your single Add Cat API key.',
  signInRequiredTitle: 'Sign in with Google',
  signInRequiredDesc: 'Authenticate to issue API keys, sync active hashes with the gateway, and view your usage history.',
  compareTitle: 'Compare Models',
  selectUpTo3: 'Select up to 3 models to compare pricing, context window, and run a live prompt side by side.',
  close: 'Close',
  runComparison: 'Run live prompt',
};

const AR: CopyBundle = {
  brand: 'Add Cat',
  globalSearchPlaceholder: 'ابحث عن نموذج',
  navModels: 'النماذج',
  navPlayground: 'المختبر',
  navKeys: 'مفاتيح API',
  navActivity: 'السجل والاستهلاك',
  navDocs: 'التوثيق',
  signIn: 'تسجيل الدخول',
  signOut: 'خروج',
  zeroDataRetention: 'عدم الاحتفاظ بالبيانات',
  supported: 'مدعوم',
  providers: 'المزودون',
  modelAuthors: 'الجهات المطوّرة',
  modelsTitle: 'النماذج',
  modelsSearchPlaceholder: 'ابحث عن نموذج',
  compare: 'مقارنة',
  modelsCount: (n) => `${n} نموذج`,
  sortNewest: 'الأحدث',
  sortPopular: 'الأكثر استخداماً',
  sortCheapest: 'الأقل سعراً',
  sortContext: 'أكبر سياق',
  colModelName: 'اسم النموذج',
  colWeeklyTokens: 'الرموز الأسبوعية',
  colInputPrice: 'الإدخال ($/1M)',
  colOutputPrice: 'الإخراج ($/1M)',
  colContext: 'السياق',
  liveNow: 'نشط',
  needsSecret: 'يحتاج مفتاح',
  clearFilters: 'مسح الفلاتر',
  tryInPlayground: 'جرّب في المختبر',
  copyModelId: 'نسخ المعرّف',
  copied: 'تم النسخ',
  endpointUrl: 'رابط البوابة',
  keysTitle: 'مفاتيح API',
  keysSubtitle: 'أنشئ مفاتيح موحدة للوصول إلى جميع النماذج المتاحة عبر نقطة نهاية متوافقة مع OpenAI.',
  createKey: 'إنشاء مفتاح',
  keyNamePlaceholder: 'اسم المفتاح (مثال: سيرفر الإنتاج)',
  creditLimitLabel: 'حد الاستخدام (USD)',
  revokeKey: 'إيقاف',
  deleteKey: 'حذف',
  active: 'نشط',
  revoked: 'موقوف',
  noKeysTitle: 'لا توجد مفاتيح API بعد',
  noKeysDesc: 'أنشئ أول مفتاح API للبدء بإرسال طلبات حقيقية إلى ‎/api/v1/chat/completions.',
  keyOnceWarning: 'انسخ هذا المفتاح الآن. لحمايتك، يُحفظ فقط التوقيع المشفّر SHA-256 ولن يظهر المفتاح مجدداً.',
  playgroundTitle: 'المختبر المباشر',
  playgroundSubtitle: 'أرسل طلبات حقيقية متدفقة عبر بوابة الخادم وراقب التكلفة والزمن وعدد الرموز.',
  promptPlaceholder: 'اكتب رسالتك لأي نموذج...',
  send: 'إرسال',
  sending: 'جاري البث...',
  clearChat: 'مسح',
  systemPrompt: 'تعليمات النظام',
  activityTitle: 'السجل والاستهلاك',
  activitySubtitle: 'سجل حقيقي لطلباتك وعدد الرموز وزمن الاستجابة والتكلفة الفعلية.',
  totalRequests: 'الطلبات',
  totalTokens: 'الرموز',
  totalSpend: 'التكلفة',
  avgLatency: 'متوسط الاستجابة',
  noActivity: 'لا توجد طلبات مسجّلة بعد. جرّب نموذجاً في المختبر أو استخدم رابط API.',
  docsTitle: 'توثيق API',
  docsSubtitle: 'نقاط نهاية متوافقة تماماً مع مكتبة OpenAI باستخدام مفتاح Add Cat واحد.',
  signInRequiredTitle: 'سجّل الدخول عبر Google',
  signInRequiredDesc: 'سجّل الدخول لإنشاء مفاتيح API ومزامنتها مع البوابة ومتابعة سجل الاستخدام الخاص بك.',
  compareTitle: 'مقارنة النماذج',
  selectUpTo3: 'اختر حتى 3 نماذج لمقارنة الأسعار وحجم السياق أو تجربة نفس السؤال.',
  close: 'إغلاق',
  runComparison: 'تشغيل السؤال',
};

export function getCopy(lang: AppLang): CopyBundle {
  return lang === 'ar' ? AR : EN;
}
