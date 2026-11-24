import { useEffect, useState } from 'react';
import { ConfirmDialog } from '../../../components';
import type { TaskDto } from '../../../types/domain';
import { mapApiError } from '../../../utils/errorMapping';
import { useUpdateTask } from '../tasks.hooks';

export interface TaskArchiveDialogProps {
  task: TaskDto | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (task: TaskDto) => void;
}

export function TaskArchiveDialog({
  task,
  isOpen,
  onClose,
  onSuccess,
}: TaskArchiveDialogProps) {
  const updateMutation = useUpdateTask();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setErrorMessage(null);
      updateMutation.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, task?.id]);

  if (!task) {
    return null;
  }

  const isArchived = task.archivedAt !== null;

  const handleConfirm = async () => {
    if (updateMutation.isPending) {
      return;
    }

    setErrorMessage(null);
    try {
      const updated = await updateMutation.mutateAsync({
        id: task.id,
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
      title={isArchived ? `Restore "${task.title}"?` : `Archive "${task.title}"?`}
      description={
        isArchived
          ? 'Restoring this task returns it to active task lists and allows new follow-ups to link to it.'
          : 'Archiving hides this task from default active lists without permanently deleting the task or its linked customer, enquiry, follow-ups, or activity history. You can restore it at any time.'
      }
      confirmLabel={
        updateMutation.isPending
          ? isArchived
            ? 'Restoring...'
            : 'Archiving...'
          : isArchived
            ? 'Restore Task'
            : 'Archive Task'
      }
    />
  );
}
