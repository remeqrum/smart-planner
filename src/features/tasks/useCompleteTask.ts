import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../components/toast/ToastProvider";
import { tasksRepository } from "../../data/tasksRepository";
import { formatDateString } from "../../lib/format";
import { useSettings } from "../../settings/SettingsProvider";

/** Marks a task done or not done. For a repeating task it tells when the next one is due. */
export function useCompleteTask(): (id: string, completed: boolean) => Promise<void> {
  const { t } = useTranslation();
  const toast = useToast();
  const { settings } = useSettings();
  return useCallback(
    async (id, completed) => {
      const { nextDueDate } = await tasksRepository.setCompleted(id, completed);
      if (!nextDueDate) return;
      toast.show({
        message: t("tasks.nextRepeat", { date: formatDateString(nextDueDate, settings.dateFormat) }),
        actionLabel: t("common.undo"),
        onAction: async () => {
          await tasksRepository.setCompleted(id, false);
        },
      });
    },
    [t, toast, settings.dateFormat],
  );
}
