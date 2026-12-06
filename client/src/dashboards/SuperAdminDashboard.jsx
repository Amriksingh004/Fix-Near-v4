import { useEffect, useState } from 'react';
import { DataTable } from '../components/DataTable';
import { Modal } from '../components/Modal';
import { StatsCard } from '../components/StatsCard';
import { ErrorState, LoadingState } from '../components/States';
import api from '../services/api';
import { PRIORITY_LEVELS, ROLES, ROLE_LABELS } from '../utils/constants';
import { formatDateTime } from '../utils/formatters';

export function SuperAdminDashboard() {
  const [tab, setTab] = useState('users');
  const [analytics, setAnalytics] = useState(null);
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [categories, setCategories] = useState([]);
  const [slaConfigs, setSlaConfigs] = useState([]);
  const [priorityConfig, setPriorityConfig] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [userModalOpen, setUserModalOpen] = useState(false);
  const [userForm, setUserForm] = useState({
    name: '',
    email: '',
    password: '',
    role: ROLES.DEPARTMENT_ADMIN,
    department: '',
  });

  const [catForm, setCatForm] = useState({ name: '', baseRiskScore: 60, defaultDepartment: '' });
  const [slaForm, setSlaForm] = useState({
    name: 'Custom SLA',
    priority: 'HIGH',
    department: '',
    responseHours: 4,
    resolutionHours: 24,
    warningThresholdPercent: 80,
  });

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [anaRes, usrRes, deptRes, catRes, slaRes, prioRes, audRes] = await Promise.all([
        api.get('/analytics/super-admin'),
        api.get('/users?limit=50'),
        api.get('/departments'),
        api.get('/categories'),
        api.get('/sla'),
        api.get('/priority-config'),
        api.get('/audit-logs?limit=40'),
      ]);
      setAnalytics(anaRes.data?.data);
      setUsers(usrRes.data?.data?.users || []);
      setDepartments(deptRes.data?.data?.departments || []);
      setCategories(catRes.data?.data?.categories || []);
      setSlaConfigs(slaRes.data?.data?.slaConfigs || []);
      setPriorityConfig(prioRes.data?.data?.priorityConfig);
      setAuditLogs(audRes.data?.data?.logs || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load super admin console');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    await api.post('/users', {
      ...userForm,
      department: userForm.department || null,
    });
    setUserModalOpen(false);
    setUserForm({ name: '', email: '', password: '', role: ROLES.DEPARTMENT_ADMIN, department: '' });
    await loadAll();
  };

  const handleToggleUserStatus = async (u) => {
    await api.patch(`/users/${u._id}/status`, { isActive: !u.isActive });
    await loadAll();
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    await api.post('/categories', {
      ...catForm,
      baseRiskScore: Number(catForm.baseRiskScore),
      defaultDepartment: catForm.defaultDepartment || null,
    });
    setCatForm({ name: '', baseRiskScore: 60, defaultDepartment: '' });
    await loadAll();
  };

  const handleUpsertSLA = async (e) => {
    e.preventDefault();
    await api.put('/sla', {
      ...slaForm,
      department: slaForm.department || null,
      responseHours: Number(slaForm.responseHours),
      resolutionHours: Number(slaForm.resolutionHours),
      warningThresholdPercent: Number(slaForm.warningThresholdPercent),
    });
    await loadAll();
  };

  const handleSavePriorityConfig = async (e) => {
    e.preventDefault();
    await api.put('/priority-config', {
      weights: priorityConfig.weights,
      thresholds: priorityConfig.thresholds,
    });
    await loadAll();
  };

  if (loading) return <LoadingState message="Loading Super Admin control plane..." />;
  if (error) return <ErrorState message={error} onRetry={loadAll} />;

  const sys = analytics?.system || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-navy-900">Super Admin System Governance</h2>
          <p className="text-sm text-slate-500">Manage users, categories, SLA policies, priority weights, and security audit logs.</p>
        </div>
        <button
          type="button"
          onClick={() => setUserModalOpen(true)}
          className="rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800"
        >
          + Create System User
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard title="Total Accounts" value={sys.totalUsers ?? 0} subtitle={`${sys.activeUsers ?? 0} active`} accent="navy" />
        <StatsCard title="Total Civic Issues" value={analytics?.summary?.total ?? 0} accent="teal" />
        <StatsCard title="SLA Breached / Overdue" value={analytics?.summary?.overdue ?? 0} accent="rose" />
        <StatsCard title="24h Audit Events" value={sys.auditEventsLast24h ?? 0} accent="indigo" />
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200">
        {[
          { key: 'users', label: `Users (${users.length})` },
          { key: 'categories', label: `Categories (${categories.length})` },
          { key: 'sla', label: `SLA Policies (${slaConfigs.length})` },
          { key: 'priority', label: 'Priority Engine' },
          { key: 'audit', label: 'Audit Logs' },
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

      {tab === 'users' && (
        <DataTable
          columns={[
            { key: 'name', label: 'Name', render: (u) => <span className="font-semibold">{u.name}</span> },
            { key: 'email', label: 'Email' },
            { key: 'role', label: 'Role', render: (u) => <span className="text-xs font-semibold text-navy-800">{ROLE_LABELS[u.role]}</span> },
            { key: 'dept', label: 'Department', render: (u) => u.department?.name || '—' },
            {
              key: 'active',
              label: 'Status',
              render: (u) => (
                <span className={`text-xs font-bold ${u.isActive ? 'text-emerald-700' : 'text-rose-600'}`}>
                  {u.isActive ? 'Active' : 'Deactivated'}
                </span>
              ),
            },
            {
              key: 'action',
              label: 'Action',
              render: (u) => (
                <button
                  type="button"
                  onClick={() => handleToggleUserStatus(u)}
                  className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                >
                  {u.isActive ? 'Deactivate' : 'Activate'}
                </button>
              ),
            },
          ]}
          rows={users}
        />
      )}

      {tab === 'categories' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateCategory} className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap gap-3 items-end">
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">Category Name</label>
              <input
                type="text"
                required
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">Base Risk (0-100)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={catForm.baseRiskScore}
                onChange={(e) => setCatForm({ ...catForm, baseRiskScore: e.target.value })}
                className="mt-1 w-28 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">Default Dept</label>
              <select
                value={catForm.defaultDepartment}
                onChange={(e) => setCatForm({ ...catForm, defaultDepartment: e.target.value })}
                className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white"
              >
                <option value="">None</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="rounded-lg bg-teal-600 px-4 py-1.5 text-xs font-semibold text-white">
              Add Category
            </button>
          </form>

          <DataTable
            columns={[
              { key: 'name', label: 'Category', render: (c) => <span className="font-semibold">{c.name}</span> },
              { key: 'baseRiskScore', label: 'Base Risk Score' },
              { key: 'defaultDepartment', label: 'Default Department', render: (c) => c.defaultDepartment?.name || '—' },
            ]}
            rows={categories}
          />
        </div>
      )}

      {tab === 'sla' && (
        <div className="space-y-4">
          <form onSubmit={handleUpsertSLA} className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">Priority</label>
              <select
                value={slaForm.priority}
                onChange={(e) => setSlaForm({ ...slaForm, priority: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
              >
                {PRIORITY_LEVELS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">Department</label>
              <select
                value={slaForm.department}
                onChange={(e) => setSlaForm({ ...slaForm, department: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="">Global Default</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">Response (hrs)</label>
              <input
                type="number"
                min={1}
                value={slaForm.responseHours}
                onChange={(e) => setSlaForm({ ...slaForm, responseHours: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">Resolution (hrs)</label>
              <input
                type="number"
                min={1}
                value={slaForm.resolutionHours}
                onChange={(e) => setSlaForm({ ...slaForm, resolutionHours: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-600">Warn %</label>
              <input
                type="number"
                min={10}
                max={99}
                value={slaForm.warningThresholdPercent}
                onChange={(e) => setSlaForm({ ...slaForm, warningThresholdPercent: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <button type="submit" className="rounded-lg bg-navy-900 px-3 py-2 text-xs font-semibold text-white">
              Save SLA
            </button>
          </form>

          <DataTable
            columns={[
              { key: 'name', label: 'Policy Name' },
              { key: 'priority', label: 'Priority' },
              { key: 'department', label: 'Department', render: (s) => s.department?.name || 'Global' },
              { key: 'responseHours', label: 'Response (h)' },
              { key: 'resolutionHours', label: 'Resolution (h)' },
              { key: 'warningThresholdPercent', label: 'Warn At %' },
            ]}
            rows={slaConfigs}
          />
        </div>
      )}

      {tab === 'priority' && priorityConfig && (
        <form onSubmit={handleSavePriorityConfig} className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 max-w-2xl">
          <h3 className="text-base font-bold text-navy-900">Smart Priority Engine Configuration</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { key: 'severity', label: 'Severity %' },
              { key: 'supportingReports', label: 'Reports %' },
              { key: 'locationRisk', label: 'Location Risk %' },
              { key: 'issueAge', label: 'Issue Age %' },
            ].map((item) => (
              <div key={item.key}>
                <label className="block text-xs font-semibold text-slate-600">{item.label}</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={priorityConfig.weights[item.key]}
                  onChange={(e) =>
                    setPriorityConfig({
                      ...priorityConfig,
                      weights: { ...priorityConfig.weights, [item.key]: Number(e.target.value) },
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-4">
            {[
              { key: 'critical', label: 'Critical Threshold' },
              { key: 'high', label: 'High Threshold' },
              { key: 'medium', label: 'Medium Threshold' },
            ].map((item) => (
              <div key={item.key}>
                <label className="block text-xs font-semibold text-slate-600">{item.label}</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={priorityConfig.thresholds[item.key]}
                  onChange={(e) =>
                    setPriorityConfig({
                      ...priorityConfig,
                      thresholds: { ...priorityConfig.thresholds, [item.key]: Number(e.target.value) },
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            ))}
          </div>

          <button type="submit" className="rounded-lg bg-teal-600 px-5 py-2 text-sm font-semibold text-white">
            Save & Recalculate Open Issues
          </button>
        </form>
      )}

      {tab === 'audit' && (
        <DataTable
          columns={[
            { key: 'createdAt', label: 'Timestamp', render: (l) => <span className="text-xs">{formatDateTime(l.createdAt)}</span> },
            { key: 'action', label: 'Action', render: (l) => <span className="font-semibold text-xs text-navy-900">{l.action}</span> },
            { key: 'actor', label: 'Actor', render: (l) => <span className="text-xs">{l.actor?.email || 'SYSTEM'} ({l.actorRole})</span> },
            { key: 'resourceType', label: 'Resource', render: (l) => <span className="text-xs">{l.resourceType}</span> },
          ]}
          rows={auditLogs}
        />
      )}

      <Modal isOpen={userModalOpen} onClose={() => setUserModalOpen(false)} title="Create System User">
        <form onSubmit={handleCreateUser} className="space-y-4">
          <input
            type="text"
            required
            placeholder="Full Name"
            value={userForm.name}
            onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="email"
            required
            placeholder="Email"
            value={userForm.email}
            onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="Password (min 8 chars)"
            value={userForm.password}
            onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={userForm.role}
            onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            {Object.values(ROLES).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
          <select
            value={userForm.department}
            onChange={(e) => setUserForm({ ...userForm, department: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="">No Department</option>
            {departments.map((d) => (
              <option key={d._id} value={d._id}>
                {d.name}
              </option>
            ))}
          </select>
          <button type="submit" className="w-full rounded-lg bg-navy-900 py-2 text-sm font-semibold text-white">
            Create User
          </button>
        </form>
      </Modal>
    </div>
  );
}
