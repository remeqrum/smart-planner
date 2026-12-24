import { useEffect, useId, useState } from "react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, IconButton } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field, TextInput } from "../../../components/ui/fields";
import { bodyRepository } from "../../../data/bodyRepository";
import { saveAttachment } from "../../../lib/desktop";
import { compressPhoto } from "../../../lib/photo";
import { dateOf, todayDate } from "../../../lib/time";

interface Draft {
  key: string;
  file: File;
  url: string;
  date: string;
  note: string;
}

/** Shrinks the chosen pictures and asks for their dates. */
export function AddPhotosDialog({ files, onClose }: { files: File[]; onClose: () => void }) {
  const { t } = useTranslation();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [failed, setFailed] = useState<string[]>([]);
  const [left, setLeft] = useState(files.length);
  const id = useId();

  useEffect(() => {
    let alive = true;
    const urls: string[] = [];
    const prepare = async () => {
      // One after the other: a photo takes a lot of memory while it is unpacked.
      for (const [i, original] of files.entries()) {
        try {
          const file = await compressPhoto(original);
          if (!alive) return;
          const url = URL.createObjectURL(file);
          urls.push(url);
          const taken = dateOf(new Date(original.lastModified));
          const today = todayDate();
          setDrafts((d) => [...d, { key: `${i}`, file, url, date: taken < today ? taken : today, note: "" }]);
        } catch (err) {
          console.error(err);
          if (!alive) return;
          setFailed((f) => [...f, original.name]);
        }
        setLeft((n) => n - 1);
      }
    };
    void prepare();
    return () => {
      alive = false;
      urls.forEach((url) => URL.revokeObjectURL(url));
      setDrafts([]);
      setFailed([]);
      setLeft(files.length);
    };
  }, [files]);

  const change = (key: string, patch: Partial<Draft>) => setDrafts((list) => list.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  const save = async () => {
    if (left > 0) return;
    for (const d of drafts) {
      await bodyRepository.addPhoto(d.file, { date: d.date, note: d.note }, saveAttachment);
      // After an error the rest can be saved again without doubles.
      setDrafts((list) => list.filter((x) => x.key !== d.key));
    }
    onClose();
  };

  return (
    <Dialog
      title={t("body.addPhotos")}
      onClose={onClose}
      onSubmit={save}
      dirty={drafts.length > 0}
      footer={
        <>
          <p aria-live="polite" className="flex-1 text-sm text-ink-muted">
            {left > 0 && t("body.preparing", { n: left })}
          </p>
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" variant="primary" disabled={left > 0 || drafts.length === 0}>
            {t("common.save")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4">
        {failed.length > 0 && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {t("body.photoFailed", { list: failed.join(", ") })}
          </p>
        )}
        <ul className="grid grid-cols-1 gap-3">
          {drafts.map((d) => (
            <li key={d.key} className="flex items-start gap-4">
              <img src={d.url} alt={d.file.name} className="h-32 w-24 shrink-0 rounded-control bg-surface-alt object-cover" />
              <div className="grid min-w-0 flex-1 gap-3">
                <Field label={t("body.photoDate")} htmlFor={`${id}-${d.key}-date`}>
                  <TextInput id={`${id}-${d.key}-date`} type="date" required max={todayDate()} value={d.date} onChange={(e) => e.target.value && change(d.key, { date: e.target.value })} />
                </Field>
                <Field label={t("workouts.note")} htmlFor={`${id}-${d.key}-note`}>
                  <TextInput id={`${id}-${d.key}-note`} value={d.note} placeholder={t("body.notePlaceholder")} onChange={(e) => change(d.key, { note: e.target.value })} />
                </Field>
              </div>
              <IconButton icon={X} label={t("attachments.remove", { name: d.file.name })} onClick={() => setDrafts((list) => list.filter((x) => x.key !== d.key))} />
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  );
}
