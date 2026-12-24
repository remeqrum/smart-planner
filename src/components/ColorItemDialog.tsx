import { useId, useState } from "react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ColorItem, ColorItemInput } from "../data/colorListRepository";
import { suggestColor } from "../lib/colors";
import { Button } from "./ui/Button";
import { ColorSwatches } from "./ui/ColorSwatches";
import { Dialog } from "./ui/Dialog";
import { Field, TextInput } from "./ui/fields";

interface ColorItemDialogProps {
  title: string;
  /** The item being edited; omit to create a new one. */
  item?: ColorItem;
  usedColors: string[];
  onSave: (input: ColorItemInput) => Promise<void>;
  onDelete?: () => Promise<void>;
  onClose: () => void;
}

/** Create or edit a named color item: event category, project or tag. */
export function ColorItemDialog({ title, item, usedColors, onSave, onDelete, onClose }: ColorItemDialogProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(item?.name ?? "");
  const [color, setColor] = useState(item?.color ?? suggestColor(usedColors));
  const [showError, setShowError] = useState(false);
  const nameId = useId();
  const errorId = useId();
  const invalid = name.trim() === "";

  const submit = async () => {
    if (invalid) {
      setShowError(true);
      document.getElementById(nameId)?.focus();
      return;
    }
    await onSave({ name, color });
    onClose();
  };

  return (
    <Dialog
      title={title}
      width="sm"
      onClose={onClose}
      onSubmit={submit}
      dirty={name !== (item?.name ?? "") || (item !== undefined && color !== item.color)}
      footer={
        <>
          {onDelete && (
            <Button
              variant="danger"
              icon={Trash2}
              onClick={async () => {
                await onDelete();
                onClose();
              }}
            >
              {t("common.delete")}
            </Button>
          )}
          <span className="flex-1" />
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" variant="primary">
            {t("common.save")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4">
        <Field label={t("common.name")} htmlFor={nameId} error={showError && invalid ? t("common.nameRequired") : undefined} errorId={errorId}>
          <TextInput
            id={nameId}
            name="name"
            value={name}
            autoFocus
            aria-invalid={showError && invalid}
            aria-describedby={showError && invalid ? errorId : undefined}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <div className="grid grid-cols-1 gap-1.5">
          <span className="text-sm font-semibold">{t("common.color")}</span>
          <ColorSwatches label={t("common.color")} value={color} onChange={setColor} />
        </div>
      </div>
    </Dialog>
  );
}
