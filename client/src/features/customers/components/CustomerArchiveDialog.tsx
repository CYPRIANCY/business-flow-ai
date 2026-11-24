import { useEffect, useState } from 'react';
import { ConfirmDialog } from '../../../components';
import type { CustomerDto } from '../../../types/domain';
import { mapApiError } from '../../../utils/errorMapping';
import { useUpdateCustomer } from '../customers.hooks';

export interface CustomerArchiveDialogProps {
  customer: CustomerDto | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (customer: CustomerDto) => void;
}

export function CustomerArchiveDialog({
  customer,
  isOpen,
  onClose,
  onSuccess,
}: CustomerArchiveDialogProps) {
  const updateMutation = useUpdateCustomer();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setErrorMessage(null);
      updateMutation.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, customer?.id]);

  if (!customer) {
    return null;
  }

  const isArchived = customer.archivedAt !== null;

  const handleConfirm = async () => {
    if (updateMutation.isPending) {
      return;
    }

    setErrorMessage(null);
    try {
      const updated = await updateMutation.mutateAsync({
        id: customer.id,
        payload: { archived: !isArchived },
      });
      onSuccess(updated);
    } catch (error) {
      setErrorMessage(mapApiError(error).message);
    }
  };

  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={() => void handleConfirm()}
      isPending={updateMutation.isPending}
      errorMessage={errorMessage}
      variant={isArchived ? 'default' : 'warning'}
      title={isArchived ? `Restore ${customer.name}?` : `Archive ${customer.name}?`}
      description={
        isArchived
          ? 'Restoring this customer makes them active again so they appear in default lists and can be linked to new enquiries, tasks, and follow-ups.'
          : 'Archiving hides this customer from default active lists and prevents new links, without permanently deleting the customer or any linked enquiries, tasks, follow-ups, or activity history. You can restore them at any time.'
      }
      confirmLabel={
        updateMutation.isPending
          ? isArchived
            ? 'Restoring...'
            : 'Archiving...'
          : isArchived
            ? 'Restore Customer'
            : 'Archive Customer'
      }
    />
  );
}
