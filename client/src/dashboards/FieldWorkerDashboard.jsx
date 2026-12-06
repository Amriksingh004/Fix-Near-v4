import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PriorityBadge, StatusBadge } from '../components/Badge';
import { IssueMap } from '../components/IssueMap';
import { Modal } from '../components/Modal';
import { StatsCard } from '../components/StatsCard';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import api from '../services/api';
import { formatDateTime } from '../utils/formatters';

export function FieldWorkerDashboard() {
  const [tasks, setTasks] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [rejectModalTask, setRejectModalTask] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const [progressModalTask, setProgressModalTask] = useState(null);
  const [progressMsg, setProgressMsg] = useState('');
  const [progressPercent, setProgressPercent] = useState(50);
  const [beforeFiles, setBeforeFiles] = useState([]);

  const [completeModalTask, setCompleteModalTask] = useState(null);
  const [repairRemarks, setRepairRemarks] = useState('');
  const [afterFiles, setAfterFiles] = useState([]);

  const [mapTask, setMapTask] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadTasks = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = statusFilter ? `?status=${statusFilter}&limit=50` : '?limit=50';
      const res = await api.get(`/tasks${qs}`);
      setTasks(res.data?.data?.tasks || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load assigned tasks');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, [statusFilter]);

  const handleAccept = async (taskId) => {
    setBusy(true);
    try {
      await api.post(`/tasks/${taskId}/accept`);
      await loadTasks();
    } finally {
      setBusy(false);
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post(`/tasks/${rejectModalTask._id}/reject`, { reason: rejectReason });
      setRejectModalTask(null);
      setRejectReason('');
      await loadTasks();
    } finally {
      setBusy(false);
    }
  };

  const handleProgressSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('message', progressMsg);
      fd.append('progressPercent', String(progressPercent));
      for (const f of beforeFiles) fd.append('beforePhotos', f);
      await api.patch(`/tasks/${progressModalTask._id}/progress`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setProgressModalTask(null);
      setProgressMsg('');
      setBeforeFiles([]);
      await loadTasks();
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('repairRemarks', repairRemarks);
      for (const f of afterFiles) fd.append('afterPhotos', f);
      await api.post(`/tasks/${completeModalTask._id}/complete`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setCompleteModalTask(null);
      setRepairRemarks('');
      setAfterFiles([]);
      await loadTasks();
    } finally {
      setBusy(false);
    }
  };

  const counts = {
    assigned: tasks.filter((t) => t.status === 'ASSIGNED').length,
    active: tasks.filter((t) => ['ACCEPTED', 'IN_PROGRESS'].includes(t.status)).length,
    completed: tasks.filter((t) => t.status === 'COMPLETED').length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-navy-900">Field Worker Dispatch</h2>
          <p className="text-sm text-slate-500">Accept assignments, upload before/after photos, and submit repair completions.</p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
        >
          <option value="">All Tasks</option>
          <option value="ASSIGNED">Assigned</option>
          <option value="ACCEPTED">Accepted</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="COMPLETED">Completed</option>
        </select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatsCard title="Pending Acceptance" value={counts.assigned} accent="amber" />
        <StatsCard title="Active Repairs" value={counts.active} accent="indigo" />
        <StatsCard title="Completed Tasks" value={counts.completed} accent="emerald" />
      </div>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={loadTasks} />
      ) : tasks.length === 0 ? (
        <EmptyState title="No tasks assigned" description="New field repair tasks will appear here." />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {tasks.map((task) => (
            <div key={task._id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-navy-900">{task.issue?.issueCode}</span>
                    <StatusBadge status={task.status} />
                    {task.issue?.priority && <PriorityBadge priority={task.issue.priority} />}
                  </div>
                  <Link
                    to={`/issues/${task.issue?._id}`}
                    className="mt-1.5 block text-base font-bold text-navy-900 hover:text-teal-700"
                  >
                    {task.issue?.title}
                  </Link>
                  <p className="mt-1 text-xs text-slate-600">{task.issue?.description}</p>
                  {task.instructions && (
                    <p className="mt-2 rounded bg-slate-50 px-3 py-1.5 text-xs text-slate-700">
                      <strong>Instructions:</strong> {task.instructions}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-slate-500">
                    Address: {task.issue?.address || 'See map'} &bull; Deadline:{' '}
                    {formatDateTime(task.deadline)}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setMapTask(task)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    View Map
                  </button>

                  {task.status === 'ASSIGNED' && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAccept(task._id)}
                        className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                      >
                        Accept Task
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setRejectModalTask(task)}
                        className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                      >
                        Reject
                      </button>
                    </>
                  )}

                  {['ACCEPTED', 'IN_PROGRESS'].includes(task.status) && (
                    <>
                      <button
                        type="button"
                        onClick={() => setProgressModalTask(task)}
                        className="rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
                      >
                        Update Progress / Before Photos
                      </button>
                      <button
                        type="button"
                        onClick={() => setCompleteModalTask(task)}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Complete Task
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Reject Modal */}
      <Modal
        isOpen={Boolean(rejectModalTask)}
        onClose={() => setRejectModalTask(null)}
        title="Reject Task Assignment"
      >
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          <textarea
            required
            minLength={5}
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Reason for rejecting this assignment..."
            className="w-full rounded-lg border border-slate-300 p-3 text-sm"
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-rose-600 py-2 text-sm font-semibold text-white"
          >
            Submit Rejection
          </button>
        </form>
      </Modal>

      {/* Progress + Before Photos Modal */}
      <Modal
        isOpen={Boolean(progressModalTask)}
        onClose={() => setProgressModalTask(null)}
        title="Post Progress & Before Photos"
      >
        <form onSubmit={handleProgressSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase">Progress Update</label>
            <textarea
              required
              minLength={2}
              rows={3}
              value={progressMsg}
              onChange={(e) => setProgressMsg(e.target.value)}
              placeholder="Arrived on site, barricaded hazard area..."
              className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase">
              Completion % ({progressPercent}%)
            </label>
            <input
              type="range"
              min={10}
              max={95}
              value={progressPercent}
              onChange={(e) => setProgressPercent(Number(e.target.value))}
              className="mt-1 w-full"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase">Before Photos</label>
            <input
              type="file"
              multiple
              accept="image/*"
              onChange={(e) => setBeforeFiles(Array.from(e.target.files || []))}
              className="mt-1 block w-full text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-navy-900 py-2 text-sm font-semibold text-white"
          >
            Save Progress Update
          </button>
        </form>
      </Modal>

      {/* Complete + After Photos Modal */}
      <Modal
        isOpen={Boolean(completeModalTask)}
        onClose={() => setCompleteModalTask(null)}
        title="Complete Repair Task"
      >
        <form onSubmit={handleCompleteSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase">Repair Remarks</label>
            <textarea
              required
              minLength={5}
              rows={3}
              value={repairRemarks}
              onChange={(e) => setRepairRemarks(e.target.value)}
              placeholder="Describe the completed repair work..."
              className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase">After Photos</label>
            <input
              type="file"
              multiple
              accept="image/*"
              onChange={(e) => setAfterFiles(Array.from(e.target.files || []))}
              className="mt-1 block w-full text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-emerald-600 py-2 text-sm font-semibold text-white"
          >
            Submit Completion (Send to Citizen Verification)
          </button>
        </form>
      </Modal>

      {/* Location Map Modal */}
      <Modal
        isOpen={Boolean(mapTask)}
        onClose={() => setMapTask(null)}
        title={`Location: ${mapTask?.issue?.issueCode || ''}`}
        maxWidth="max-w-2xl"
      >
        {mapTask?.issue?.location?.coordinates && (
          <IssueMap
            issues={[mapTask.issue]}
            center={[mapTask.issue.location.coordinates[1], mapTask.issue.location.coordinates[0]]}
            zoom={15}
            height="320px"
          />
        )}
      </Modal>
    </div>
  );
}
