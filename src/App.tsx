import { useCallback, useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { getCopy } from './i18n/translations';
import {
  getStaticEvaluations,
  getStaticOwnerStatus,
  isNonBackendResponse,
} from './shared/staticFallback';
import type {
  EvaluationSubmission,
  ExternalReviewsSnapshot,
  Language,
  OwnerStatusResponse,
  SheetSyncInfo,
} from './shared/types';
import { TopBar, type ActiveRoute, type OwnerTab } from './components/TopBar';
import { GuestEvaluationView } from './components/GuestEvaluationView';
import { OwnerAuthGate } from './components/OwnerAuthGate';
import { OwnerDashboardView } from './components/OwnerDashboardView';

function resolveInitialRoute(): ActiveRoute {
  const path = window.location.pathname.replace(/\/+$/, '');
  const hash = window.location.hash;
  return path.endsWith('/owner') || hash.startsWith('#/owner') ? 'owner' : 'guest';
}

function isSubpathHost(): boolean {
  const path = window.location.pathname;
  return path !== '/' && path !== '/owner' && path !== '/owner/';
}

export default function App() {
  const [route, setRoute] = useState<ActiveRoute>(resolveInitialRoute);
  const [language, setLanguage] = useState<Language>('en');
  const [ownerTab, setOwnerTab] = useState<OwnerTab>('overview');
  const [staticMode, setStaticMode] = useState<boolean>(isSubpathHost);

  // Keep bearer token strictly in React memory (never localStorage/sessionStorage)
  const [ownerToken, setOwnerToken] = useState<string | null>(null);
  const [ownerStatus, setOwnerStatus] = useState<OwnerStatusResponse | null>(null);
  const [evaluations, setEvaluations] = useState<EvaluationSubmission[]>([]);
  const [externalReviews, setExternalReviews] = useState<ExternalReviewsSnapshot | null>(null);
  const [loadingOwner, setLoadingOwner] = useState(false);

  const copy = getCopy(language);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  }, [language]);

  useEffect(() => {
    const syncRoute = () => {
      setRoute(resolveInitialRoute());
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const navigateRoute = (next: ActiveRoute) => {
    if (staticMode || isSubpathHost()) {
      window.location.hash = next === 'owner' ? '#/owner' : '';
    } else {
      const targetPath = next === 'owner' ? '/owner' : '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const fetchOwnerStatusAndData = useCallback(
    async (tokenOverride?: string | null) => {
      const activeToken = tokenOverride === undefined ? ownerToken : tokenOverride;
      setLoadingOwner(true);
      try {
        if (staticMode) {
          const st = getStaticOwnerStatus(activeToken);
          setOwnerStatus(st);
          if (st.authenticated) {
            setEvaluations(getStaticEvaluations());
          }
          return;
        }

        const statusRes = await fetch('/api/owner/status', {
          headers: activeToken ? { Authorization: `Bearer ${activeToken}` } : {},
        });

        if (isNonBackendResponse(statusRes)) {
          setStaticMode(true);
          const st = getStaticOwnerStatus(activeToken);
          setOwnerStatus(st);
          if (st.authenticated) {
            setEvaluations(getStaticEvaluations());
          }
          return;
        }

        const statusData = (await statusRes.json()) as OwnerStatusResponse;
        setOwnerStatus(statusData);

        if (activeToken && statusData.authenticated) {
          const [evalRes, extRes] = await Promise.all([
            fetch('/api/owner/evaluations', {
              headers: { Authorization: `Bearer ${activeToken}` },
            }),
            fetch('/api/owner/external-reviews', {
              headers: { Authorization: `Bearer ${activeToken}` },
            }),
          ]);
          if (evalRes.ok) {
            const evalData = (await evalRes.json()) as {
              evaluations: EvaluationSubmission[];
              sheetSync: SheetSyncInfo;
            };
            setEvaluations(evalData.evaluations);
            setOwnerStatus((prev) =>
              prev ? { ...prev, sheetSync: evalData.sheetSync } : prev,
            );
          }
          if (extRes.ok) {
            const extData = (await extRes.json()) as {
              externalReviews: ExternalReviewsSnapshot | null;
            };
            setExternalReviews(extData.externalReviews ?? null);
          }
        }
      } catch {
        setStaticMode(true);
        const st = getStaticOwnerStatus(activeToken);
        setOwnerStatus(st);
        if (st.authenticated) {
          setEvaluations(getStaticEvaluations());
        }
      } finally {
        setLoadingOwner(false);
      }
    },
    [ownerToken, staticMode],
  );

  useEffect(() => {
    if (route === 'owner') {
      void fetchOwnerStatusAndData();
    }
  }, [route, fetchOwnerStatusAndData]);

  const handleAuthenticated = (token: string) => {
    setOwnerToken(token);
    void fetchOwnerStatusAndData(token);
  };

  const handleLockOwner = () => {
    setOwnerToken(null);
    setEvaluations([]);
    setExternalReviews(null);
    void fetchOwnerStatusAndData(null);
  };

  const handleSyncChange = (info: SheetSyncInfo, updatedEvals?: EvaluationSubmission[]) => {
    setOwnerStatus((prev) => (prev ? { ...prev, sheetSync: info } : prev));
    if (updatedEvals) {
      setEvaluations(updatedEvals);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#141210]">
      <TopBar
        route={route}
        language={language}
        onToggleLanguage={() => setLanguage((prev) => (prev === 'en' ? 'ar' : 'en'))}
        onNavigateRoute={navigateRoute}
        ownerAuthenticated={Boolean(ownerToken && ownerStatus?.authenticated)}
        ownerTab={ownerTab}
        onSelectOwnerTab={setOwnerTab}
        onLockOwner={handleLockOwner}
      />

      {route === 'guest' ? (
        <GuestEvaluationView language={language} />
      ) : loadingOwner && !ownerStatus ? (
        <main className="mx-auto max-w-7xl px-4 py-16 sm:px-8">
          <div className="h-48 animate-pulse rounded-2xl border border-[#E6E0D6] bg-white" />
        </main>
      ) : ownerToken && ownerStatus?.authenticated ? (
        <OwnerDashboardView
          language={language}
          token={ownerToken}
          staticMode={staticMode}
          evaluations={evaluations}
          externalReviews={externalReviews}
          sheetSync={ownerStatus.sheetSync}
          configuredViaEnv={ownerStatus.configuredViaEnv}
          activeTab={ownerTab}
          onSelectTab={setOwnerTab}
          onEvaluationsChange={setEvaluations}
          onExternalReviewsChange={setExternalReviews}
          onSyncChange={handleSyncChange}
          onToggleLanguage={() => setLanguage((prev) => (prev === 'en' ? 'ar' : 'en'))}
        />
      ) : ownerStatus ? (
        <OwnerAuthGate
          language={language}
          status={ownerStatus}
          staticMode={staticMode}
          onAuthenticated={handleAuthenticated}
          onBackToGuest={() => navigateRoute('guest')}
        />
      ) : null}

      <footer className="border-t border-[#E6E0D6] bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-[#786B5D] sm:flex-row sm:px-8">
          <span>{copy.footerNote}</span>
          {route === 'guest' ? (
            <a
              href={staticMode || isSubpathHost() ? '#/owner' : '/owner'}
              onClick={(e) => {
                e.preventDefault();
                navigateRoute('owner');
              }}
              aria-label={copy.navOwner}
              className="inline-flex items-center gap-1 text-[11px] text-[#C5BCB0] transition-colors hover:text-[#574C3F]"
            >
              <Lock className="h-3 w-3" />
              <span>{copy.staffEntry}</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={() => navigateRoute('guest')}
              className="font-medium text-[#574C3F] hover:text-[#141210] hover:underline"
            >
              {copy.navGuest}
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
