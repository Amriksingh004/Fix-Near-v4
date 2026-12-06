import { Link, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { ROLE_HOME_ROUTES } from '../utils/constants';

export function PublicLayout() {
  const { isAuthenticated, user } = useAuth();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-900 font-bold text-teal-400">
              FN
            </span>
            <div>
              <span className="text-lg font-bold text-navy-900">FixNear</span>
              <span className="hidden sm:inline-block ml-2 rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700 border border-teal-200">
                Civic Transparency
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-3">
            <Link
              to="/transparency"
              className="text-sm font-medium text-slate-600 hover:text-navy-900"
            >
              Public Dashboard
            </Link>
            {isAuthenticated ? (
              <Link
                to={ROLE_HOME_ROUTES[user?.role] || '/dashboard/citizen'}
                className="rounded-lg bg-teal-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-teal-700"
              >
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="rounded-lg bg-navy-900 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-navy-800"
                >
                  Report an Issue
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
        FixNear Civic Issue Reporting & Municipal Resolution Platform
      </footer>
    </div>
  );
}
