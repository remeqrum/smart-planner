import { CircleCheck, CircleX, Clock, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { WorkoutStatus } from "../../../lib/workouts";

const LOOK: Record<WorkoutStatus, { icon: LucideIcon; color: string }> = {
  done: { icon: CircleCheck, color: "text-success" },
  missed: { icon: CircleX, color: "text-danger" },
  planned: { icon: Clock, color: "text-ink-muted" },
};

export function StatusChip({ status }: { status: WorkoutStatus }) {
  const { t } = useTranslation();
  const { icon: Icon, color } = LOOK[status];
  return (
    <span className="ui-chip w-fit shrink-0 px-2.5 py-0.5 text-xs">
      <Icon size={14} strokeWidth={2.6} aria-hidden="true" className={color} />
      {t(`workouts.status.${status}`)}
    </span>
  );
}
