import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PriorityBadge, SlaBadge, StatusBadge } from '../components/Badge';
import { DataTable } from '../components/DataTable';
import { Modal } from '../components/Modal';
import { StatsCard } from '../components/StatsCard';
import { ErrorState, LoadingState } from '../components/States';
import api from '../services/api';
import { formatDate } from '../utils/formatters';

export function DepartmentAdminDashboard() {
  const [tab, setTab] = useState('issues');
  const [analytics, setAnalytics] = useState(null);
  const [issues, setIssues] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [assignModalIssue, setAssignModalIssue] = useState(null);
  const [assignForm, setAssignForm] = useState({ assignedTo: '', instructions: '' });

  const [workerModalOpen, setWorkerModalOpen] = useState(false);
  const [newWorker, setNewWorker] = useState({ name: '', email: '', password: '', phone: '' });

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [anaRes, issRes, usrRes, tskRes] = await Promise.all([
        api.get('/analytics/department'),
        api.get('/issues?scope=department&limit=40&sortBy=priority'),
        api.get('/users?limit=50'),
        api.get('/tasks?limit=40'),
      ]);
      setAnalytics(anaRes.data?.data);
      setIssues(issRes.data?.data?.issues || []);
      setWorkers(usrRes.data?.data?.users || []);
      setTasks(tskRes.data?.data?.tasks || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load department dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleVerify = async (issueId, approved) => {
    await api.post(`/issues/${issueId}/verify`, {
      approved,
      remarks: approved ? 'Verified by Department Admin' : 'Rejected by Department Admin',
    });
    await loadData();
  };

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    await api.post('/tasks', {
      issueId: assignModalIssue._id,
      assignedTo: assignForm.assignedTo,
      instructions: assignForm.instructions,
    });
    setAssignModalIssue(null);
    setAssignForm({ assignedTo: '', instructions: '' });
    await loadData();
  };

  const handleCreateWorker = async (e) => {
    e.preventDefault();
    await api.post('/users', { ...newWorker, role: 'FIELD_WORKER' });
    setWorkerModalOpen(false);
    setNewWorker({ name: '', email: '', password: '', phone: '' });
    await loadData();
  };

  const toggleWorkerActive = async (worker) => {
    await api.patch(`/users/${worker._id}/status`, { isActive: !worker.isActive });
    await loadData();
  };

  if (loading) return <LoadingState message="Loading department workspace..." />;
  if (error) return <ErrorState message={error} onRetry={loadData} />;

  const summary = analytics?.summary || {};

  const issueColumns = [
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
          <p className="text-xs text-slate-500">{r.category}</p>
        </div>
      ),
    },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'priority', label: 'Priority', render: (r) => <PriorityBadge priority={r.priority} score={r.priorityScore} /> },
    { key: 'sla', label: 'SLA', render: (r) => <SlaBadge slaStatus={r.slaStatus} /> },
    {
      key: 'worker',
      label: 'Worker',
      render: (r) => <span className="text-xs">{r.assignedWorker?.name || 'Unassigned'}</span>,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <div className="flex flex-wrap gap-1.5">
          {['SUBMITTED', 'UNDER_REVIEW', 'REOPENED'].includes(r.status) && (
            <>
              <button
                type="button"
                onClick={() => handleVerify(r._id, true)}
                className="rounded bg-indigo-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
              >
                Verify
              </button>
              <button
                type="button"
                onClick={() => handleVerify(r._id, false)}
                className="rounded bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
              >
                Reject
              </button>
            </>
          )}
          {['VERIFIED', 'UNDER_REVIEW', 'SUBMITTED', 'REOPENED'].includes(r.status) && (
            <button
              type="button"
              onClick={() => setAssignModalIssue(r)}
              className="rounded bg-teal-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-teal-700"
            >
              Assign Worker
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-navy-900">Department Administration</h2>
          <p className="text-sm text-slate-500">Verify department issues, assign field workers, and monitor SLAs.</p>
        </div>
        <button
          type="button"
          onClick={() => setWorkerModalOpen(true)}
          className="rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800"
        >
          + Add Field Worker
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard title="Department Issues" value={summary.total ?? 0} accent="navy" />
        <StatsCard title="Pending Action" value={summary.pending ?? 0} accent="amber" />
        <StatsCard title="Overdue (SLA)" value={summary.overdue ?? 0} accent="rose" />
        <StatsCard title="Active Field Workers" value={analytics?.workerCount ?? 0} accent="teal" />
      </div>

      <div className="flex gap-2 border-b border-slate-200">
        {[
          { key: 'issues', label: `Department Issues (${issues.length})` },
          { key: 'workers', label: `Field Workers (${workers.length})` },
          { key: 'tasks', label: `Tasks (${tasks.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
              tab === t.key
                ? 'border-teal-600 text-teal-700'
                : 'border-transparent text-slate-500 hover:text-navy-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'issues' && <DataTable columns={issueColumns} rows={issues} />}

      {tab === 'workers' && (
        <DataTable
          columns={[
            { key: 'name', label: 'Name', render: (w) => <span className="font-semibold">{w.name}</span> },
            { key: 'email', label: 'Email' },
            { key: 'phone', label: 'Phone', render: (w) => w.phone || '—' },
            {
              key: 'isActive',
              label: 'Status',
              render: (w) => (
                <span className={`text-xs font-semibold ${w.isActive ? 'text-emerald-700' : 'text-rose-600'}`}>
                  {w.isActive ? 'Active' : 'Inactive'}
                </span>
              ),
            },
            {
              key: 'toggle',
              label: 'Action',
              render: (w) => (
                <button
                  type="button"
                  onClick={() => toggleWorkerActive(w)}
                  className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                >
                  {w.isActive ? 'Deactivate' : 'Activate'}
                </button>
              ),
            },
          ]}
          rows={workers}
        />
      )}

      {tab === 'tasks' && (
        <DataTable
          columns={[
            { key: 'issue', label: 'Issue', render: (t) => t.issue?.issueCode || '—' },
            { key: 'assignedTo', label: 'Worker', render: (t) => t.assignedTo?.name || '—' },
            { key: 'status', label: 'Task Status', render: (t) => <StatusBadge status={t.status} /> },
            { key: 'deadline', label: 'Deadline', render: (t) => formatDate(t.deadline) },
          ]}
          rows={tasks}
        />
      )}

      <Modal
        isOpen={Boolean(assignModalIssue)}
        onClose={() => setAssignModalIssue(null)}
        title={`Assign Worker: ${assignModalIssue?.issueCode || ''}`}
      >
        <form onSubmit={handleAssignSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase">Field Worker</label>
            <select
              required
              value={assignForm.assignedTo}
              onChange={(e) => setAssignForm({ ...assignForm, assignedTo: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">Select active worker...</option>
              {workers
                .filter((w) => w.isActive)
                .map((w) => (
                  <option key={w._id} value={w._id}>
                    {w.name} ({w.email})
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase">Instructions</label>
            <textarea
              rows={3}
              value={assignForm.instructions}
              onChange={(e) => setAssignForm({ ...assignForm, instructions: e.target.value })}
              placeholder="Dispatch notes for field team..."
              className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
            />
          </div>
          <button type="submit" className="w-full rounded-lg bg-teal-600 py-2 text-sm font-semibold text-white">
            Assign Task
          </button>
        </form>
      </Modal>

      <Modal isOpen={workerModalOpen} onClose={() => setWorkerModalOpen(false)} title="Add Field Worker">
        <form onSubmit={handleCreateWorker} className="space-y-4">
          <input
            type="text"
            required
            placeholder="Full Name"
            value={newWorker.name}
            onChange={(e) => setNewWorker({ ...newWorker, name: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="email"
            required
            placeholder="Email"
            value={newWorker.email}
            onChange={(e) => setNewWorker({ ...newWorker, email: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            placeholder="Phone"
            value={newWorker.phone}
            onChange={(e) => setNewWorker({ ...newWorker, phone: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="Temporary Password (min 8 chars)"
            value={newWorker.password}
            onChange={(e) => setNewWorker({ ...newWorker, password: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button type="submit" className="w-full rounded-lg bg-navy-900 py-2 text-sm font-semibold text-white">
            Create Field Worker
          </button>
        </form>
      </Modal>
    </div>
  );
}
