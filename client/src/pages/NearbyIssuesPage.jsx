import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PriorityBadge, StatusBadge } from '../components/Badge';
import { IssueMap } from '../components/IssueMap';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import api from '../services/api';
import { formatDate } from '../utils/formatters';

export function NearbyIssuesPage() {
  const [coords, setCoords] = useState({ latitude: 12.9716, longitude: 77.5946 });
  const [radius, setRadius] = useState(5000);
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchNearby = async (lat = coords.latitude, lng = coords.longitude, rad = radius) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/issues/nearby?lat=${lat}&lng=${lng}&radius=${rad}`);
      setIssues(res.data?.data?.issues || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load nearby issues');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNearby();
  }, [radius]);

  const useMyLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      const next = {
        latitude: Number(pos.coords.latitude.toFixed(6)),
        longitude: Number(pos.coords.longitude.toFixed(6)),
      };
      setCoords(next);
      fetchNearby(next.latitude, next.longitude, radius);
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-navy-900">Nearby Civic Issues</h2>
          <p className="text-sm text-slate-500">
            Explore active issues near your location and upvote reports to raise community priority.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={radius}
            onChange={(e) => setRadius(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
          >
            <option value={1000}>Within 1 km</option>
            <option value={3000}>Within 3 km</option>
            <option value={5000}>Within 5 km</option>
            <option value={15000}>Within 15 km</option>
          </select>
          <button
            type="button"
            onClick={useMyLocation}
            className="rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            Center on My GPS
          </button>
        </div>
      </div>

      <IssueMap
        issues={issues}
        center={[coords.latitude, coords.longitude]}
        selectable
        selectedPosition={coords}
        onSelectLocation={(pos) => {
          setCoords(pos);
          fetchNearby(pos.latitude, pos.longitude, radius);
        }}
        height="360px"
      />

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={() => fetchNearby()} />
      ) : issues.length === 0 ? (
        <EmptyState title="No issues found within selected radius" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {issues.map((issue) => (
            <Link
              key={issue._id}
              to={`/issues/${issue._id}`}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-teal-500 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-navy-800">{issue.issueCode}</span>
                <div className="flex items-center gap-2">
                  <PriorityBadge priority={issue.priority} score={issue.priorityScore} />
                  <StatusBadge status={issue.status} />
                </div>
              </div>
              <h3 className="mt-2 font-semibold text-slate-900">{issue.title}</h3>
              <p className="mt-1 text-xs text-slate-500 line-clamp-2">{issue.description}</p>
              <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                <span>{issue.category}</span>
                <span>
                  {issue.voteCount} upvotes &bull; {formatDate(issue.createdAt)}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
