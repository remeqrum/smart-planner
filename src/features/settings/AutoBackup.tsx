import { FolderCog, FolderOpen } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui/Button";
import { AUTO_FILES_BYTES, autoBackupStatus, backUpToday, type AutoBackupStatus } from "../../data/autoBackup";
import { notifyChange } from "../../data/changes";
import { useQuery } from "../../data/useQuery";
import { autoBackups } from "../../lib/desktop";
import { formatDateString, formatFileSize } from "../../lib/format";
import { useSettings } from "../../settings/SettingsProvider";
import { Toggle } from "./Toggle";

/** The daily copy: on or off, where it goes and when the last one was made. */
export function AutoBackup({ filesSize, onError }: { filesSize: number; onError: (message: string) => void }) {
  const { t } = useTranslation();
  const { settings, updateSetting } = useSettings();
  const status = useQuery<AutoBackupStatus | null>(autoBackupStatus, null, ["backups"]);
  const failed = (err: unknown) => onError(String(err));

  const chooseFolder = async () => {
    if (!(await autoBackups.chooseFolder())) return;
    notifyChange("backups");
    // Shows at once whether the new folder works. A failure is part of the status.
    if (settings.autoBackup) await backUpToday().catch(console.error);
  };

  return (
    <div className="grid gap-3">
      <Toggle label={t("data.auto")} checked={settings.autoBackup} onChange={(v) => void updateSetting("autoBackup", v).catch(failed)}>
        {t("data.autoHint")}
      </Toggle>
      {status && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-ink-muted">{t("data.autoLast")}</dt>
          <dd className="font-medium">
            {status.dates.length === 0 ? t("data.autoNone") : t("data.autoCount", { date: formatDateString(status.dates[0], settings.dateFormat), count: status.dates.length })}
          </dd>
          <dt className="text-ink-muted">{t("data.autoFolder")}</dt>
          <dd className="min-w-0 break-words font-medium">{status.folder}</dd>
        </dl>
      )}
      {settings.autoBackup && filesSize > AUTO_FILES_BYTES && (
        <p className="text-sm text-ink-muted">{t("data.autoWithoutFiles", { size: formatFileSize(AUTO_FILES_BYTES, settings.language) })}</p>
      )}
      {settings.autoBackup && status?.error && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {t("data.autoFailed", { error: status.error })}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" icon={FolderOpen} onClick={() => void autoBackups.openFolder().catch(failed)}>
          {t("data.openFolder")}
        </Button>
        <Button size="sm" icon={FolderCog} onClick={() => void chooseFolder().catch(failed)}>
          {t("data.chooseFolder")}
        </Button>
      </div>
    </div>
  );
}
