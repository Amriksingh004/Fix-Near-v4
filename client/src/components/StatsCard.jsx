export function StatsCard({ title, value, subtitle, accent = 'teal', icon = null }) {
  const accents = {
    navy: 'border-l-navy-800 text-navy-900',
    teal: 'border-l-teal-600 text-teal-700',
    amber: 'border-l-amber-500 text-amber-700',
    rose: 'border-l-rose-600 text-rose-700',
    emerald: 'border-l-emerald-600 text-emerald-700',
    indigo: 'border-l-indigo-600 text-indigo-700',
  };

  return (
    <div
      className={`bg-white rounded-xl border border-slate-200 border-l-4 ${accents[accent] || accents.teal} p-5 shadow-sm`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{title}</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
          {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
        </div>
        {icon && <div className="p-2.5 rounded-lg bg-slate-50 text-slate-600">{icon}</div>}
      </div>
    </div>
  );
}
