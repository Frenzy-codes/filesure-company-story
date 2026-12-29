import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { AlertCircle, FileSearch, Loader2, RefreshCw } from 'lucide-react';
import { Footer } from './components/layout/Footer';
import { Header, type DashboardTab } from './components/layout/Header';
import { OverviewTab } from './components/overview/OverviewTab';
import { loadAndProcessFilings } from './lib/filingProcessor';
import type { ProcessedDataset } from './types/filing';

const FinancialsTab = lazy(() =>
  import('./components/financials/FinancialsTab').then((m) => ({
    default: m.FinancialsTab,
  }))
);
const TimelineTab = lazy(() =>
  import('./components/timeline/TimelineTab').then((m) => ({
    default: m.TimelineTab,
  }))
);
const DataQualityTab = lazy(() =>
  import('./components/quality/DataQualityTab').then((m) => ({
    default: m.DataQualityTab,
  }))
);
const FilingRegisterTab = lazy(() =>
  import('./components/register/FilingRegisterTab').then((m) => ({
    default: m.FilingRegisterTab,
  }))
);
const GapsTab = lazy(() =>
  import('./components/gaps/GapsTab').then((m) => ({
    default: m.GapsTab,
  }))
);

function TabFallback() {
  return (
    <div
      className="flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-8 text-center"
      role="status"
      aria-live="polite"
    >
      <Loader2 className="h-5 w-5 animate-spin text-[#1e3a5f]" aria-hidden="true" />
      <p className="mt-2.5 text-xs font-medium text-slate-600">Loading section...</p>
    </div>
  );
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; dataset: ProcessedDataset };

export default function App() {
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' });
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [focusedFilingId, setFocusedFilingId] = useState<string | null>(null);

  const fetchDataset = useCallback(async () => {
    setLoadState({ status: 'loading' });
    try {
      const dataset = await loadAndProcessFilings('/data/filings.json');
      setLoadState({ status: 'ready', dataset });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'An unexpected error occurred while loading filings data.';
      setLoadState({ status: 'error', message });
    }
  }, []);

  useEffect(() => {
    void fetchDataset();
  }, [fetchDataset]);

  const handleInspectFiling = useCallback((filingId: string) => {
    setFocusedFilingId(filingId);
    setActiveTab('register');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleClearFocus = useCallback(() => {
    setFocusedFilingId(null);
  }, []);

  const handleTabChange = useCallback((tab: DashboardTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (loadState.status === 'loading') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0f172a] text-white shadow-sm">
          <FileSearch className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="mt-4 flex items-center gap-2 text-sm font-medium text-slate-700">
          <Loader2 className="h-4 w-4 animate-spin text-[#1e3a5f]" aria-hidden="true" />
          <span>Loading and validating company filings...</span>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Reading /data/filings.json and running anomaly checks
        </p>
      </div>
    );
  }

  if (loadState.status === 'error') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-700">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="mt-3 text-base font-semibold text-slate-900">
            Unable to Load Filings Dataset
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            {loadState.message}
          </p>
          <button
            type="button"
            onClick={() => void fetchDataset()}
            className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0f172a] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry Loading
          </button>
        </div>
      </div>
    );
  }

  const { dataset } = loadState;

  if (dataset.filings.length === 0) {
    return (
      <div className="flex min-h-screen flex-col bg-slate-50">
        <Header dataset={dataset} activeTab={activeTab} onTabChange={handleTabChange} />
        <main className="mx-auto flex w-full max-w-7xl flex-1 items-center justify-center px-4 py-16">
          <div className="max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center">
            <h2 className="text-base font-semibold text-slate-900">
              No Filing Records Available
            </h2>
            <p className="mt-1.5 text-xs text-slate-600">
              The dataset loaded successfully for {dataset.company}, but contained zero filings.
            </p>
          </div>
        </main>
        <Footer dataset={dataset} />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Header dataset={dataset} activeTab={activeTab} onTabChange={handleTabChange} />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {activeTab === 'overview' && (
          <OverviewTab
            dataset={dataset}
            onNavigateTab={handleTabChange}
            onInspectFiling={handleInspectFiling}
          />
        )}
        <Suspense fallback={<TabFallback />}>
          {activeTab === 'financials' && (
            <FinancialsTab dataset={dataset} onInspectFiling={handleInspectFiling} />
          )}
          {activeTab === 'timeline' && (
            <TimelineTab dataset={dataset} onInspectFiling={handleInspectFiling} />
          )}
          {activeTab === 'quality' && (
            <DataQualityTab dataset={dataset} onInspectFiling={handleInspectFiling} />
          )}
          {activeTab === 'register' && (
            <FilingRegisterTab
              dataset={dataset}
              focusedFilingId={focusedFilingId}
              onClearFocus={handleClearFocus}
            />
          )}
          {activeTab === 'gaps' && (
            <GapsTab dataset={dataset} onInspectFiling={handleInspectFiling} />
          )}
        </Suspense>
      </main>

      <Footer dataset={dataset} />
    </div>
  );
}
