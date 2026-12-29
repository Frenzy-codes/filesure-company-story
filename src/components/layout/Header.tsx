import {
  AlertTriangle,
  Calendar,
  Clock,
  FileSearch,
  FileSpreadsheet,
  HelpCircle,
  LayoutDashboard,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { formatDisplayDate } from '../../lib/dateUtils';
import type { ProcessedDataset } from '../../types/filing';

export type DashboardTab =
  | 'overview'
  | 'financials'
  | 'timeline'
  | 'quality'
  | 'register'
  | 'gaps';

interface TabDefinition {
  id: DashboardTab;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: number;
  badgeTone?: 'amber' | 'slate';
}

interface HeaderProps {
  dataset: ProcessedDataset;
  activeTab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
}

export function Header({ dataset, activeTab, onTabChange }: HeaderProps) {
  const alertCount =
    dataset.summary.anomaliesBySeverity.critical +
    dataset.summary.anomaliesBySeverity.high;

  const tabs: TabDefinition[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'financials', label: 'Financials', icon: TrendingUp },
    { id: 'timeline', label: 'Timeline', icon: Clock },
    {
      id: 'quality',
      label: 'Data Quality',
      icon: AlertTriangle,
      badge: alertCount,
      badgeTone: alertCount > 0 ? 'amber' : 'slate',
    },
    {
      id: 'register',
      label: 'Filing Register',
      icon: FileSpreadsheet,
      badge: dataset.summary.rawRecordCount,
      badgeTone: 'slate',
    },
    { id: 'gaps', label: 'Gaps & Governance', icon: HelpCircle },
  ];

  const { dateRange } = dataset.summary;
  const incDate = dataset.incorporation?.filed.iso;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Top identity bar */}
        <div className="flex flex-col gap-3 py-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3.5 sm:items-center">
            {/* FileSure Brand Mark */}
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0f172a] text-white shadow-sm"
              aria-hidden="true"
            >
              <FileSearch className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-xs font-semibold tracking-wider text-[#1e3a5f] uppercase">
                  FileSure
                </span>
                <span className="text-slate-300" aria-hidden="true">
                  /
                </span>
                <span className="text-xs font-medium text-slate-500">
                  Company Story Intelligence
                </span>
              </div>
              <h1 className="truncate text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                {dataset.company}
              </h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                <span>CIN: Not provided in source dataset</span>
                {incDate && (
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Calendar className="h-3 w-3 text-slate-400" aria-hidden="true" />
                    Incorporated {formatDisplayDate(incDate)}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
              Fictional MCA filing dataset
            </span>
            {dateRange && (
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 tabular-nums">
                Latest filing: {formatDisplayDate(dateRange.latestIso)}
              </span>
            )}
          </div>
        </div>

        {/* Navigation tabs */}
        <nav
          aria-label="Dashboard sections"
          className="thin-scroll -mb-px flex gap-1 overflow-x-auto"
          role="tablist"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onTabChange(tab.id)}
                className={`group inline-flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                  isActive
                    ? 'border-[#1e3a5f] text-slate-900'
                    : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${
                    isActive ? 'text-[#1e3a5f]' : 'text-slate-400 group-hover:text-slate-600'
                  }`}
                  aria-hidden="true"
                />
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                      tab.badgeTone === 'amber'
                        ? 'bg-amber-100 text-amber-800'
                        : isActive
                          ? 'bg-slate-200 text-slate-800'
                          : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
