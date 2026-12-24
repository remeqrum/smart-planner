import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Dialog } from "../../../components/ui/Dialog";
import { Select } from "../../../components/ui/fields";
import type { ProgressPhoto } from "../../../data/bodyRepository";
import { useMeasurements } from "../../../data/useQuery";
import { formatDateString } from "../../../lib/format";
import { daysBetween } from "../../../lib/time";
import { useSettings } from "../../../settings/SettingsProvider";
import { useHealthText } from "../useHealthText";
import { Photo } from "./Photo";

/** Two photos side by side: the first and the last one, or any others. `photos` go from the newest to the oldest. */
export function CompareDialog({ photos, onClose }: { photos: ProgressPhoto[]; onClose: () => void }) {
  const { t } = useTranslation();
  const { dateFormat } = useSettings().settings;
  const text = useHealthText();
  const measurements = useMeasurements();
  const weights = useMemo(() => measurements.filter((m) => m.type === "weight"), [measurements]);
  const [ids, setIds] = useState<[string, string]>([photos.at(-1)!.id, photos[0].id]);
  const pair = ids.map((id) => photos.find((p) => p.id === id) ?? photos[0]);
  const days = Math.abs(daysBetween(pair[0].date, pair[1].date));

  return (
    <Dialog title={t("body.compareTitle")} width="xl" onClose={onClose}>
      <div className="grid grid-cols-2 gap-4">
        {pair.map((photo, i) => {
          const weight = weights.filter((w) => w.date <= photo.date).at(-1);
          return (
            <div key={i} className="grid grid-cols-1 content-start gap-2">
              <Select className="w-full" autoFocus={i === 0} aria-label={t(i === 0 ? "body.leftPhoto" : "body.rightPhoto")} value={photo.id} onChange={(e) => setIds(i === 0 ? [e.target.value, ids[1]] : [ids[0], e.target.value])}>
                {photos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {[formatDateString(p.date, dateFormat), p.note].filter(Boolean).join(", ")}
                  </option>
                ))}
              </Select>
              <Photo photo={photo} className="h-[58vh] w-full rounded-control bg-surface-alt" />
              {weight && <p className="text-center text-sm tabular-nums">{t("body.weightThen", { value: text.amount(weight.value, "weight") })}</p>}
            </div>
          );
        })}
      </div>
      <p aria-live="polite" className="mt-3 text-center text-sm text-ink-muted">
        {t("body.daysBetween", { n: days })}
      </p>
    </Dialog>
  );
}
