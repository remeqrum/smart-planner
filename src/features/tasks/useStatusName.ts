import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import type { TaskStatus } from "../../data/taskStatusesRepository";

/** Name of a board column: the user's own one, or the translated default. */
export function useStatusName(): (status: TaskStatus) => string {
  const { t } = useTranslation();
  return useCallback((status) => status.name || (status.builtin ? t(`board.builtin.${status.builtin}`) : ""), [t]);
}
