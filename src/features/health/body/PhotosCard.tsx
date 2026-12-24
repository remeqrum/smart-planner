import { useRef, useState, type DragEvent } from "react";
import { Columns2, ImagePlus, Images } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import { usePhotos } from "../../../data/useQuery";
import { formatDateString } from "../../../lib/format";
import { useSettings } from "../../../settings/SettingsProvider";
import { AddPhotosDialog } from "./AddPhotosDialog";
import { CompareDialog } from "./CompareDialog";
import { Photo } from "./Photo";
import { PhotoDialog } from "./PhotoDialog";

const PAGE = 12;

export function PhotosCard() {
  const { t } = useTranslation();
  const { dateFormat } = useSettings().settings;
  const photos = usePhotos();
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [comparing, setComparing] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const shown = photos.find((p) => p.id === open);
  const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");

  return (
    <div
      className={`rounded-card outline-offset-4 ${dropping ? "outline-2 outline-primary outline-dashed" : ""}`}
      onDragOver={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false);
      }}
      onDrop={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setDropping(false);
        setFiles([...e.dataTransfer.files]);
      }}
    >
      <Card
        title={t("body.photos")}
        icon={Images}
        color="var(--color-section-health)"
        action={
          <span className="flex flex-wrap justify-end gap-2">
            {photos.length > 1 && (
              <Button size="sm" icon={Columns2} onClick={() => setComparing(true)}>
                {t("body.compare")}
              </Button>
            )}
            <Button size="sm" icon={ImagePlus} onClick={() => input.current?.click()}>
              {t("body.addPhotos")}
            </Button>
          </span>
        }
      >
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            setFiles([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
        {photos.length === 0 ? (
          <EmptyState text={t("body.photosEmpty")} />
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3">
            {photos.slice(0, limit).map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => setOpen(p.id)} className="ui-task-chip ui-photo grid w-full cursor-pointer gap-1 p-1.5 text-left">
                  <Photo photo={p} className="aspect-[3/4] w-full rounded-control bg-surface-alt object-cover!" />
                  <span className="px-1 text-sm font-semibold tabular-nums">{formatDateString(p.date, dateFormat)}</span>
                  {p.note && <span className="truncate px-1 text-xs text-ink-muted">{p.note}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
        {photos.length > limit && (
          <Button size="sm" variant="ghost" className="mt-2" onClick={() => setLimit(limit + PAGE)}>
            {t("workouts.showMore")}
          </Button>
        )}
        <p className="mt-3 text-sm text-ink-muted">{t("body.photosHint")}</p>
      </Card>
      {files.length > 0 && <AddPhotosDialog files={files} onClose={() => setFiles([])} />}
      {shown && <PhotoDialog photo={shown} onClose={() => setOpen(null)} />}
      {comparing && <CompareDialog photos={photos} onClose={() => setComparing(false)} />}
    </div>
  );
}
