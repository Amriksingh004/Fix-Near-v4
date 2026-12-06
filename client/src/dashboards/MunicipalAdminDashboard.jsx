import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PriorityBadge, SlaBadge, StatusBadge } from '../components/Badge';
import { DataTable } from '../components/DataTable';
import { IssueMap } from '../components/IssueMap';
import { Modal } from '../components/Modal';
import { SearchFilterBar } from '../components/SearchFilterBar';
import { StatsCard } from '../components/StatsCard';
import { ErrorState, LoadingState } from '../components/States';
import api from '../services/api';

const PIE_COLORS = ['#e11d48', '#ea580c', '#d97706', '#0d9488'];

export function MunicipalAdminDashboard() {
  const [tab, setTab] = useState('overview');
  const [analytics, setAnalytics] = useState(null);
  const [issues, setIssues] = useState([]);
  const [meta, setMeta] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [wards, setWards] = useState([]);
  const [filters, setFilters] = useState({ search: '', status: '', category: '', priority: '', page: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [assignModalIssue, setAssignModalIssue] = useState(null);
  const [selectedDeptId, setSelectedDeptId] = useState('');

  const [deptForm, setDeptForm] = useState({ name: '', code: '', description: '' });
  const [wardForm, setWardForm] = useState({ name: '', code: '', zone: 'Central', riskMultiplier: 1.0 });

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: '15', page: String(filters.page), sortBy: 'priority' });
      if (filters.search) params.set('search', filters.search);
      if (filters.status) params.set('status', filters.status);
      if (filters.category) params.set('category', filters.category);
      if (filters.priority) params.set('priority', filters.priority);
      if (tab === 'duplicates') params.set('duplicateOnly', 'true');

      const [anaRes, issRes, deptRes, wardRes] = await Promise.all([
        api.get('/analytics/municipal'),
        api.get(`/issues?${params.toString()}`),
        api.get('/departments'),
        api.get('/wards'),
      ]);
      setAnalytics(anaRes.data?.data);
      setIssues(issRes.data?.data?.issues || []);
      setMeta(issRes.data?.meta);
      setDepartments(deptRes.data?.data?.departments || []);
      setWards(wardRes.data?.data?.wards || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load municipal dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [filters, tab]);

  const handleAssignDepartment = async (e) => {
    e.preventDefault();
    await api.post(`/issues/${assignModalIssue._id}/assign-department`, {
      departmentId: selectedDeptId,
      remarks: 'Assigned by Municipal Admin',
    });
    setAssignModalIssue(null);
    setSelectedDeptId('');
    await loadData();
  };

  const handleCreateDepartment = async (e) => {
    e.preventDefault();
    await api.post('/departments', deptForm);
    setDeptForm({ name: '', code: '', description: '' });
    await loadData();
  };

  const handleCreateWard = async (e) => {
    e.preventDefault();
    await api.post('/wards', wardForm);
    setWardForm({ name: '', code: '', zone: 'Central', riskMultiplier: 1.0 });
    await loadData();
  };

  const handleExportCsv = async () => {
    const res = await api.get('/analytics/export-csv', { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fixnear-issues-export.csv';
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const handleRunSLACheck = async () => {
    await api.post('/sla/run-check');
    await loadData();
  };

  if (loading && !analytics) return <LoadingState message="Loading municipal command center..." />;
  if (error) return <ErrorState message={error} onRetry={loadData} />;

  const summary = analytics?.summary || {};

  const columns = [
    {
      key: 'issueCode',
      label: 'Code',
      render: (r) => (
        <Link to={`/issues/${r._id}`} className="font-bold text-teal-700 hover:underline">
          {r.issueCode}
        </Link>
      ),
    },
    {
      key: 'title',
      label: 'Issue',
      render: (r) => (
        <div>
          <p className="font-semibold text-navy-900">{r.title}</p>
          <p className="text-xs text-slate-500">
            {r.category} &bull; {r.ward?.name || 'No Ward'}
          </p>
        </div>
      ),
    },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'priority', label: 'Priority', render: (r) => <PriorityBadge priority={r.priority} score={r.priorityScore} /> },
    { key: 'sla', label: 'SLA', render: (r) => <SlaBadge slaStatus={r.slaStatus} /> },
    {
      key: 'dept',
      label: 'Department',
      render: (r) => <span className="text-xs">{r.assignedDepartment?.name || 'Unassigned'}</span>,
    },
    {
      key: 'actions',
      label: 'Action',
      render: (r) => (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setAssignModalIssue(r);
              setSelectedDeptId(r.assignedDepartment?._id || '');
            }}
            className="rounded bg-navy-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-navy-800"
          >
            Assign Dept
          </button>
          <Link
            to={`/issues/${r._id}`}
            className="rounded border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
          >
            Review
          </Link>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-navy-900">Municipal Operations & Analytics</h2>
          <p className="text-sm text-slate-500">Citywide issue triage, SLA compliance, ward/department oversight, and duplicate review.</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleRunSLACheck}
            className="rounded-lg border border-amber-400 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            Run SLA Check
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            Export CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard title="Total Issues" value={summary.total ?? 0} accent="navy" />
        <StatsCard title="Pending / In Progress" value={(summary.pending ?? 0) + (summary.inProgress ?? 0)} accent="amber" />
        <StatsCard title="Critical Open" value={summary.critical ?? 0} subtitle={`${summary.overdue ?? 0} overdue`} accent="rose" />
        <StatsCard title="Avg Resolution" value={`${summary.avgResolutionHours ?? 0} hrs`} subtitle={`${summary.resolved ?? 0} resolved`} accent="emerald" />
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200">
        {[
          { key: 'overview', label: 'Analytics & Map' },
          { key: 'issues', label: 'All Issues & Triage' },
          { key: 'duplicates', label: 'Duplicate Review Queue' },
          { key: 'org', label: 'Departments & Wards' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 ${
              tab === t.key ? 'border-teal-600 text-teal-700' : 'border-transparent text-slate-500'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-bold text-navy-900 mb-3">Department Performance</h3>
              <div className="h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics?.departmentPerformance || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="total" fill="#102a43" name="Total" />
                    <Bar dataKey="resolved" fill="#0d9488" name="Resolved" />
                    <Bar dataKey="overdue" fill="#e11d48" name="Overdue" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-bold text-navy-900 mb-3">Priority Distribution</h3>
              <div className="h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={summary.byPriority || []}
                      dataKey="count"
                      nameKey="priority"
                      cx="50%"
                      cy="50%"
                      outerRadius={95}
                      label={({ priority, count }) => `${priority} (${count})`}
                    >
                      {(summary.byPriority || []).map((_, idx) => (
                        <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-bold text-navy-900 mb-3">Interactive City Issue Map</h3>
            <IssueMap issues={issues} height="340px" />
          </div>
        </div>
      )}

      {(tab === 'issues' || tab === 'duplicates') && (
        <div className="space-y-4">
          <SearchFilterBar filters={filters} onChange={setFilters} />
          <DataTable
            columns={columns}
            rows={issues}
            meta={meta}
            onPageChange={(page) => setFilters((f) => ({ ...f, page }))}
            emptyTitle={tab === 'duplicates' ? 'No duplicate candidates awaiting review' : 'No issues match filters'}
          />
        </div>
      )}

      {tab === 'org' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <h3 className="text-base font-bold text-navy-900">Departments ({departments.length})</h3>
            <form onSubmit={handleCreateDepartment} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                placeholder="Department Name"
                value={deptForm.name}
                onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                required
                placeholder="Code (e.g. TRF)"
                value={deptForm.code}
                onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <button type="submit" className="rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white">
                + Add Dept
              </button>
            </form>
            <div className="divide-y divide-slate-100">
              {departments.map((d) => (
                <div key={d._id} className="py-2.5 flex justify-between text-xs">
                  <span className="font-semibold text-navy-900">
                    {d.name} ({d.code})
                  </span>
                  <span className="text-slate-500">{d.contactEmail || 'Active'}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <h3 className="text-base font-bold text-navy-900">Wards ({wards.length})</h3>
            <form onSubmit={handleCreateWard} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                required
                placeholder="Ward Name"
                value={wardForm.name}
                onChange={(e) => setWardForm({ ...wardForm, name: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                required
                placeholder="Code"
                value={wardForm.code}
                onChange={(e) => setWardForm({ ...wardForm, code: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                placeholder="Zone"
                value={wardForm.zone}
                onChange={(e) => setWardForm({ ...wardForm, zone: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <button type="submit" className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white">
                + Add Ward
              </button>
            </form>
            <div className="divide-y divide-slate-100">
              {wards.map((w) => (
                <div key={w._id} className="py-2.5 flex justify-between text-xs">
                  <span className="font-semibold text-navy-900">
                    {w.name} ({w.code})
                  </span>
                  <span className="text-slate-500">
                    Zone: {w.zone} &bull; Risk x{w.riskMultiplier}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <Modal
        isOpen={Boolean(assignModalIssue)}
        onClose={() => setAssignModalIssue(null)}
        title={`Assign Department: ${assignModalIssue?.issueCode || ''}`}
      >
        <form onSubmit={handleAssignDepartment} className="space-y-4">
          <select
            required
            value={selectedDeptId}
            onChange={(e) => setSelectedDeptId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="">Select department...</option>
            {departments.map((d) => (
              <option key={d._id} value={d._id}>
                {d.name} ({d.code})
              </option>
            ))}
          </select>
          <button type="submit" className="w-full rounded-lg bg-navy-900 py-2 text-sm font-semibold text-white">
            Confirm Department Assignment
          </button>
        </form>
      </Modal>
    </div>
  );
}
