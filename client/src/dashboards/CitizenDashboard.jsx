import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PriorityBadge, SlaBadge, StatusBadge } from '../components/Badge';
import { DataTable } from '../components/DataTable';
import { SearchFilterBar } from '../components/SearchFilterBar';
import { StatsCard } from '../components/StatsCard';
import { ErrorState, LoadingState } from '../components/States';
import { useNotifications } from '../hooks/useNotifications';
import api from '../services/api';
import { formatDate, formatRelativeTime } from '../utils/formatters';

export function CitizenDashboard() {
  const { notifications } = useNotifications();
  const [summary, setSummary] = useState(null);
  const [issues, setIssues] = useState([]);
  const [meta, setMeta] = useState(null);
  const [filters, setFilters] = useState({ search: '', status: '', category: '', priority: '', page: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ mine: 'true', limit: '10', page: String(filters.page) });
      if (filters.search) params.set('search', filters.search);
      if (filters.status) params.set('status', filters.status);
      if (filters.category) params.set('category', filters.category);
      if (filters.priority) params.set('priority', filters.priority);

      const [analyticsRes, issuesRes] = await Promise.all([
        api.get('/analytics/citizen'),
        api.get(`/issues?${params.toString()}`),
      ]);
      setSummary(analyticsRes.data?.data?.summary);
      setIssues(issuesRes.data?.data?.issues || []);
      setMeta(issuesRes.data?.meta);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load citizen dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [filters]);

  const columns = [
    {
      key: 'issueCode',
      label: 'Code',
      render: (row) => (
        <Link to={`/issues/${row._id}`} className="font-bold text-teal-700 hover:underline">
          {row.issueCode}
        </Link>
      ),
    },
    {
      key: 'title',
      label: 'Issue',
      render: (row) => (
        <div>
          <Link to={`/issues/${row._id}`} className="font-semibold text-navy-900 hover:text-teal-700">
            {row.title}
          </Link>
          <p className="text-xs text-slate-500">{row.category}</p>
        </div>
      ),
    },
    { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'priority',
      label: 'Priority',
      render: (row) => <PriorityBadge priority={row.priority} score={row.priorityScore} />,
    },
    { key: 'slaStatus', label: 'SLA', render: (row) => <SlaBadge slaStatus={row.slaStatus} /> },
    { key: 'createdAt', label: 'Reported', render: (row) => <span className="text-xs">{formatDate(row.createdAt)}</span> },
    {
      key: 'actions',
      label: 'Action',
      render: (row) => (
        <Link
          to={`/issues/${row._id}`}
          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          {['RESOLVED', 'CITIZEN_VERIFICATION'].includes(row.status) ? 'Verify / View' : 'Track'}
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-navy-900">Citizen Command Center</h2>
          <p className="text-sm text-slate-500">Track your submitted civic reports and verify completed repairs.</p>
        </div>
        <div className="flex gap-3">
          <Link
            to="/issues/nearby"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Nearby Issues
          </Link>
          <Link
            to="/issues/report"
            className="rounded-lg bg-teal-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-teal-700"
          >
            + Report New Issue
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard title="Total Submitted" value={summary?.total ?? 0} accent="navy" />
        <StatsCard title="Pending Review" value={summary?.pending ?? 0} accent="amber" />
        <StatsCard title="In Progress" value={summary?.inProgress ?? 0} accent="indigo" />
        <StatsCard title="Resolved / Closed" value={summary?.resolved ?? 0} accent="emerald" />
      </div>

      <SearchFilterBar filters={filters} onChange={setFilters} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          {loading ? (
            <LoadingState />
          ) : error ? (
            <ErrorState message={error} onRetry={loadDashboard} />
          ) : (
            <DataTable
              columns={columns}
              rows={issues}
              meta={meta}
              onPageChange={(page) => setFilters((f) => ({ ...f, page }))}
              emptyTitle="You have not submitted any issues yet"
            />
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm h-fit">
          <h3 className="text-sm font-bold text-navy-900 mb-3">Recent Activity & Alerts</h3>
          <div className="space-y-3">
            {notifications.length === 0 ? (
              <p className="text-xs text-slate-400">No recent notifications.</p>
            ) : (
              notifications.slice(0, 6).map((n) => (
                <div key={n._id} className="border-l-2 border-teal-500 pl-3 py-1">
                  <p className="text-xs font-semibold text-slate-800">{n.title}</p>
                  <p className="text-xs text-slate-500">{n.message}</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">{formatRelativeTime(n.createdAt)}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
