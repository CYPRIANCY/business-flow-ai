import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './features/auth/AuthContext';
import { GuestRoute, HomeRedirect, ProtectedRoute } from './features/auth/components/RouteGuards';
import { ForgotPasswordPage } from './features/auth/pages/ForgotPasswordPage';
import { LoginPage } from './features/auth/pages/LoginPage';
import { RegisterPage } from './features/auth/pages/RegisterPage';
import { ResetPasswordPage } from './features/auth/pages/ResetPasswordPage';
import { VerifyEmailPage } from './features/auth/pages/VerifyEmailPage';
import { VerifyPendingPage } from './features/auth/pages/VerifyPendingPage';
import { ActivityHistoryPage } from './features/activity/pages/ActivityHistoryPage';
import { CustomerDetailPage } from './features/customers/pages/CustomerDetailPage';
import { CustomersListPage } from './features/customers/pages/CustomersListPage';
import { EnquiryDetailPage } from './features/enquiries/pages/EnquiryDetailPage';
import { EnquiriesListPage } from './features/enquiries/pages/EnquiriesListPage';
import { FollowUpDetailPage } from './features/follow-ups/pages/FollowUpDetailPage';
import { FollowUpsListPage } from './features/follow-ups/pages/FollowUpsListPage';
import { TaskDetailPage } from './features/tasks/pages/TaskDetailPage';
import { TasksListPage } from './features/tasks/pages/TasksListPage';
import { ThemeProvider } from './features/theme/ThemeContext';
import { WorkspaceOverviewPage } from './features/workspace/pages/WorkspaceOverviewPage';
import { WorkspaceShellPage } from './features/workspace/pages/WorkspaceShellPage';

export function createAppQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  });
}

const defaultQueryClient = createAppQueryClient();

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route
        path="/register"
        element={
          <GuestRoute>
            <RegisterPage />
          </GuestRoute>
        }
      />
      <Route
        path="/login"
        element={
          <GuestRoute>
            <LoginPage />
          </GuestRoute>
        }
      />
      <Route
        path="/forgot-password"
        element={
          <GuestRoute>
            <ForgotPasswordPage />
          </GuestRoute>
        }
      />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-pending" element={<VerifyPendingPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route
        path="/workspace"
        element={
          <ProtectedRoute>
            <WorkspaceShellPage />
          </ProtectedRoute>
        }
      >
        <Route index element={<WorkspaceOverviewPage />} />
        <Route path="customers" element={<CustomersListPage />} />
        <Route path="customers/:id" element={<CustomerDetailPage />} />
        <Route path="enquiries" element={<EnquiriesListPage />} />
        <Route path="enquiries/:id" element={<EnquiryDetailPage />} />
        <Route path="tasks" element={<TasksListPage />} />
        <Route path="tasks/:id" element={<TaskDetailPage />} />
        <Route path="follow-ups" element={<FollowUpsListPage />} />
        <Route path="follow-ups/:id" element={<FollowUpDetailPage />} />
        <Route path="activity" element={<ActivityHistoryPage />} />
        <Route path="*" element={<Navigate to="/workspace" replace />} />
      </Route>
      <Route path="*" element={<Navigate to="/register" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <QueryClientProvider client={defaultQueryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
