import { useEffect, useState } from 'react';
import { ConfirmDialog } from '../../../components';
import type { EnquiryDto } from '../../../types/domain';
import { mapApiError } from '../../../utils/errorMapping';
import { useUpdateEnquiry } from '../enquiries.hooks';

export interface EnquiryArchiveDialogProps {
  enquiry: EnquiryDto | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (enquiry: EnquiryDto) => void;
}

export function EnquiryArchiveDialog({
  enquiry,
  isOpen,
  onClose,
  onSuccess,
}: EnquiryArchiveDialogProps) {
  const updateMutation = useUpdateEnquiry();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setErrorMessage(null);
      updateMutation.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, enquiry?.id]);

  if (!enquiry) {
    return null;
  }

  const isArchived = enquiry.archivedAt !== null;

  const handleConfirm = async () => {
    if (updateMutation.isPending) {
      return;
    }

    setErrorMessage(null);
    try {
      const updated = await updateMutation.mutateAsync({
        id: enquiry.id,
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
      title={isArchived ? `Restore "${enquiry.title}"?` : `Archive "${enquiry.title}"?`}
      description={
        isArchived
          ? 'Restoring this enquiry returns it to active pipeline lists and allows new linked tasks and follow-ups.'
          : 'Archiving hides this enquiry from default active lists and prevents new links, without permanently deleting the enquiry or its customer, tasks, follow-ups, or activity history. You can restore it at any time.'
      }
      confirmLabel={
        updateMutation.isPending
          ? isArchived
            ? 'Restoring...'
            : 'Archiving...'
          : isArchived
            ? 'Restore Enquiry'
            : 'Archive Enquiry'
      }
    />
  );
}
