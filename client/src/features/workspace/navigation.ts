import type { NavItem } from '../navigation/MobileNavDrawer';

export type WorkspaceNavIconKey =
  | 'overview'
  | 'customers'
  | 'enquiries'
  | 'tasks'
  | 'followUps'
  | 'activity';

export interface WorkspaceNavItem extends NavItem {
  icon: WorkspaceNavIconKey;
  exact?: boolean;
}

export const WORKSPACE_NAV_ITEMS: WorkspaceNavItem[] = [
  {
    label: 'Overview',
    to: '/workspace',
    icon: 'overview',
    exact: true,
    description: 'Workspace summary and account security',
  },
  {
    label: 'Customers',
    to: '/workspace/customers',
    icon: 'customers',
    description: 'Client directory and contact history',
  },
  {
    label: 'Enquiries',
    to: '/workspace/enquiries',
    icon: 'enquiries',
    description: 'Pipeline leads, quotes, and deal values',
  },
  {
    label: 'Tasks',
    to: '/workspace/tasks',
    icon: 'tasks',
    description: 'Deliverables, priorities, and due dates',
  },
  {
    label: 'Follow-ups',
    to: '/workspace/follow-ups',
    icon: 'followUps',
    description: 'Scheduled callbacks and overdue actions',
  },
  {
    label: 'Activity History',
    to: '/workspace/activity',
    icon: 'activity',
    description: 'Workspace audit trail and recent updates',
  },
];

export function isWorkspaceRouteActive(
  item: Pick<NavItem, 'to' | 'exact'>,
  currentPath: string
): boolean {
  const normalizedCurrent =
    currentPath.length > 1 && currentPath.endsWith('/')
      ? currentPath.slice(0, -1)
      : currentPath;
  const normalizedTarget =
    item.to.length > 1 && item.to.endsWith('/') ? item.to.slice(0, -1) : item.to;

  if (item.exact) {
    return normalizedCurrent === normalizedTarget;
  }

  return (
    normalizedCurrent === normalizedTarget ||
    normalizedCurrent.startsWith(`${normalizedTarget}/`)
  );
}
