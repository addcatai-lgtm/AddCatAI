import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Landmark,
  Menu,
  Search,
  ShieldCheck,
  Snowflake,
  User as UserIcon,
  X,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { UNIFIED_MODELS, type ProviderKey } from './shared/models';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from './lib/firebase';
import {
  fetchProviderStatus,
  registerKeyOnServer,
  revokeKeyOnServer,
  syncKeysOnServer,
} from './lib/apiClient';
import { generateApiKeyRaw, generateSafeId, sha256HexBrowser } from './lib/crypto';
import { getCopy, type AppLang } from './lib/i18n';
import { OmniRouterLogo } from './components/AuthorGlyph';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ModelsView } from './components/ModelsView';
import { KeysView, type ApiKeyDoc } from './components/KeysView';
import { PlaygroundView } from './components/PlaygroundView';
import { ActivityView, type UsageLogDoc } from './components/ActivityView';
import { DocsView } from './components/DocsView';
import { SnowEffect } from './components/SnowEffect';

type TabKey = 'models' | 'playground' | 'keys' | 'activity' | 'docs';

const DEFAULT_PROVIDER_STATUS: Record<ProviderKey, boolean> = {
  gemini: true,
  openai: false,
  anthropic: false,
  deepseek: false,
  openrouter: false,
};

