import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import { CitizenDashboard } from './dashboards/CitizenDashboard';
import { DepartmentAdminDashboard } from './dashboards/DepartmentAdminDashboard';
import { FieldWorkerDashboard } from './dashboards/FieldWorkerDashboard';
import { MunicipalAdminDashboard } from './dashboards/MunicipalAdminDashboard';
import { SuperAdminDashboard } from './dashboards/SuperAdminDashboard';
import { DashboardLayout } from './layouts/DashboardLayout';
import { PublicLayout } from './layouts/PublicLayout';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { IssueDetailPage } from './pages/IssueDetailPage';
import { LoginPage } from './pages/LoginPage';
import { NearbyIssuesPage } from './pages/NearbyIssuesPage';
import { ProfilePage } from './pages/ProfilePage';
import { PublicTransparencyPage } from './pages/PublicTransparencyPage';
import { RegisterPage } from './pages/RegisterPage';
import { ReportIssuePage } from './pages/ReportIssuePage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { ROLES } from './utils/constants';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <NotificationProvider>
          <Routes>
            {/* Public Routes */}
            <Route element={<PublicLayout />}>
              <Route path="/" element={<PublicTransparencyPage />} />
              <Route path="/transparency" element={<PublicTransparencyPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
            </Route>

            {/* Protected Authenticated Routes */}
            <Route element={<ProtectedRoute />}>
              <Route element={<DashboardLayout />}>
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/issues/nearby" element={<NearbyIssuesPage />} />
                <Route path="/issues/report" element={<ReportIssuePage />} />
                <Route path="/issues/:id" element={<IssueDetailPage />} />

                <Route element={<ProtectedRoute allowedRoles={[ROLES.CITIZEN]} />}>
                  <Route path="/dashboard/citizen" element={<CitizenDashboard />} />
                </Route>

                <Route element={<ProtectedRoute allowedRoles={[ROLES.DEPARTMENT_ADMIN]} />}>
                  <Route path="/dashboard/department" element={<DepartmentAdminDashboard />} />
                </Route>

                <Route element={<ProtectedRoute allowedRoles={[ROLES.FIELD_WORKER]} />}>
                  <Route path="/dashboard/worker" element={<FieldWorkerDashboard />} />
                </Route>

                <Route
                  element={<ProtectedRoute allowedRoles={[ROLES.MUNICIPAL_ADMIN, ROLES.SUPER_ADMIN]} />}
                >
                  <Route path="/dashboard/municipal" element={<MunicipalAdminDashboard />} />
                </Route>

                <Route element={<ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]} />}>
                  <Route path="/dashboard/super-admin" element={<SuperAdminDashboard />} />
                </Route>
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/transparency" replace />} />
          </Routes>
        </NotificationProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
