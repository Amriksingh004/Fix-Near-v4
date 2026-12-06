const STATUS_STYLES = {
  SUBMITTED: 'bg-slate-100 text-slate-700 border-slate-200',
  UNDER_REVIEW: 'bg-sky-50 text-sky-700 border-sky-200',
  VERIFIED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  ASSIGNED: 'bg-blue-50 text-blue-700 border-blue-200',
  ACCEPTED: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  IN_PROGRESS: 'bg-amber-50 text-amber-700 border-amber-200',
  RESOLVED: 'bg-teal-50 text-teal-700 border-teal-200',
  CITIZEN_VERIFICATION: 'bg-purple-50 text-purple-700 border-purple-200',
  CLOSED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  REOPENED: 'bg-orange-50 text-orange-700 border-orange-200',
  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
};

const PRIORITY_STYLES = {
  CRITICAL: 'bg-rose-100 text-rose-800 border-rose-300',
  HIGH: 'bg-orange-100 text-orange-800 border-orange-300',
  MEDIUM: 'bg-amber-100 text-amber-800 border-amber-300',
  LOW: 'bg-slate-100 text-slate-700 border-slate-300',
};

const SLA_STYLES = {
  ON_TRACK: 'bg-teal-50 text-teal-700 border-teal-200',
  WARNING: 'bg-amber-50 text-amber-800 border-amber-300',
  BREACHED: 'bg-rose-50 text-rose-800 border-rose-300',
  MET: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export function StatusBadge({ status }) {
  const cls = STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cls}`}>
      {String(status || '').replace(/_/g, ' ')}
    </span>
  );
}

export function PriorityBadge({ priority, score }) {
  const cls = PRIORITY_STYLES[priority] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cls}`}>
      <span>{priority}</span>
      {score !== undefined && <span className="opacity-75">({Math.round(score)})</span>}
    </span>
  );
}

export function SlaBadge({ slaStatus }) {
  const cls = SLA_STYLES[slaStatus] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${cls}`}>
      {String(slaStatus || 'ON_TRACK').replace(/_/g, ' ')}
    </span>
  );
}
