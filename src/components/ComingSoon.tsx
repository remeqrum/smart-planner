import { Construction } from "lucide-react";
import { useTranslation } from "react-i18next";
import { IconTile } from "./ui/IconTile";

interface ComingSoonProps {
  description: string;
  stage: number;
  color: string;
}

/** Placeholder for a section that is not built yet. */
export function ComingSoon({ description, stage, color }: ComingSoonProps) {
  const { t } = useTranslation();
  return (
    <section className="flex max-w-2xl items-start gap-5 rounded-clay-lg border-3 border-line bg-surface p-6 shadow-clay">
      <IconTile icon={Construction} color={color} size="lg" />
      <div>
        <h2 className="text-lg font-extrabold">{t("placeholder.title")}</h2>
        <p className="mt-1 text-ink-muted">{description}</p>
        <p className="mt-3 inline-block rounded-full bg-clay-highlight px-3 py-1 text-sm font-bold text-brand">
          {t("placeholder.stage", { stage })}
        </p>
      </div>
    </section>
  );
}
