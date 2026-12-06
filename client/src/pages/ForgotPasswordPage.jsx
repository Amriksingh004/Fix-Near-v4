import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/auth/forgot-password', { email });
      setResult(res.data?.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-120px)] items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-lg">
        <h1 className="text-xl font-bold text-navy-900">Forgot Password</h1>
        <p className="mt-1 text-sm text-slate-500">
          Enter your account email to generate a password reset token.
        </p>

        {error && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            {error}
          </div>
        )}

        {result ? (
          <div className="mt-5 space-y-3 rounded-xl border border-teal-200 bg-teal-50 p-4 text-xs text-teal-900">
            <p className="font-medium">{result.message}</p>
            {result.resetToken && (
              <div>
                <p className="font-semibold">Development Reset Token:</p>
                <code className="mt-1 block break-all rounded bg-white p-2 text-[11px] border border-teal-200">
                  {result.resetToken}
                </code>
              </div>
            )}
            <Link
              to={`/reset-password${result.resetToken ? `?token=${result.resetToken}` : ''}`}
              className="inline-block rounded-lg bg-teal-700 px-3 py-2 font-semibold text-white hover:bg-teal-800"
            >
              Proceed to Reset Password →
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-navy-900 py-2.5 text-sm font-semibold text-white hover:bg-navy-800"
            >
              {loading ? 'Submitting...' : 'Request Reset'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
