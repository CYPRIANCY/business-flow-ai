import { useQuery } from '@tanstack/react-query';
import { listActivity } from '../../api/activity.api';
import { ApiClientError } from '../../api/client';
import { listCustomers } from '../../api/customers.api';
import { listEnquiries } from '../../api/enquiries.api';
import { listFollowUps } from '../../api/followUps.api';
import { crmKeys } from '../../api/queryKeys';
import { listTasks } from '../../api/tasks.api';
import { useAuth } from '../auth/AuthContext';

function shouldRetryDashboardQuery(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiClientError && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < 1;
}

export function useDashboardCustomersCount() {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: [...crmKeys.dashboard, 'customers-count'] as const,
    queryFn: () => listCustomers({ page: 1, pageSize: 1 }),
    enabled: isAuthenticated,
    retry: shouldRetryDashboardQuery,
  });
}

export function useDashboardEnquiriesSummary() {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: [...crmKeys.dashboard, 'enquiries-summary'] as const,
    queryFn: () => listEnquiries({ page: 1, pageSize: 1 }),
    enabled: isAuthenticated,
    retry: shouldRetryDashboardQuery,
  });
}

export function useDashboardOpenTasksCount() {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: [...crmKeys.dashboard, 'open-tasks-count'] as const,
    queryFn: () => listTasks({ page: 1, pageSize: 1, status: 'OPEN' }),
    enabled: isAuthenticated,
    retry: shouldRetryDashboardQuery,
  });
}

export function useDashboardInProgressTasksCount() {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: [...crmKeys.dashboard, 'in-progress-tasks-count'] as const,
    queryFn: () => listTasks({ page: 1, pageSize: 1, status: 'IN_PROGRESS' }),
    enabled: isAuthenticated,
    retry: shouldRetryDashboardQuery,
  });
}

export function useDashboardCompletedTasksCount() {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: [...crmKeys.dashboard, 'completed-tasks-count'] as const,
    queryFn: () => listTasks({ page: 1, pageSize: 1, status: 'COMPLETED' }),
    enabled: isAuthenticated,
    retry: shouldRetryDashboardQuery,
  });
}

export function useDashboardOverdueTasksCount() {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: [...crmKeys.dashboard, 'overdue-tasks-count'] as const,
    queryFn: () => listTasks({ page: 1, pageSize: 1, overdue: true }),
    enabled: isAuthenticated,
    retry: shouldRetryDashboardQuery,
  });
}

export function useDashboardPendingFollowUpsCount() {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: [...crmKeys.dashboard, 'pending-follow-ups-count'] as const,
    queryFn: () => listFollowUps({ page: 1, pageSize: 1, status: 'PENDING' }),
    enabled: isAuthenticated,
    retry: shouldRetryDashboardQuery,
  });
}

export function useDashboardOverdueFollowUpsCount() {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: [...crmKeys.dashboard, 'overdue-follow-ups-count'] as const,
    queryFn: () => listFollowUps({ page: 1, pageSize: 1, overdue: true }),
    enabled: isAuthenticated,
    retry: shouldRetryDashboardQuery,
  });
}

export function useDashboardRecentActivity() {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: [...crmKeys.dashboard, 'recent-activity'] as const,
    queryFn: () => listActivity({ page: 1, pageSize: 8, sortOrder: 'desc' }),
    enabled: isAuthenticated,
    retry: shouldRetryDashboardQuery,
  });
}

export function useWorkspaceDashboard() {
  const customers = useDashboardCustomersCount();
  const enquiries = useDashboardEnquiriesSummary();
  const openTasks = useDashboardOpenTasksCount();
  const inProgressTasks = useDashboardInProgressTasksCount();
  const completedTasks = useDashboardCompletedTasksCount();
  const overdueTasks = useDashboardOverdueTasksCount();
  const pendingFollowUps = useDashboardPendingFollowUpsCount();
  const overdueFollowUps = useDashboardOverdueFollowUpsCount();
  const recentActivity = useDashboardRecentActivity();

  const isAnyFetching =
    customers.isFetching ||
    enquiries.isFetching ||
    openTasks.isFetching ||
    inProgressTasks.isFetching ||
    completedTasks.isFetching ||
    overdueTasks.isFetching ||
    pendingFollowUps.isFetching ||
    overdueFollowUps.isFetching ||
    recentActivity.isFetching;

  return {
    customers,
    enquiries,
    openTasks,
    inProgressTasks,
    completedTasks,
    overdueTasks,
    pendingFollowUps,
    overdueFollowUps,
    recentActivity,
    isAnyFetching,
  };
}
