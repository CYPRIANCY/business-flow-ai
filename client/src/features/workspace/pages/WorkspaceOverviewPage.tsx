import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  ListTodo,
  MessageSquareMore,
  RefreshCw,
  Timer,
  Users,
} from 'lucide-react';
import { crmKeys } from '../../../api/queryKeys';
import { useAuth } from '../../auth/AuthContext';
import { CurrencyTotalsCard } from '../components/CurrencyTotalsCard';
import { DashboardMetricCard } from '../components/DashboardMetricCard';
import { RecentActivityCard } from '../components/RecentActivityCard';
import { useWorkspaceDashboard } from '../dashboard.hooks';

export function WorkspaceOverviewPage() {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const dashboard = useWorkspaceDashboard();

  if (!session) {
    return null;
  }

  const { user, workspace } = session;
  const workspaceTimezone = workspace.timezone || 'Africa/Lagos';

  const handleRefreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: crmKeys.dashboard });
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-[#FFFFFF] p-5 dark:border-slate-700/80 dark:bg-[#172337] sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight text-[#102A43] dark:text-[#F8FAFC] sm:text-2xl">
              Welcome, {user.name}
            </h1>
            <p className="mt-1 text-sm text-[#64748B] dark:text-[#CBD5E1]">
              Live CRM summary for{' '}
              <span className="font-medium text-[#102A43] dark:text-[#F8FAFC]">
                {workspace.name}
              </span>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0D9488] dark:text-[#2DD4BF] sm:text-sm">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Verified account</span>
            </span>

            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={dashboard.isAnyFetching}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] disabled:opacity-60 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 shrink-0 ${dashboard.isAnyFetching ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 text-xs dark:border-slate-700/80 sm:grid-cols-3">
          <div className="min-w-0">
            <dt className="font-medium text-[#64748B] dark:text-[#CBD5E1]">Workspace</dt>
            <dd className="mt-0.5 truncate font-semibold text-[#102A43] dark:text-[#F8FAFC]">
              {workspace.name}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="font-medium text-[#64748B] dark:text-[#CBD5E1]">
              Role &amp; Default Currency
            </dt>
            <dd className="mt-0.5 font-semibold text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
              {workspace.role} · {workspace.defaultCurrency}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="font-medium text-[#64748B] dark:text-[#CBD5E1]">Timezone</dt>
            <dd className="mt-0.5 font-semibold text-[#102A43] dark:text-[#F8FAFC]">
              {workspaceTimezone}
            </dd>
          </div>
        </dl>
      </section>

      <section aria-label="Workspace key metrics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <DashboardMetricCard
            title="Active Customers"
            value={dashboard.customers.data?.meta.total}
            subtitle="Active client profiles"
            to="/workspace/customers"
            linkLabel="View customers"
            icon={Users}
            isLoading={dashboard.customers.isLoading}
            isError={dashboard.customers.isError}
            error={dashboard.customers.error}
            onRetry={() => {
              void dashboard.customers.refetch();
            }}
          />

          <DashboardMetricCard
            title="Active Enquiries"
            value={dashboard.enquiries.data?.meta.total}
            subtitle="Non-archived enquiries"
            to="/workspace/enquiries"
            linkLabel="View enquiries"
            icon={MessageSquareMore}
            isLoading={dashboard.enquiries.isLoading}
            isError={dashboard.enquiries.isError}
            error={dashboard.enquiries.error}
            onRetry={() => {
              void dashboard.enquiries.refetch();
            }}
          />

          <DashboardMetricCard
            title="Pending Follow-ups"
            value={dashboard.pendingFollowUps.data?.meta.total}
            subtitle="Scheduled next actions"
            to="/workspace/follow-ups?status=PENDING"
            linkLabel="View pending"
            icon={CalendarClock}
            isLoading={dashboard.pendingFollowUps.isLoading}
            isError={dashboard.pendingFollowUps.isError}
            error={dashboard.pendingFollowUps.error}
            onRetry={() => {
              void dashboard.pendingFollowUps.refetch();
            }}
          />

          <DashboardMetricCard
            title="Overdue Follow-ups"
            value={dashboard.overdueFollowUps.data?.meta.total}
            subtitle="Pending past scheduled time"
            to="/workspace/follow-ups?overdue=overdue"
            linkLabel="View overdue"
            icon={Clock}
            tone="alert"
            isLoading={dashboard.overdueFollowUps.isLoading}
            isError={dashboard.overdueFollowUps.isError}
            error={dashboard.overdueFollowUps.error}
            onRetry={() => {
              void dashboard.overdueFollowUps.refetch();
            }}
          />
        </div>
      </section>

      <section aria-labelledby="task-overview-heading" className="space-y-3">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <h2
            id="task-overview-heading"
            className="text-base font-semibold text-[#102A43] dark:text-[#F8FAFC] sm:text-lg"
          >
            Task Overview
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#CBD5E1] sm:text-sm">
            Non-archived tasks across active, completed, and overdue states ({workspaceTimezone})
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <DashboardMetricCard
            headingLevel="h3"
            title="Open Tasks"
            value={dashboard.openTasks.data?.meta.total}
            subtitle="Non-archived open tasks"
            to="/workspace/tasks?status=OPEN"
            linkLabel="View open tasks"
            icon={ListTodo}
            isLoading={dashboard.openTasks.isLoading}
            isError={dashboard.openTasks.isError}
            error={dashboard.openTasks.error}
            onRetry={() => {
              void dashboard.openTasks.refetch();
            }}
          />

          <DashboardMetricCard
            headingLevel="h3"
            title="In Progress"
            value={dashboard.inProgressTasks.data?.meta.total}
            subtitle="Currently active tasks"
            to="/workspace/tasks?status=IN_PROGRESS"
            linkLabel="View in-progress tasks"
            icon={Timer}
            isLoading={dashboard.inProgressTasks.isLoading}
            isError={dashboard.inProgressTasks.isError}
            error={dashboard.inProgressTasks.error}
            onRetry={() => {
              void dashboard.inProgressTasks.refetch();
            }}
          />

          <DashboardMetricCard
            headingLevel="h3"
            title="Completed Tasks"
            value={dashboard.completedTasks.data?.meta.total}
            subtitle="Finished non-archived tasks"
            to="/workspace/tasks?status=COMPLETED"
            linkLabel="View completed tasks"
            icon={CheckCircle2}
            isLoading={dashboard.completedTasks.isLoading}
            isError={dashboard.completedTasks.isError}
            error={dashboard.completedTasks.error}
            onRetry={() => {
              void dashboard.completedTasks.refetch();
            }}
          />

          <DashboardMetricCard
            headingLevel="h3"
            title="Overdue Tasks"
            value={dashboard.overdueTasks.data?.meta.total}
            subtitle="Open or in-progress past due"
            to="/workspace/tasks?overdue=overdue"
            linkLabel="View overdue tasks"
            icon={AlertTriangle}
            tone="alert"
            isLoading={dashboard.overdueTasks.isLoading}
            isError={dashboard.overdueTasks.isError}
            error={dashboard.overdueTasks.error}
            onRetry={() => {
              void dashboard.overdueTasks.refetch();
            }}
          />
        </div>
      </section>

      <CurrencyTotalsCard
        currencyTotals={dashboard.enquiries.data?.currencyTotals}
        defaultCurrency={workspace.defaultCurrency}
        isLoading={dashboard.enquiries.isLoading}
        isError={dashboard.enquiries.isError}
        error={dashboard.enquiries.error}
        onRetry={() => {
          void dashboard.enquiries.refetch();
        }}
      />

      <RecentActivityCard
        items={dashboard.recentActivity.data?.items}
        timezone={workspaceTimezone}
        isLoading={dashboard.recentActivity.isLoading}
        isFetching={dashboard.recentActivity.isFetching}
        isError={dashboard.recentActivity.isError}
        error={dashboard.recentActivity.error}
        onRetry={() => {
          void dashboard.recentActivity.refetch();
        }}
      />
    </div>
  );
}