function AppShell() {
  const [lang, setLang] = useState<AppLang>('en');
  const copy = useMemo(() => getCopy(lang), [lang]);
  const [activeTab, setActiveTab] = useState<TabKey>('models');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [snowEnabled, setSnowEnabled] = useState(true);

  // Global search & sidebar filters matching the attached OpenRouter screenshot
  const [searchQuery, setSearchQuery] = useState('');
  const [zdrOpen, setZdrOpen] = useState(true);
  const [zdrOnly, setZdrOnly] = useState(true);
  const [providersOpen, setProvidersOpen] = useState(false);
  const [authorsOpen, setAuthorsOpen] = useState(false);
  const [selectedProviders, setSelectedProviders] = useState<string[]>([]);
  const [selectedAuthors, setSelectedAuthors] = useState<string[]>([]);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Playground routing state
  const [playgroundModelId, setPlaygroundModelId] = useState('add-cat/4.6');
  const [compareModelIds, setCompareModelIds] = useState<string[] | null>(null);

  // Auth & persisted data
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [keys, setKeys] = useState<ApiKeyDoc[]>([]);
  const [keysLoading, setKeysLoading] = useState(false);
  const [logs, setLogs] = useState<UsageLogDoc[]>([]);
  const [providerStatus, setProviderStatus] = useState<Record<ProviderKey, boolean>>(
    DEFAULT_PROVIDER_STATUS
  );
  const [authError, setAuthError] = useState<string | null>(null);

  const uniqueProviders = useMemo(
    () => Array.from(new Set(UNIFIED_MODELS.map((m) => m.provider))),
    []
  );
  const uniqueAuthors = useMemo(
    () => Array.from(new Set(UNIFIED_MODELS.map((m) => m.author))),
    []
  );

  // Keyboard shortcut `/` to focus top search bar
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        setActiveTab('models');
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Sync RTL/LTR cleanly when toggling language
  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }, [lang]);

  // Boot Firestore connectivity check & fetch real upstream provider readiness
  useEffect(() => {
    testFirestoreConnection();
    fetchProviderStatus()
      .then((res) => setProviderStatus(res.providers))
      .catch(() => {
        /* retain default safe availability map */
      });
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const ensureUserProfile = useCallback(async (u: User) => {
    const profileRef = doc(db, 'users', u.uid);
    try {
      const snap = await getDoc(profileRef);
      if (!snap.exists()) {
        await setDoc(profileRef, {
          uid: u.uid,
          displayName: (u.displayName || u.email?.split('@')[0] || 'Developer').slice(0, 120),
          email: (u.email || '').slice(0, 200),
          plan: 'free',
          creditsUsd: 10,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${u.uid}`);
    }
  }, []);

  const loadUserData = useCallback(async (u: User) => {
    setKeysLoading(true);
    try {
      const keysQ = query(
        collection(db, 'apiKeys'),
        where('ownerId', '==', u.uid),
        limit(50)
      );
      const keysSnap = await getDocs(keysQ);
      const loadedKeys: ApiKeyDoc[] = keysSnap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: String(data.id || d.id),
          ownerId: String(data.ownerId || u.uid),
          name: String(data.name || ''),
          keyPrefix: String(data.keyPrefix || ''),
          keyHash: String(data.keyHash || ''),
          status: data.status === 'revoked' ? 'revoked' : 'active',
          creditLimitUsd: Number(data.creditLimitUsd || 0),
          totalRequests: Number(data.totalRequests || 0),
          totalTokens: Number(data.totalTokens || 0),
          totalSpendUsd: Number(data.totalSpendUsd || 0),
        };
      });
      setKeys(loadedKeys);

      // Sync hashed keys to Express gateway so external Bearer calls keep working
      if (loadedKeys.length > 0) {
        const idToken = await u.getIdToken();
        await syncKeysOnServer(idToken, loadedKeys).catch(() => {
          /* non-fatal */
        });
      }

      const logsQ = query(
        collection(db, 'usageLogs'),
        where('ownerId', '==', u.uid),
        orderBy('createdAt', 'desc'),
        limit(60)
      );
      const logsSnap = await getDocs(logsQ);
      const loadedLogs: UsageLogDoc[] = logsSnap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const ts = data.createdAt as Timestamp | undefined;
        return {
          id: String(data.id || d.id),
          ownerId: String(data.ownerId || u.uid),
          apiKeyId: String(data.apiKeyId || 'playground'),
          apiKeyPrefix: String(data.apiKeyPrefix || 'playground'),
          modelId: String(data.modelId || ''),
          provider: String(data.provider || ''),
          promptTokens: Number(data.promptTokens || 0),
          completionTokens: Number(data.completionTokens || 0),
          totalTokens: Number(data.totalTokens || 0),
          costUsd: Number(data.costUsd || 0),
          latencyMs: Number(data.latencyMs || 0),
          statusCode: Number(data.statusCode || 200),
          createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
        };
      });
      setLogs(loadedLogs);
    } catch (err) {
      console.error('Failed to load user workspace data:', err);
    } finally {
      setKeysLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setKeys([]);
      setLogs([]);
      return;
    }
    ensureUserProfile(user)
      .then(() => loadUserData(user))
      .catch(() => {
        /* logged by handler */
      });
  }, [authReady, user, ensureUserProfile, loadUserData]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in was cancelled.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleCreateKey = async (name: string, creditLimitUsd: number): Promise<string> => {
    if (!user) throw new Error('Please sign in first.');
    const id = generateSafeId('key');
    const { rawKey, keyPrefix } = generateApiKeyRaw();
    const keyHash = await sha256HexBrowser(rawKey);

    try {
      await setDoc(doc(db, 'apiKeys', id), {
        id,
        ownerId: user.uid,
        name: name.slice(0, 80),
        keyPrefix,
        keyHash,
        status: 'active',
        creditLimitUsd,
        totalRequests: 0,
        totalTokens: 0,
        totalSpendUsd: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `apiKeys/${id}`);
    }

    const idToken = await user.getIdToken();
    await registerKeyOnServer(idToken, {
      id,
      keyHash,
      keyPrefix,
      name: name.slice(0, 80),
      creditLimitUsd,
    });

    setKeys((prev) => [
      {
        id,
        ownerId: user.uid,
        name: name.slice(0, 80),
        keyPrefix,
        keyHash,
        status: 'active',
        creditLimitUsd,
        totalRequests: 0,
        totalTokens: 0,
        totalSpendUsd: 0,
      },
      ...prev,
    ]);

    return rawKey;
  };

  const handleRevokeKey = async (keyDoc: ApiKeyDoc) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'apiKeys', keyDoc.id), {
        status: 'revoked',
        updatedAt: serverTimestamp(),
      });
      const idToken = await user.getIdToken();
      await revokeKeyOnServer(idToken, keyDoc.keyHash);
      setKeys((prev) =>
        prev.map((k) => (k.id === keyDoc.id ? { ...k, status: 'revoked' } : k))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `apiKeys/${keyDoc.id}`);
    }
  };

  const handleDeleteKey = async (keyDoc: ApiKeyDoc) => {
    if (!user) return;
    try {
      const idToken = await user.getIdToken();
      await revokeKeyOnServer(idToken, keyDoc.keyHash).catch(() => {
        /* ignore if absent in memory */
      });
      await deleteDoc(doc(db, 'apiKeys', keyDoc.id));
      setKeys((prev) => prev.filter((k) => k.id !== keyDoc.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `apiKeys/${keyDoc.id}`);
    }
  };

  const handleLogUsage = async (entry: {
    modelId: string;
    provider: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    costUsd: number;
    latencyMs: number;
    statusCode: number;
  }) => {
    if (!user) return;
    const logId = generateSafeId('log');
    const activeKey = keys.find((k) => k.status === 'active');
    const apiKeyId = activeKey?.id || 'playground_session';
    const apiKeyPrefix = activeKey?.keyPrefix || 'playground';

    try {
      await setDoc(doc(db, 'usageLogs', logId), {
        id: logId,
        ownerId: user.uid,
        apiKeyId,
        apiKeyPrefix,
        modelId: entry.modelId.slice(0, 120),
        provider: entry.provider.slice(0, 60),
        promptTokens: entry.promptTokens,
        completionTokens: entry.completionTokens,
        totalTokens: entry.totalTokens,
        costUsd: Number(entry.costUsd.toFixed(6)),
        latencyMs: Math.round(entry.latencyMs),
        statusCode: entry.statusCode,
        createdAt: serverTimestamp(),
      });

      if (activeKey) {
        await updateDoc(doc(db, 'apiKeys', activeKey.id), {
          totalRequests: increment(1),
          totalTokens: increment(entry.totalTokens),
          totalSpendUsd: increment(Number(entry.costUsd.toFixed(6))),
          updatedAt: serverTimestamp(),
        }).catch(() => {
          /* non-fatal counter update */
        });
        setKeys((prev) =>
          prev.map((k) =>
            k.id === activeKey.id
              ? {
                  ...k,
                  totalRequests: k.totalRequests + 1,
                  totalTokens: k.totalTokens + entry.totalTokens,
                  totalSpendUsd: Number((k.totalSpendUsd + entry.costUsd).toFixed(6)),
                }
              : k
          )
        );
      }

      setLogs((prev) => [
        {
          id: logId,
          ownerId: user.uid,
          apiKeyId,
          apiKeyPrefix,
          ...entry,
          createdAtMs: Date.now(),
        },
        ...prev,
      ]);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `usageLogs/${logId}`);
    }
  };

  const toggleProvider = (provider: string) => {
    setSelectedProviders((prev) =>
      prev.includes(provider) ? prev.filter((p) => p !== provider) : [...prev, provider]
    );
  };

  const toggleAuthor = (author: string) => {
    setSelectedAuthors((prev) =>
      prev.includes(author) ? prev.filter((a) => a !== author) : [...prev, author]
    );
  };

  const liveCount = useMemo(
    () =>
      UNIFIED_MODELS.filter((m) =>
        m.upstreamType === 'gemini'
          ? providerStatus.gemini
          : m.upstreamType === 'openai'
            ? providerStatus.openai || providerStatus.openrouter
            : m.upstreamType === 'anthropic'
              ? providerStatus.anthropic || providerStatus.openrouter
              : m.upstreamType === 'deepseek'
                ? providerStatus.deepseek || providerStatus.openrouter
                : providerStatus.openrouter
      ).length,
    [providerStatus]
  );

  const navItems: Array<{ id: TabKey; label: string }> = [
    { id: 'models', label: copy.navModels },
    { id: 'playground', label: copy.navPlayground },
    { id: 'keys', label: copy.navKeys },
    { id: 'activity', label: copy.navActivity },
    { id: 'docs', label: copy.navDocs },
  ];

  const sidebarContent = (
    <div className="flex h-full flex-col px-5 py-6">
      {/* Zero Data Retention filter group (exact screenshot hierarchy) */}
      <div>
        <button
          type="button"
          onClick={() => setZdrOpen((v) => !v)}
          className="flex w-full items-center justify-between py-2 text-[14px] font-medium text-[#d4d4d8] transition-colors hover:text-white"
        >
          <span className="inline-flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 text-[#a1a1aa]" aria-hidden="true" />
            <span>{copy.zeroDataRetention}</span>
          </span>
          {zdrOpen ? (
            <ChevronDown className="h-4 w-4 text-[#71717a]" />
          ) : (
            <ChevronRight className="h-4 w-4 text-[#71717a]" />
          )}
        </button>

        {zdrOpen && (
          <div className="mt-1 border-s border-[#27272a] ps-4 ms-2">
            <button
              type="button"
              onClick={() => setZdrOnly((v) => !v)}
              className={`flex w-full items-center justify-between rounded-md px-2 py-2 text-sm transition-colors ${
                zdrOnly ? 'text-white font-medium' : 'text-[#71717a] hover:text-[#d4d4d8]'
              }`}
            >
              <span>{copy.supported}</span>
              {zdrOnly && <X className="h-3.5 w-3.5 text-[#a1a1aa]" aria-hidden="true" />}
            </button>
          </div>
        )}
      </div>

      {/* Providers filter group */}
      <div className="mt-4">
        <button
          type="button"
          onClick={() => setProvidersOpen((v) => !v)}
          className="flex w-full items-center justify-between py-2 text-[14px] font-medium text-[#d4d4d8] transition-colors hover:text-white"
        >
          <span className="inline-flex items-center gap-2.5">
            <Landmark className="h-4 w-4 text-[#a1a1aa]" aria-hidden="true" />
            <span>{copy.providers}</span>
          </span>
          {providersOpen ? (
            <ChevronDown className="h-4 w-4 text-[#71717a]" />
          ) : (
            <ChevronRight className="h-4 w-4 text-[#71717a]" />
          )}
        </button>

        {providersOpen && (
          <div className="mt-1 space-y-1 border-s border-[#27272a] ps-4 ms-2">
            {uniqueProviders.map((prov) => {
              const checked = selectedProviders.includes(prov);
              return (
                <button
                  key={prov}
                  type="button"
                  onClick={() => {
                    setActiveTab('models');
                    toggleProvider(prov);
                  }}
                  className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-start text-xs transition-colors ${
                    checked ? 'text-white font-medium' : 'text-[#a1a1aa] hover:text-white'
                  }`}
                >
                  <span className="truncate">{prov}</span>
                  {checked && <X className="h-3 w-3 shrink-0 text-[#a1a1aa]" />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Model Authors filter group */}
      <div className="mt-4">
        <button
          type="button"
          onClick={() => setAuthorsOpen((v) => !v)}
          className="flex w-full items-center justify-between py-2 text-[14px] font-medium text-[#d4d4d8] transition-colors hover:text-white"
        >
          <span className="inline-flex items-center gap-2.5">
            <UserIcon className="h-4 w-4 text-[#a1a1aa]" aria-hidden="true" />
            <span>{copy.modelAuthors}</span>
          </span>
          {authorsOpen ? (
            <ChevronDown className="h-4 w-4 text-[#71717a]" />
          ) : (
            <ChevronRight className="h-4 w-4 text-[#71717a]" />
          )}
        </button>

        {authorsOpen && (
          <div className="mt-1 space-y-1 border-s border-[#27272a] ps-4 ms-2">
            {uniqueAuthors.map((author) => {
              const checked = selectedAuthors.includes(author);
              return (
                <button
                  key={author}
                  type="button"
                  onClick={() => {
                    setActiveTab('models');
                    toggleAuthor(author);
                  }}
                  className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-start text-xs transition-colors ${
                    checked ? 'text-white font-medium' : 'text-[#a1a1aa] hover:text-white'
                  }`}
                >
                  <span className="truncate">{author}</span>
                  {checked && <X className="h-3 w-3 shrink-0 text-[#a1a1aa]" />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Real gateway summary anchored at bottom of sidebar */}
      <div className="mt-auto border-t border-[#18181c] pt-4 text-xs text-[#71717a]">
        <div className="flex items-center justify-between tabular-nums">
          <span>{lang === 'ar' ? 'نماذج نشطة' : 'Live models'}</span>
          <span className="text-[#e4e4e7]">
            {liveCount} / {UNIFIED_MODELS.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setSnowEnabled((prev) => !prev)}
          className={`mt-3 flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
            snowEnabled
              ? 'border-[#3f3f46] bg-[#18181c] text-white'
              : 'border-[#242429] bg-[#111114] text-[#a1a1aa] hover:border-[#3f3f46] hover:text-white'
          }`}
        >
          <Snowflake className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {lang === 'en'
              ? snowEnabled
                ? 'Snow: On'
                : 'Snow: Off'
              : snowEnabled
                ? 'الثلوج: مفعّلة'
                : 'الثلوج: متوقفة'}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setLang((prev) => (prev === 'en' ? 'ar' : 'en'))}
          className="mt-2 w-full rounded-lg border border-[#242429] bg-[#111114] px-3 py-1.5 text-xs font-medium text-[#d4d4d8] transition-colors hover:border-[#3f3f46] hover:text-white"
        >
          {lang === 'en' ? 'العربية' : 'English'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#09090b] text-[#f4f4f5]">
      <SnowEffect enabled={snowEnabled} />
      {/* Top Bar matching the attached screenshot */}
      <header className="sticky top-0 z-30 flex h-[60px] items-center justify-between gap-4 border-b border-[#18181c] bg-[#09090b]/95 px-4 backdrop-blur-sm md:px-6">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="rounded-lg p-1.5 text-[#a1a1aa] hover:bg-[#18181c] hover:text-white lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('models')}
            className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 text-[16px] font-semibold tracking-tight text-white"
          >
            <OmniRouterLogo className="h-4 w-4 text-[#e4e4e7]" />
            <span>{copy.brand}</span>
          </button>

          <div className="relative hidden md:block w-[240px] xl:w-[340px]">
            <Search
              className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717a] start-3"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (activeTab !== 'models') setActiveTab('models');
              }}
              placeholder={copy.globalSearchPlaceholder}
              className="w-full rounded-lg border border-[#222227] bg-[#151518] py-1.5 pe-8 ps-9 text-sm text-white placeholder-[#71717a] outline-none transition-colors focus:border-[#3f3f46]"
            />
            <span className="pointer-events-none absolute top-1/2 -translate-y-1/2 rounded border border-[#2e2e34] bg-[#1c1c21] px-1.5 py-0.5 font-mono text-[10px] leading-none text-[#71717a] end-2">
              /
            </span>
          </div>
        </div>

        <nav className="hidden xl:flex items-center gap-6">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`whitespace-nowrap shrink-0 text-sm transition-colors ${
                activeTab === item.id
                  ? 'font-medium text-white underline decoration-white underline-offset-8'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          {user ? (
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline max-w-[140px] truncate text-xs text-[#a1a1aa]">
                {user.displayName || user.email}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="whitespace-nowrap shrink-0 rounded-lg border border-[#27272a] bg-[#141417] px-3 py-1.5 text-xs font-medium text-[#e4e4e7] transition-colors hover:bg-[#1e1e23]"
              >
                {copy.signOut}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="whitespace-nowrap shrink-0 rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-black transition-colors hover:bg-zinc-200"
            >
              {copy.signIn}
            </button>
          )}
        </div>
      </header>

      {/* Secondary compact tab strip for smaller viewports */}
      <div className="flex items-center gap-5 overflow-x-auto border-b border-[#18181c] px-4 py-2.5 xl:hidden">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveTab(item.id)}
            className={`whitespace-nowrap shrink-0 text-xs transition-colors ${
              activeTab === item.id
                ? 'font-semibold text-white'
                : 'text-[#a1a1aa] hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {authError && (
        <div className="border-b border-red-500/20 bg-red-950/30 px-6 py-2 text-xs text-red-300">
          {authError}
        </div>
      )}

      {/* Main layout: Sidebar + Content viewport */}
      <div className="flex min-h-[calc(100vh-60px)]">
        <aside className="hidden w-[256px] shrink-0 border-e border-[#18181c] lg:block">
          <div className="sticky top-[60px] h-[calc(100vh-60px)] overflow-y-auto">
            {sidebarContent}
          </div>
        </aside>

        {/* Mobile sidebar drawer */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-50 flex bg-black/70 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          >
            <div
              className="h-full w-[268px] border-e border-[#242429] bg-[#0b0b0e]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[#18181c] px-5 py-4">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                  <OmniRouterLogo className="h-4 w-4" />
                  <span>{copy.brand}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label={copy.close}
                  className="p-1 text-[#a1a1aa] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {sidebarContent}
            </div>
          </div>
        )}

        <main className="flex-1 min-w-0">
          {activeTab === 'models' && (
            <ModelsView
              models={UNIFIED_MODELS}
              providerStatus={providerStatus}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              zdrOnly={zdrOnly}
              selectedProviders={selectedProviders}
              selectedAuthors={selectedAuthors}
              onClearFilters={() => {
                setSearchQuery('');
                setZdrOnly(false);
                setSelectedProviders([]);
                setSelectedAuthors([]);
              }}
              onTryModel={(modelId) => {
                setCompareModelIds(null);
                setPlaygroundModelId(modelId);
                setActiveTab('playground');
              }}
              onRunComparePrompt={(modelIds) => {
                setCompareModelIds(modelIds);
                setActiveTab('playground');
              }}
              lang={lang}
              copy={copy}
            />
          )}

          {activeTab === 'playground' && (
            <PlaygroundView
              user={user}
              models={UNIFIED_MODELS}
              providerStatus={providerStatus}
              initialModelId={playgroundModelId}
              compareModelIds={compareModelIds}
              onClearCompare={() => setCompareModelIds(null)}
              onSignIn={handleSignIn}
              onLogUsage={handleLogUsage}
              lang={lang}
              copy={copy}
            />
          )}

          {activeTab === 'keys' && (
            <KeysView
              user={user}
              keys={keys}
              loading={keysLoading}
              onSignIn={handleSignIn}
              onCreateKey={handleCreateKey}
              onRevokeKey={handleRevokeKey}
              onDeleteKey={handleDeleteKey}
              lang={lang}
              copy={copy}
            />
          )}

          {activeTab === 'activity' && (
            <ActivityView
              user={user}
              logs={logs}
              onSignIn={handleSignIn}
              lang={lang}
              copy={copy}
            />
          )}

          {activeTab === 'docs' && (
            <DocsView providerStatus={providerStatus} lang={lang} copy={copy} />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
