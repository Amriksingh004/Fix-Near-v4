import { ISSUE_CATEGORIES, ISSUE_STATUSES, PRIORITY_LEVELS } from '../utils/constants';

export function SearchFilterBar({ filters, onChange, showStatus = true, showPriority = true, showCategory = true }) {
  const handle = (field, value) => {
    onChange({ ...filters, [field]: value, page: 1 });
  };

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <input
        type="text"
        value={filters.search || ''}
        onChange={(e) => handle('search', e.target.value)}
        placeholder="Search by code, title, or address..."
        className="min-w-[220px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
      />
      {showCategory && (
        <select
          value={filters.category || ''}
          onChange={(e) => handle('category', e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
        >
          <option value="">All Categories</option>
          {ISSUE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      )}
      {showStatus && (
        <select
          value={filters.status || ''}
          onChange={(e) => handle('status', e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
        >
          <option value="">All Statuses</option>
          {ISSUE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
      )}
      {showPriority && (
        <select
          value={filters.priority || ''}
          onChange={(e) => handle('priority', e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
        >
          <option value="">All Priorities</option>
          {PRIORITY_LEVELS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
