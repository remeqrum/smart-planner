import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { restoreBackup, type Backup, type TABLES } from "../../data/backup";
import { base64ToBytes } from "../../lib/base64";
import { saveAttachment } from "../../lib/desktop";
import { formatDateString, formatInstantTime } from "../../lib/format";
import { fromInstant } from "../../lib/time";
import { useSettings } from "../../settings/SettingsProvider";

/** Shows what is in a copy and asks before it replaces the current data. */
export function RestoreDialog({ backup, onClose }: { backup: Backup; onClose: () => void }) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  const alive = (table: (typeof TABLES)[number]) => backup.tables[table]?.filter((row) => row.deleted_at === null) ?? [];
  // Files of deleted tasks are not copied.
  const tasks = new Set(alive("tasks").map((row) => row.id));
  const attachments = alive("attachments").filter((row) => tasks.has(row.task_id));
  const withoutFiles = [...attachments, ...alive("progress_photos")].some((row) => backup.files[String(row.id)] === undefined);

  const restore = async () => {
    if (working) return;
    setWorking(true);
    setError("");
    try {
      await restoreBackup(backup, async (id, name, content) => {
        await saveAttachment(id, new File([base64ToBytes(content)], name));
      });
      // Settings and the theme are read when the app starts.
      window.location.reload();
    } catch (err) {
      console.error(err);
      setError(t("data.restoreFailed", { error: String(err) }));
      setWorking(false);
    }
  };

  return (
    <Dialog
      title={t("data.restoreTitle")}
      onClose={() => !working && onClose()}
      width="sm"
      footer={
        <>
          <Button autoFocus className="ml-auto" disabled={working} onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="danger" disabled={working} onClick={restore}>
            {t(working ? "data.working" : "data.replace")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <p>{t("data.madeAt", { date: formatDateString(fromInstant(backup.exportedAt).date, settings.dateFormat), time: formatInstantTime(backup.exportedAt, settings.timeFormat) })}</p>
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
          {(["events", "tasks", "habits", "workout_sessions", "food_entries", "attachments", "progress_photos"] as const).map((table) => (
            <div key={table} className="contents">
              <dt className="text-ink-muted">{t(`data.counts.${table}`)}</dt>
              <dd className="text-right font-semibold tabular-nums">{(table === "attachments" ? attachments : alive(table)).length}</dd>
            </div>
          ))}
        </dl>
        <p className="flex gap-3 ui-note rounded-control bg-surface-alt p-3 text-sm">
          <TriangleAlert size={18} strokeWidth={2.4} aria-hidden="true" className="mt-0.5 shrink-0 text-danger" />
          <span>{t("data.restoreWarning")}</span>
        </p>
        {withoutFiles && <p className="text-sm text-ink-muted">{t("data.withoutFiles")}</p>}
        {error && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
