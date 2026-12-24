import { useId, useState } from "react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../../components/toast/ToastProvider";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field, TextInput } from "../../../components/ui/fields";
import { bodyRepository, type ProgressPhoto } from "../../../data/bodyRepository";
import { formatDateString } from "../../../lib/format";
import { todayDate } from "../../../lib/time";
import { useSettings } from "../../../settings/SettingsProvider";
import { Photo } from "./Photo";

export function PhotoDialog({ photo, onClose }: { photo: ProgressPhoto; onClose: () => void }) {
  const { t } = useTranslation();
  const { dateFormat } = useSettings().settings;
  const toast = useToast();
  const [form, setForm] = useState(photo);
  const id = useId();
  const dirty = form.date !== photo.date || form.note !== photo.note;

  const remove = async () => {
    await bodyRepository.removePhoto(photo.id);
    toast.deleted(t("body.photoDeleted"), () => bodyRepository.restorePhoto(photo.id));
    onClose();
  };

  return (
    <Dialog
      title={t("body.photoOf", { date: formatDateString(photo.date, dateFormat) })}
      width="xl"
      onClose={onClose}
      onSubmit={async () => {
        if (dirty) await bodyRepository.savePhoto(form);
        onClose();
      }}
      dirty={dirty}
      footer={
        <>
          <Button variant="danger" icon={Trash2} onClick={remove}>
            {t("common.delete")}
          </Button>
          <span className="flex-1" />
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" variant="primary">
            {t("common.save")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4">
        <Photo photo={photo} className="h-[56vh] w-full rounded-control bg-surface-alt" />
        <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
          <Field label={t("body.photoDate")} htmlFor={`${id}-date`}>
            <TextInput id={`${id}-date`} type="date" required max={todayDate()} value={form.date} onChange={(e) => e.target.value && setForm({ ...form, date: e.target.value })} />
          </Field>
          <Field label={t("workouts.note")} htmlFor={`${id}-note`}>
            <TextInput id={`${id}-note`} value={form.note} placeholder={t("body.notePlaceholder")} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </Field>
        </div>
      </div>
    </Dialog>
  );
}
