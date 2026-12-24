import { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ProgressPhoto } from "../../../data/bodyRepository";
import { readAttachment } from "../../../lib/desktop";
import { formatDateString } from "../../../lib/format";
import { useSettings } from "../../../settings/SettingsProvider";

interface PhotoProps {
  photo: Pick<ProgressPhoto, "id" | "name" | "date">;
  className?: string;
}

/** A stored progress photo. */
export function Photo({ photo, className = "" }: PhotoProps) {
  const { t } = useTranslation();
  const { dateFormat } = useSettings().settings;
  const [url, setUrl] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let created: string | null = null;
    let alive = true;
    setUrl(null);
    setMissing(false);
    readAttachment(photo.id, photo.name).then(
      (blob) => {
        if (!alive) return;
        if (!blob) return setMissing(true);
        created = URL.createObjectURL(blob);
        setUrl(created);
      },
      (err: unknown) => {
        console.error(err);
        if (alive) setMissing(true);
      },
    );
    return () => {
      alive = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [photo.id, photo.name]);

  const label = t("body.photoOf", { date: formatDateString(photo.date, dateFormat) });
  if (url) return <img src={url} alt={label} draggable={false} className={`object-contain ${className}`} />;
  return (
    <div className={`grid place-items-center ${className}`}>
      {missing && (
        <span className="flex flex-col items-center gap-1 p-2 text-center text-sm text-ink-muted">
          <ImageOff size={24} strokeWidth={2.2} aria-hidden="true" />
          {t("body.photoMissing")}
        </span>
      )}
    </div>
  );
}
