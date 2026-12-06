import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PriorityBadge, StatusBadge } from '../components/Badge';
import { IssueMap } from '../components/IssueMap';
import { StatsCard } from '../components/StatsCard';
import { ErrorState, LoadingState } from '../components/States';
import api from '../services/api';
import { formatDate } from '../utils/formatters';

const CHART_COLORS = ['#0d9488', '#102a43', '#2563eb', '#d97706', '#e11d48', '#7c3aed', '#059669', '#64748b'];

export function PublicTransparencyPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadPublicStats = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/analytics/public');
      setData(res.data?.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load transparency data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPublicStats();
  }, []);

  if (loading) return <LoadingState message="Loading public civic transparency dashboard..." />;
  if (error) return <ErrorState message={error} onRetry={loadPublicStats} />;

  const { summary, departmentPerformance = [], wardPerformance = [], trends = [], mapIssues = [] } = data || {};

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-8">
      {/* Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-navy-900 via-navy-800 to-teal-800 p-6 sm:p-8 text-white shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-teal-300">
              Open Civic Governance
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-bold">
              FixNear Public Transparency Portal
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-200">
              Live municipal accountability metrics across wards and departments. Citizen identities are strictly anonymized.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/register"
              className="rounded-lg bg-teal-500 px-4 py-2.5 text-sm font-semibold text-navy-950 hover:bg-teal-400"
            >
              Report Civic Issue
            </Link>
            <Link
              to="/login"
              className="rounded-lg border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20"
            >
              Sign In
            </Link>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard title="Total Reported Issues" value={summary?.total ?? 0} accent="navy" />
        <StatsCard title="Resolved Issues" value={summary?.resolved ?? 0} accent="emerald" />
        <StatsCard
          title="Pending & Active"
          value={(summary?.pending ?? 0) + (summary?.inProgress ?? 0)}
          accent="amber"
        />
        <StatsCard
          title="Avg Resolution Time"
          value={`${summary?.avgResolutionHours ?? 0} hrs`}
          subtitle="From report to resolution"
          accent="teal"
        />
      </div>

      {/* Map + Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-navy-900 mb-3">Public Issue Map</h2>
          <IssueMap issues={mapIssues} height="340px" />
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-navy-900 mb-3">14-Day Reporting & Resolution Trends</h2>
          <div className="h-[340px]">
            {trends.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No recent trend data available
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="reported" stroke="#102a43" strokeWidth={2} name="Reported" />
                  <Line type="monotone" dataKey="resolved" stroke="#0d9488" strokeWidth={2} name="Resolved" />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Category & Department Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-navy-900 mb-3">Issues by Category</h2>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={summary?.byCategory || []}
                  dataKey="count"
                  nameKey="category"
                  cx="50%"
                  cy="50%"
                  outerRadius={100}
                  label={({ category, count }) => `${category.split(' ')[0]} (${count})`}
                >
                  {(summary?.byCategory || []).map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-navy-900 mb-3">Department Performance</h2>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={departmentPerformance}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="total" fill="#102a43" name="Total" radius={[4, 4, 0, 0]} />
                <Bar dataKey="resolved" fill="#0d9488" name="Resolved" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Ward-wise Performance Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-navy-900 mb-4">Ward-Wise Resolution Performance</h2>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-xs font-semibold text-slate-600 uppercase">Ward</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-600 uppercase">Zone</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-600 uppercase">Total Issues</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-600 uppercase">Resolved</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-600 uppercase">Pending</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-600 uppercase">Resolution Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {wardPerformance.map((w) => (
                <tr key={w.wardId}>
                  <td className="px-4 py-3 font-medium text-slate-900">{w.name}</td>
                  <td className="px-4 py-3 text-slate-600">{w.zone}</td>
                  <td className="px-4 py-3">{w.total}</td>
                  <td className="px-4 py-3 text-emerald-700 font-semibold">{w.resolved}</td>
                  <td className="px-4 py-3 text-amber-700">{w.pending}</td>
                  <td className="px-4 py-3 font-semibold text-teal-700">{w.resolutionRate}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Public Issues */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-navy-900 mb-4">Recent Reported Issues</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {mapIssues.slice(0, 6).map((issue) => (
            <div key={issue._id} className="rounded-xl border border-slate-200 p-4 hover:border-teal-400 transition-colors">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-navy-800">{issue.issueCode}</span>
                <div className="flex items-center gap-2">
                  <PriorityBadge priority={issue.priority} />
                  <StatusBadge status={issue.status} />
                </div>
              </div>
              <h3 className="mt-2 font-semibold text-slate-900 text-sm">{issue.title}</h3>
              <p className="mt-1 text-xs text-slate-500">
                {issue.category} &bull; {issue.ward?.name || issue.address || 'City Area'} &bull;{' '}
                {formatDate(issue.createdAt)}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
