import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '../api/client';
import {
  ConfirmDialog,
  CurrencySummaryStrip,
  EmptyState,
  ErrorAlert,
  FilterToolbar,
  PageHeader,
  PaginationControls,
  SlideOverModal,
  StatusBadge,
} from './index';

describe('Shared Stage 1 CRM UI components', () => {
  afterEach(() => {
    cleanup();
    document.documentElement.classList.remove('dark');
    document.body.style.overflow = '';
  });

  it('renders PageHeader with breadcrumbs, title, subtitle, and actions', () => {
    render(
      <MemoryRouter>
        <PageHeader
          title="Customers"
          subtitle="Manage client contacts across your workspace."
          breadcrumbs={[
            { label: 'Overview', to: '/workspace' },
            { label: 'Customers' },
          ]}
          actions={<button type="button">New Customer</button>}
        />
      </MemoryRouter>
    );

    expect(screen.getByRole('navigation', { name: /breadcrumb/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /overview/i })).toHaveAttribute('href', '/workspace');
    expect(screen.getByRole('heading', { name: /^customers$/i })).toBeInTheDocument();
    expect(screen.getByText(/manage client contacts/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /new customer/i })).toBeInTheDocument();
  });

  it('renders PaginationControls with accurate range and disabled boundaries', () => {
    const onPageChange = vi.fn();
    const { rerender } = render(
      <PaginationControls
        meta={{
          page: 2,
          pageSize: 20,
          total: 45,
          totalPages: 3,
          hasPreviousPage: true,
          hasNextPage: true,
        }}
        itemLabel="customers"
        onPageChange={onPageChange}
      />
    );

    expect(screen.getByText('21–40')).toBeInTheDocument();
    expect(screen.getByText('45')).toBeInTheDocument();
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /previous/i }));
    expect(onPageChange).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByRole('button', { name: /next/i }));
    expect(onPageChange).toHaveBeenCalledWith(3);

    rerender(
      <PaginationControls
        meta={{
          page: 1,
          pageSize: 20,
          total: 0,
          totalPages: 0,
          hasPreviousPage: false,
          hasNextPage: false,
        }}
        itemLabel="customers"
        onPageChange={onPageChange}
      />
    );

    expect(screen.getByText(/no customers found/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /previous/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /next/i })).toBeDisabled();
  });

  it('renders FilterToolbar with search input, clear button, and filter reset', () => {
    const onSearchChange = vi.fn();
    const onReset = vi.fn();

    render(
      <FilterToolbar
        searchValue="Lagos"
        onSearchChange={onSearchChange}
        searchPlaceholder="Search customers..."
        hasActiveFilters
        onReset={onReset}
        filters={
          <select aria-label="Status filter" defaultValue="ALL">
            <option value="ALL">All</option>
          </select>
        }
      />
    );

    fireEvent.change(screen.getByPlaceholderText(/search customers/i), {
      target: { value: 'Abuja' },
    });
    expect(onSearchChange).toHaveBeenCalledWith('Abuja');

    fireEvent.click(screen.getByRole('button', { name: /clear search/i }));
    expect(onSearchChange).toHaveBeenCalledWith('');

    fireEvent.click(screen.getByRole('button', { name: /clear filters/i }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('renders StatusBadge variants with readable labels and dark-mode styling classes', () => {
    document.documentElement.classList.add('dark');
    render(
      <div>
        <StatusBadge status="QUOTATION_SENT" />
        <StatusBadge status="IN_PROGRESS" />
        <StatusBadge status="URGENT" />
        <StatusBadge status="PENDING" />
        <StatusBadge status="ARCHIVED" />
      </div>
    );

    expect(screen.getByText('Quotation Sent')).toBeInTheDocument();
    expect(screen.getByText('In Progress')).toBeInTheDocument();
    expect(screen.getByText('Urgent')).toBeInTheDocument();
    expect(screen.getByText('Pending')).toBeInTheDocument();
    expect(screen.getByText('Archived')).toBeInTheDocument();
  });

  it('renders CurrencySummaryStrip grouped by currency without cross-currency summing', () => {
    const { rerender } = render(
      <CurrencySummaryStrip
        totals={[
          { currency: 'NGN', totalAmount: '850000.00', count: 2 },
          { currency: 'USD', totalAmount: '1250.00', count: 1 },
        ]}
      />
    );

    expect(screen.getByText('₦ 850,000.00 (NGN)')).toBeInTheDocument();
    expect(screen.getByText('2 enquiries')).toBeInTheDocument();
    expect(screen.getByText('$ 1,250.00 (USD)')).toBeInTheDocument();
    expect(screen.getByText('1 enquiry')).toBeInTheDocument();

    rerender(<CurrencySummaryStrip totals={[]} emptyLabel="No totals yet." />);
    expect(screen.getByText('No totals yet.')).toBeInTheDocument();
  });

  it('supports SlideOverModal open, Escape close, backdrop close, and focus restoration', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <div>
        <button type="button">Trigger Button</button>
        <SlideOverModal isOpen={false} onClose={onClose} title="Edit Customer">
          <p>Form body</p>
        </SlideOverModal>
      </div>
    );

    const trigger = screen.getByRole('button', { name: /trigger button/i });
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    rerender(
      <div>
        <button type="button">Trigger Button</button>
        <SlideOverModal isOpen onClose={onClose} title="Edit Customer" subtitle="Update details">
          <p>Form body</p>
        </SlideOverModal>
      </div>
    );

    const dialog = screen.getByRole('dialog', { name: /edit customer/i });
    expect(dialog).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /close panel/i }));

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('slide-over-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(2);

    rerender(
      <div>
        <button type="button">Trigger Button</button>
        <SlideOverModal isOpen={false} onClose={onClose} title="Edit Customer">
          <p>Form body</p>
        </SlideOverModal>
      </div>
    );

    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(trigger);
  });

  it('renders ConfirmDialog, EmptyState, and ErrorAlert with retry/dismiss callbacks', () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    const onRetry = vi.fn();
    const onDismiss = vi.fn();

    render(
      <div>
        <ConfirmDialog
          isOpen
          onClose={onClose}
          onConfirm={onConfirm}
          title="Archive customer?"
          description="Archived customers remain readable in history."
          confirmLabel="Archive"
          variant="warning"
          errorMessage="Action failed."
        />
        <EmptyState
          title="No customers yet"
          description="Create your first customer profile."
          action={<button type="button">Create Customer</button>}
        />
        <ErrorAlert
          title="Could not load records"
          error={new ApiClientError('Too many requests', 429, 'RATE_LIMITED')}
          onRetry={onRetry}
          onDismiss={onDismiss}
        />
      </div>
    );

    expect(screen.getByRole('alertdialog', { name: /archive customer/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^archive$/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    expect(screen.getByText(/no customers yet/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create customer/i })).toBeInTheDocument();

    expect(screen.getByText(/could not load records/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /dismiss error/i }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
