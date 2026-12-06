import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useNotifications } from '../hooks/useNotifications';
import { ROLE_HOME_ROUTES, ROLE_LABELS, ROLES } from '../utils/constants';
import { NotificationBell } from '../components/NotificationBell';

const ROLE_NAV_LINKS = {
  [ROLES.CITIZEN]: [
    { to: '/dashboard/citizen', label: 'Citizen Overview', end: true },
    { to: '/issues/report', label: 'Report New Issue' },
    { to: '/issues/nearby', label: 'Nearby Issues' },
    { to: '/transparency', label: 'Public Portal' },
    { to: '/profile', label: 'My Profile' },
  ],
  [ROLES.DEPARTMENT_ADMIN]: [
    { to: '/dashboard/department', label: 'Department Console', end: true },
    { to: '/issues/nearby', label: 'Issue Map' },
    { to: '/transparency', label: 'Public Portal' },
    { to: '/profile', label: 'My Profile' },
  ],
  [ROLES.FIELD_WORKER]: [
    { to: '/dashboard/worker', label: 'Assigned Tasks', end: true },
    { to: '/issues/nearby', label: 'Area Map' },
    { to: '/profile', label: 'My Profile' },
  ],
  [ROLES.MUNICIPAL_ADMIN]: [
    { to: '/dashboard/municipal', label: 'Municipal Command', end: true },
    { to: '/issues/nearby', label: 'City Issue Map' },
    { to: '/transparency', label: 'Public Portal' },
    { to: '/profile', label: 'My Profile' },
  ],
  [ROLES.SUPER_ADMIN]: [
    { to: '/dashboard/super-admin', label: 'System Control', end: true },
    { to: '/dashboard/municipal', label: 'Municipal View' },
    { to: '/transparency', label: 'Public Portal' },
    { to: '/profile', label: 'My Profile' },
  ],
};

export function DashboardLayout() {
  const { user, logout } = useAuth();
  const { liveToast, dismissToast } = useNotifications();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = ROLE_NAV_LINKS[user?.role] || [];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-100 flex">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 w-64 bg-navy-900 text-slate-100 flex flex-col transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-5 border-b border-navy-800">
          <Link to={ROLE_HOME_ROUTES[user?.role] || '/'} className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-500 font-bold text-navy-950">
              FN
            </span>
            <div>
              <p className="text-base font-bold tracking-tight text-white">FixNear</p>
              <p className="text-[11px] text-teal-300 font-medium">
                {ROLE_LABELS[user?.role] || 'Workspace'}
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden text-slate-300 hover:text-white"
          >
            ✕
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                `block rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-navy-800 hover:text-white'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-navy-800 p-4">
          <div className="mb-3 rounded-lg bg-navy-800/70 p-3">
            <p className="text-xs font-semibold text-white truncate">{user?.name}</p>
            <p className="text-[11px] text-slate-400 truncate">{user?.email}</p>
            {user?.department?.name && (
              <p className="mt-1 text-[11px] text-teal-300 truncate">{user.department.name}</p>
            )}
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full rounded-lg border border-navy-700 bg-navy-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-rose-700 hover:border-rose-600 transition-colors"
          >
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg border border-slate-200 p-2 text-slate-600"
              aria-label="Open menu"
            >
              ☰
            </button>
            <h1 className="text-sm sm:text-base font-semibold text-navy-900">
              {ROLE_LABELS[user?.role]} Dashboard
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <NotificationBell />
            <Link
              to="/profile"
              className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <span className="h-2 w-2 rounded-full bg-teal-500" />
              {user?.name}
            </Link>
          </div>
        </header>

        {liveToast && (
          <div className="fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border border-teal-300 bg-navy-900 p-4 text-white shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-teal-300">{liveToast.title}</p>
                <p className="mt-1 text-xs text-slate-200">{liveToast.message}</p>
              </div>
              <button type="button" onClick={dismissToast} className="text-xs text-slate-400 hover:text-white">
                ✕
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
