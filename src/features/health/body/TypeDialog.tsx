import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field, TextInput } from "../../../components/ui/fields";
import { bodyRepository, type MeasurementType } from "../../../data/bodyRepository";
import { newId } from "../../../data/records";

/** Name of a measurement the user adds. */
export function TypeDialog({ type, onClose }: { type?: MeasurementType; onClose: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(type?.name ?? "");
  const [showError, setShowError] = useState(false);
  const id = useId();
  const missing = showError && name.trim() === "";
  return (
    <Dialog
      title={t(type ? "body.renameTitle" : "body.newType")}
      width="sm"
      onClose={onClose}
      onSubmit={async () => {
        if (name.trim() === "") {
          setShowError(true);
          document.getElementById(id)?.focus();
          return;
        }
        await bodyRepository.saveType({ id: type?.id ?? newId(), name });
        onClose();
      }}
      footer={
        <>
          <span className="flex-1" />
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" variant="primary">
            {t("common.save")}
          </Button>
        </>
      }
    >
      <Field label={t("common.name")} htmlFor={id} error={missing ? t("common.nameRequired") : undefined} errorId={`${id}-error`}>
        <TextInput id={id} name="measurement-name" autoFocus value={name} placeholder={t("body.typePlaceholder")} aria-invalid={missing} aria-describedby={missing ? `${id}-error` : undefined} onChange={(e) => setName(e.target.value)} />
      </Field>
      <p className="mt-2 text-sm text-ink-muted">{t("body.typeHint")}</p>
    </Dialog>
  );
}
