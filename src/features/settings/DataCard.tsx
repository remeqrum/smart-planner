import { useRef, useState, type ReactNode } from "react";
import { CalendarDays, Droplet, Dumbbell, Flame, HardDrive, ListChecks, RotateCcw, Ruler, Save, Utensils } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../components/toast/ToastProvider";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { BackupError, listAttachedFiles, parseBackup, type AttachedFile, type Backup } from "../../data/backup";
import { useQuery } from "../../data/useQuery";
import { formatFileSize } from "../../lib/format";
import { useSettings } from "../../settings/SettingsProvider";
import { useStatusName } from "../tasks/useStatusName";
import { AutoBackup } from "./AutoBackup";
import { exportActivity, exportEvents, exportFood, exportMeasurements, exportTasks, exportWater, exportWorkouts, saveBackup } from "./exportFiles";
import { RestoreDialog } from "./RestoreDialog";

/** A bigger copy would not fit into one string of text. */
const MAX_FILES_BYTES = 300 * 1024 * 1024;
const NO_FILES: AttachedFile[] = [];

type Action = "backup" | "restore" | "events" | "tasks" | "workouts" | "measurements" | "food" | "water" | "activity";

/** Export, backup and restore. */
export function DataCard() {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const toast = useToast();
  const statusName = useStatusName();
  const files = useQuery(listAttachedFiles, NO_FILES, ["tasks", "body"]);
  const filesSize = files.reduce((sum, f) => sum + f.size, 0);
  const tooBig = filesSize > MAX_FILES_BYTES;
  const [filesWanted, setFilesWanted] = useState(true);
  const withFiles = filesWanted && !tooBig;
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState("");
  const [restoring, setRestoring] = useState<Backup | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const run = async (action: Action, work: () => Promise<void>) => {
    if (busy) return;
    setBusy(action);
    setError("");
    try {
      await work();
    } catch (err) {
      console.error(err);
      setError(err instanceof BackupError ? t(`data.problems.${err.problem}`) : t(action === "restore" ? "data.readFailed" : "data.exportFailed", { error: String(err) }));
    } finally {
      setBusy(null);
    }
  };

  const save = (work: () => Promise<boolean>) => async () => {
    if (await work()) toast.show({ message: t("data.saved") });
  };

  const backup = () =>
    run("backup", async () => {
      const { saved, missing } = await saveBackup(withFiles);
      if (!saved) return;
      toast.show({ message: t("data.saved") });
      if (missing.length > 0) setError(t("data.missingFiles", { names: missing.join(", ") }));
    });

  return (
    <Card title={t("data.title")} icon={HardDrive} color="var(--color-section-settings)">
      <div className="grid gap-5">
        <p className="text-sm text-ink-muted">{t("settings.storage")}</p>

        <Part title={t("data.backup")} hint={t("data.backupHint")}>
          {files.length > 0 && (
            <label className={`mb-3 flex items-start gap-3 ${tooBig ? "opacity-60" : "cursor-pointer"}`}>
              <input type="checkbox" className="ui-checkbox mt-0.5 shrink-0" checked={withFiles} disabled={tooBig} onChange={(e) => setFilesWanted(e.target.checked)} />
              <span>
                <span className="block font-medium">{t("data.withFiles", { size: formatFileSize(filesSize, settings.language) })}</span>
                <span className="block text-sm text-ink-muted">
                  {t(tooBig ? "data.filesTooBig" : "data.withFilesHint", { size: formatFileSize(MAX_FILES_BYTES, settings.language) })}
                </span>
              </span>
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={Save} disabled={busy !== null} onClick={backup}>
              {t(busy === "backup" ? "data.working" : "data.saveBackup")}
            </Button>
            <Button size="sm" icon={RotateCcw} disabled={busy !== null} onClick={() => input.current?.click()}>
              {t(busy === "restore" ? "data.working" : "data.restore")}
            </Button>
          </div>
          <input
            ref={input}
            type="file"
            accept=".json,application/json"
            hidden
            aria-hidden="true"
            tabIndex={-1}
            onChange={(e) => {
              const file = e.target.files?.[0];
              // The same file can be chosen again.
              e.target.value = "";
              if (file) void run("restore", async () => setRestoring(parseBackup(await file.text())));
            }}
          />
        </Part>

        <Part title={t("data.autoTitle")}>
          <AutoBackup filesSize={filesSize} onError={setError} />
        </Part>

        <Part title={t("data.export")} hint={t("data.exportHint")}>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={CalendarDays} disabled={busy !== null} onClick={() => run("events", save(exportEvents))}>
              {t("data.exportEvents")}
            </Button>
            <Button size="sm" icon={ListChecks} disabled={busy !== null} onClick={() => run("tasks", save(() => exportTasks(t, settings, statusName)))}>
              {t("data.exportTasks")}
            </Button>
            <Button size="sm" icon={Dumbbell} disabled={busy !== null} onClick={() => run("workouts", save(() => exportWorkouts(t, settings)))}>
              {t("data.exportWorkouts")}
            </Button>
            <Button size="sm" icon={Ruler} disabled={busy !== null} onClick={() => run("measurements", save(() => exportMeasurements(t, settings)))}>
              {t("data.exportMeasurements")}
            </Button>
            <Button size="sm" icon={Utensils} disabled={busy !== null} onClick={() => run("food", save(() => exportFood(t)))}>
              {t("data.exportFood")}
            </Button>
            <Button size="sm" icon={Droplet} disabled={busy !== null} onClick={() => run("water", save(() => exportWater(t)))}>
              {t("data.exportWater")}
            </Button>
            <Button size="sm" icon={Flame} disabled={busy !== null} onClick={() => run("activity", save(() => exportActivity(t)))}>
              {t("data.exportActivity")}
            </Button>
          </div>
        </Part>

        {error && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {error}
          </p>
        )}
      </div>
      {restoring && <RestoreDialog backup={restoring} onClose={() => setRestoring(null)} />}
    </Card>
  );
}

function Part({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="font-bold">{title}</h3>
      {hint && <p className="text-sm text-ink-muted">{hint}</p>}
      <div className="mt-3">{children}</div>
    </div>
  );
}
