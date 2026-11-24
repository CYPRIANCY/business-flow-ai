import { ArrowLeft, Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, PageHeader } from '../../../components';

export interface WorkspaceModulePlaceholderPageProps {
  title: string;
  subtitle: string;
  description: string;
}

export function WorkspaceModulePlaceholderPage({
  title,
  subtitle,
  description,
}: WorkspaceModulePlaceholderPageProps) {
  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        subtitle={subtitle}
        breadcrumbs={[
          { label: 'Overview', to: '/workspace' },
          { label: title },
        ]}
      />

      <EmptyState
        title={`${title} workspace module`}
        description={description}
        icon={<Layers className="h-6 w-6" aria-hidden="true" />}
        action={
          <Link
            to="/workspace"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Back to Overview</span>
          </Link>
        }
      />
    </div>
  );
}
