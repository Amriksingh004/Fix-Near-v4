import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { PriorityBadge, SlaBadge, StatusBadge } from '../components/Badge';
import { IssueMap } from '../components/IssueMap';
import { ErrorState, LoadingState } from '../components/States';
import { useAuth } from '../hooks/useAuth';
import { useNotifications } from '../hooks/useNotifications';
import api from '../services/api';
import { ROLES } from '../utils/constants';
import { formatDateTime, resolveAssetUrl } from '../utils/formatters';

export function IssueDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { socket } = useNotifications();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [commentText, setCommentText] = useState('');
  const [verifyRemarks, setVerifyRemarks] = useState('');
  const [reopenReason, setReopenReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const loadIssue = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/issues/${id}`);
      setData(res.data?.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load issue details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIssue();
  }, [id]);

  useEffect(() => {
    if (!socket || !id) return;
    socket.emit('issue:join', id);
    const onUpdate = (payload) => {
      if (String(payload?.issueId) === String(id)) {
        loadIssue();
      }
    };
    socket.on('issue:updated', onUpdate);
    return () => {
      socket.emit('issue:leave', id);
      socket.off('issue:updated', onUpdate);
    };
  }, [socket, id]);

  const handleVote = async () => {
    setActionBusy(true);
    try {
      await api.post(`/issues/${id}/vote`);
      await loadIssue();
    } finally {
      setActionBusy(false);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setActionBusy(true);
    try {
      await api.post(`/issues/${id}/comments`, { content: commentText });
      setCommentText('');
      await loadIssue();
    } finally {
      setActionBusy(false);
    }
  };

  const handleCitizenVerify = async (satisfied) => {
    setActionBusy(true);
    try {
      await api.post(`/issues/${id}/citizen-verify`, { satisfied, remarks: verifyRemarks });
      setVerifyRemarks('');
      await loadIssue();
    } finally {
      setActionBusy(false);
    }
  };

  const handleReopen = async (e) => {
    e.preventDefault();
    if (!reopenReason.trim()) return;
    setActionBusy(true);
    try {
      await api.post(`/issues/${id}/reopen`, { reason: reopenReason });
      setReopenReason('');
      await loadIssue();
    } finally {
      setActionBusy(false);
    }
  };

  const handleDuplicateAction = async (action, targetId) => {
    setActionBusy(true);
    try {
      if (action === 'link') {
        await api.post(`/issues/${id}/duplicates/link`, { parentIssueId: targetId });
      } else {
        await api.post(`/issues/${id}/duplicates/separate`, { candidateIssueId: targetId });
      }
      await loadIssue();
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) return <LoadingState message="Loading issue dossier..." />;
  if (error) return <ErrorState message={error} onRetry={loadIssue} />;

  const { issue, history = [], comments = [], hasVoted } = data || {};
  const isReporter = String(issue.reportedBy?._id || issue.reportedBy) === String(user?._id);
  const isAdmin = [ROLES.DEPARTMENT_ADMIN, ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN].includes(user?.role);

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-navy-900 px-2.5 py-0.5 text-xs font-bold text-white">
                {issue.issueCode}
              </span>
              <StatusBadge status={issue.status} />
              <PriorityBadge priority={issue.priority} score={issue.priorityScore} />
              <SlaBadge slaStatus={issue.slaStatus} />
            </div>
            <h1 className="mt-3 text-2xl font-bold text-navy-900">{issue.title}</h1>
            <p className="mt-1 text-xs text-slate-500">
              {issue.category} &bull; Ward: {issue.ward?.name || 'Unassigned'} &bull; Department:{' '}
              {issue.assignedDepartment?.name || 'Pending Assignment'} &bull; Reported{' '}
              {formatDateTime(issue.createdAt)}
            </p>
          </div>

          <button
            type="button"
            disabled={actionBusy}
            onClick={handleVote}
            className={`rounded-xl border px-4 py-2 text-sm font-semibold transition-colors ${
              hasVoted
                ? 'border-teal-600 bg-teal-600 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            ▲ Upvote ({issue.voteCount})
          </button>
        </div>

        <p className="mt-4 text-sm text-slate-700 leading-relaxed">{issue.description}</p>

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-slate-50 p-4 text-xs">
          <div>
            <p className="text-slate-500">Supporting Reports</p>
            <p className="font-bold text-navy-900">{issue.reportCount}</p>
          </div>
          <div>
            <p className="text-slate-500">SLA Deadline</p>
            <p className="font-bold text-navy-900">{formatDateTime(issue.slaDeadline)}</p>
          </div>
          <div>
            <p className="text-slate-500">Assigned Worker</p>
            <p className="font-bold text-navy-900">{issue.assignedWorker?.name || 'Unassigned'}</p>
          </div>
          <div>
            <p className="text-slate-500">Duplicate Status</p>
            <p className="font-bold text-navy-900">{issue.duplicateClassification}</p>
          </div>
        </div>
      </div>

      {/* Citizen Verification Banner */}
      {isReporter && ['RESOLVED', 'CITIZEN_VERIFICATION'].includes(issue.status) && (
        <div className="rounded-2xl border border-purple-300 bg-purple-50 p-6 space-y-3">
          <h2 className="text-base font-bold text-purple-950">Verify Resolution</h2>
          <p className="text-xs text-purple-800">
            The repair team marked this issue as resolved ({issue.resolutionRemarks || 'No remarks'}). Please confirm if the issue is fixed.
          </p>
          <input
            type="text"
            value={verifyRemarks}
            onChange={(e) => setVerifyRemarks(e.target.value)}
            placeholder="Optional verification feedback..."
            className="w-full rounded-lg border border-purple-200 bg-white px-3 py-2 text-sm"
          />
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => handleCitizenVerify(true)}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Confirm Resolved & Close
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => handleCitizenVerify(false)}
              className="rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
            >
              Not Fixed — Reopen Issue
            </button>
          </div>
        </div>
      )}

      {/* Reopen Closed Issue */}
      {(isReporter || isAdmin) && issue.status === 'CLOSED' && !issue.linkedParentIssue && (
        <form onSubmit={handleReopen} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h3 className="text-sm font-semibold text-navy-900">Issue Still Unresolved? Reopen</h3>
          <div className="flex gap-3">
            <input
              type="text"
              required
              minLength={5}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="Explain why the issue needs to be reopened..."
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={actionBusy}
              className="rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
            >
              Reopen Issue
            </button>
          </div>
        </form>
      )}

      {/* Admin Duplicate Review */}
      {isAdmin && issue.duplicateCandidates?.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 space-y-3">
          <h2 className="text-base font-bold text-amber-950">Duplicate Detection Candidates</h2>
          {issue.duplicateCandidates.map((cand, idx) => (
            <div
              key={idx}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white p-4"
            >
              <div>
                <p className="text-sm font-semibold text-navy-900">
                  {cand.candidateIssue?.issueCode} — {cand.candidateIssue?.title}
                </p>
                <p className="text-xs text-slate-500">
                  Score: <strong>{cand.score}%</strong> ({cand.classification}) &bull; Location:{' '}
                  {cand.locationScore}% &bull; Category: {cand.categoryScore}% &bull; Text:{' '}
                  {cand.descriptionScore}% &bull; Status: {cand.reviewStatus}
                </p>
              </div>
              {cand.reviewStatus === 'PENDING' && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleDuplicateAction('link', cand.candidateIssue._id)}
                    className="rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
                  >
                    Link as Duplicate
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleDuplicateAction('separate', cand.candidateIssue._id)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Mark Separate
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Map + Photos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-navy-900 mb-3">Location</h2>
          <IssueMap
            issues={[issue]}
            center={[issue.location.coordinates[1], issue.location.coordinates[0]]}
            zoom={15}
            height="280px"
          />
          {issue.address && <p className="mt-2 text-xs text-slate-600">{issue.address}</p>}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <h2 className="text-base font-semibold text-navy-900">Evidence & Repair Photos</h2>
          {[
            { label: 'Citizen Reported Photos', items: issue.photos },
            { label: 'Before Repair Photos', items: issue.beforePhotos },
            { label: 'After Repair Photos', items: issue.afterPhotos },
          ].map((group) => (
            <div key={group.label}>
              <p className="text-xs font-semibold text-slate-600 uppercase">{group.label}</p>
              {!group.items || group.items.length === 0 ? (
                <p className="text-xs text-slate-400 mt-1">None uploaded</p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  {group.items.map((photo, idx) => (
                    <a
                      key={idx}
                      href={resolveAssetUrl(photo.url)}
                      target="_blank"
                      rel="noreferrer"
                      className="block h-20 w-24 overflow-hidden rounded-lg border border-slate-200"
                    >
                      <img
                        src={resolveAssetUrl(photo.url)}
                        alt={group.label}
                        className="h-full w-full object-cover"
                      />
                    </a>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* History + Comments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-navy-900 mb-4">Status History</h2>
          <div className="space-y-3">
            {history.map((h) => (
              <div key={h._id} className="border-l-2 border-teal-500 pl-3 py-1">
                <p className="text-xs font-semibold text-navy-900">
                  {h.action.replace(/_/g, ' ')}{' '}
                  {h.toStatus && <span className="text-teal-700">→ {h.toStatus}</span>}
                </p>
                {h.remarks && <p className="text-xs text-slate-600">{h.remarks}</p>}
                <p className="text-[11px] text-slate-400">
                  {h.actor?.name || 'System'} ({h.actorRole}) &bull; {formatDateTime(h.createdAt)}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <h2 className="text-base font-semibold text-navy-900">Comments ({comments.length})</h2>
          <form onSubmit={handleAddComment} className="flex gap-2">
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Write a comment or update..."
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={actionBusy}
              className="rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800"
            >
              Post
            </button>
          </form>
          <div className="space-y-3 max-h-72 overflow-y-auto">
            {comments.map((c) => (
              <div key={c._id} className="rounded-lg bg-slate-50 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-navy-900">
                    {c.author?.name}{' '}
                    <span className="text-[10px] font-normal text-slate-500">({c.author?.role})</span>
                  </span>
                  <span className="text-[11px] text-slate-400">{formatDateTime(c.createdAt)}</span>
                </div>
                <p className="mt-1 text-xs text-slate-700">{c.content}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
