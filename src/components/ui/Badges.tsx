import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Copy,
  FileWarning,
  HelpCircle,
  Info,
  Replace,
} from 'lucide-react';
import type {
  AnomalyConfirmation,
  AnomalySeverity,
} from '../../types/filing';

const SEVERITY_STYLES: Readonly<Record<AnomalySeverity, string>> = {
  critical: 'bg-rose-50 text-rose-800 border-rose-200',
  high: 'bg-amber-50 text-amber-800 border-amber-200',
  medium: 'bg-orange-50 text-orange-800 border-orange-200',
  low: 'bg-slate-100 text-slate-700 border-slate-200',
};

const SEVERITY_LABEL: Readonly<Record<AnomalySeverity, string>> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export function SeverityBadge({ severity }: { severity: AnomalySeverity }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wide uppercase ${SEVERITY_STYLES[severity]}`}
    >
      {severity === 'critical' ? (
        <AlertOctagon className="h-3 w-3 shrink-0" aria-hidden="true" />
      ) : severity === 'high' ? (
        <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
      ) : severity === 'medium' ? (
        <FileWarning className="h-3 w-3 shrink-0" aria-hidden="true" />
      ) : (
        <Info className="h-3 w-3 shrink-0" aria-hidden="true" />
      )}
      {SEVERITY_LABEL[severity]}
    </span>
  );
}

const CONFIRMATION_STYLES: Readonly<Record<AnomalyConfirmation, string>> = {
  confirmed: 'bg-slate-900 text-white border-slate-900',
  suspected: 'bg-amber-100 text-amber-900 border-amber-300',
  informational: 'bg-blue-50 text-blue-800 border-blue-200',
};

const CONFIRMATION_LABEL: Readonly<Record<AnomalyConfirmation, string>> = {
  confirmed: 'Confirmed',
  suspected: 'Suspected',
  informational: 'Informational',
};

export function ConfirmationBadge({
  confirmation,
}: {
  confirmation: AnomalyConfirmation;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${CONFIRMATION_STYLES[confirmation]}`}
    >
      {confirmation === 'confirmed' ? (
        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
      ) : confirmation === 'suspected' ? (
        <HelpCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
      ) : (
        <Info className="h-3 w-3 shrink-0" aria-hidden="true" />
      )}
      {CONFIRMATION_LABEL[confirmation]}
    </span>
  );
}

export type RegisterRowStatus = 'active' | 'revised' | 'superseded' | 'duplicate';

const STATUS_STYLES: Readonly<Record<RegisterRowStatus, string>> = {
  active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  revised: 'bg-blue-50 text-blue-800 border-blue-200',
  superseded: 'bg-slate-100 text-slate-600 border-slate-300',
  duplicate: 'bg-amber-50 text-amber-800 border-amber-200',
};

const STATUS_LABELS: Readonly<Record<RegisterRowStatus, string>> = {
  active: 'Active',
  revised: 'Active · Revised',
  superseded: 'Superseded',
  duplicate: 'Duplicate Copy',
};

export function FilingStatusBadge({ status }: { status: RegisterRowStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${STATUS_STYLES[status]}`}
    >
      {status === 'duplicate' && <Copy className="h-3 w-3 shrink-0" aria-hidden="true" />}
      {(status === 'revised' || status === 'superseded') && (
        <Replace className="h-3 w-3 shrink-0" aria-hidden="true" />
      )}
      {STATUS_LABELS[status]}
    </span>
  );
}

export function FilingIdChip({
  id,
  onClick,
  muted = false,
}: {
  id: string;
  onClick?: (id: string) => void;
  muted?: boolean;
}) {
  const baseClass = `inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums transition-colors ${
    muted
      ? 'border-slate-200 bg-slate-50 text-slate-500'
      : 'border-slate-200 bg-slate-50 text-slate-700'
  }`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={() => onClick(id)}
        className={`${baseClass} cursor-pointer hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-500/40`}
        title={`Inspect filing ${id} in Register`}
      >
        {id}
      </button>
    );
  }

  return <span className={baseClass}>{id}</span>;
}

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${className}`}
    >
      {children}
    </div>
  );
}
