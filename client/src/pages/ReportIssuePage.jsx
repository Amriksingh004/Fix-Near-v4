import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { IssueMap } from '../components/IssueMap';
import api from '../services/api';
import { ISSUE_CATEGORIES, PRIORITY_LEVELS } from '../utils/constants';

export function ReportIssuePage() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState(ISSUE_CATEGORIES);
  const [wards, setWards] = useState([]);
  const [form, setForm] = useState({
    title: '',
    category: ISSUE_CATEGORIES[0],
    severity: 'MEDIUM',
    description: '',
    address: '',
    ward: '',
    latitude: 12.9716,
    longitude: 77.5946,
  });
  const [files, setFiles] = useState([]);
  const [gpsStatus, setGpsStatus] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api
      .get('/categories')
      .then((res) => {
        const list = res.data?.data?.categories?.filter((c) => c.isActive).map((c) => c.name);
        if (list && list.length > 0) setCategories(list);
      })
      .catch(() => {});
    api.get('/wards').then((res) => setWards(res.data?.data?.wards || [])).catch(() => {});
  }, []);

  const captureGPS = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is not supported by your browser.');
      return;
    }
    setGpsStatus('Capturing GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
        }));
        setGpsStatus('GPS coordinates captured.');
      },
      () => {
        setGpsStatus('Unable to read GPS. Click on the map to select location.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('title', form.title);
      fd.append('category', form.category);
      fd.append('severity', form.severity);
      fd.append('description', form.description);
      fd.append('address', form.address);
      if (form.ward) fd.append('ward', form.ward);
      fd.append('latitude', String(form.latitude));
      fd.append('longitude', String(form.longitude));
      for (const file of files) {
        fd.append('photos', file);
      }

      const res = await api.post('/issues', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const created = res.data?.data?.issue;
      navigate(`/issues/${created._id}`);
    } catch (err) {
      setError(
        err.response?.data?.details?.[0]?.message ||
          err.response?.data?.message ||
          'Failed to submit issue'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h2 className="text-xl font-bold text-navy-900">Report a Civic Issue</h2>
        <p className="text-sm text-slate-500">
          Provide accurate details and pin the exact location using GPS or the interactive map.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 uppercase">Issue Title</label>
            <input
              type="text"
              required
              minLength={4}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Broken water main flooding 3rd Street"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase">Category</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase">
              Estimated Severity
            </label>
            <select
              value={form.severity}
              onChange={(e) => setForm({ ...form, severity: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {PRIORITY_LEVELS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 uppercase">Description</label>
            <textarea
              required
              minLength={10}
              rows={4}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Describe the exact problem, safety hazard, landmarks, and duration..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase">
              Street Address / Landmark
            </label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Near Central Park Gate 2"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase">Ward (Optional)</label>
            <select
              value={form.ward}
              onChange={(e) => setForm({ ...form, ward: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">Auto-detect nearest ward</option>
              {wards.map((w) => (
                <option key={w._id} value={w._id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Location Picker */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase">
                Location (Click map or capture GPS)
              </label>
              <p className="text-xs text-slate-500">
                Lat: {form.latitude}, Lng: {form.longitude}{' '}
                {gpsStatus && <span className="ml-2 text-teal-700 font-medium">{gpsStatus}</span>}
              </p>
            </div>
            <button
              type="button"
              onClick={captureGPS}
              className="rounded-lg border border-teal-600 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
            >
              Use My GPS Location
            </button>
          </div>
          <IssueMap
            selectable
            selectedPosition={{ latitude: form.latitude, longitude: form.longitude }}
            onSelectLocation={({ latitude, longitude }) =>
              setForm((prev) => ({ ...prev, latitude, longitude }))
            }
            height="300px"
          />
        </div>

        {/* Photos */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 uppercase">
            Upload Photographs (Max 5, JPEG/PNG/WebP)
          </label>
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 5))}
            className="mt-1.5 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-navy-900 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-navy-800"
          />
          {files.length > 0 && (
            <p className="mt-1 text-xs text-teal-700">{files.length} file(s) selected</p>
          )}
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-teal-600 px-6 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
          >
            {submitting ? 'Submitting Issue...' : 'Submit Issue Report'}
          </button>
        </div>
      </form>
    </div>
  );
}
