import { useId, useState } from "react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../components/toast/ToastProvider";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Field, Select, TextInput } from "../../components/ui/fields";
import { isDoneStatus, taskStatusesRepository, type TaskStatus } from "../../data/taskStatusesRepository";
import { useStatusName } from "./useStatusName";

interface StatusDialogProps {
  /** Column to edit; omit to add one. */
  status?: TaskStatus;
  statuses: TaskStatus[];
  onClose: () => void;
}

/** Add, rename, move or delete a board column. */
export function StatusDialog({ status, statuses, onClose }: StatusDialogProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const statusName = useStatusName();
  const open = statuses.filter((s) => !isDoneStatus(s));
  const initialName = status ? statusName(status) : "";
  const initialPosition = status ? open.findIndex((s) => s.id === status.id) : open.length;
  const [name, setName] = useState(initialName);
  const [position, setPosition] = useState(initialPosition);
  const [showError, setShowError] = useState(false);
  const ids = { name: useId(), error: useId(), position: useId() };
  const invalid = name.trim() === "";
  const isDone = status !== undefined && isDoneStatus(status);
  const places = status ? open.length : open.length + 1;

  const save = async () => {
    if (invalid) {
      setShowError(true);
      document.getElementById(ids.name)?.focus();
      return;
    }
    const id = status?.id ?? (await taskStatusesRepository.create(name)).id;
    // An untouched default name stays translatable.
    if (status && name.trim() !== initialName) await taskStatusesRepository.rename(id, name);
    if (!isDone && position !== initialPosition) {
      const order = open.map((s) => s.id).filter((other) => other !== id);
      order.splice(position, 0, id);
      await taskStatusesRepository.reorder(order);
    }
    onClose();
  };

  const remove = async (id: string) => {
    await taskStatusesRepository.remove(id);
    toast.deleted(t("board.columnDeleted"), () => taskStatusesRepository.restore(id));
    onClose();
  };

  return (
    <Dialog
      title={t(status ? "board.editColumn" : "board.newColumn")}
      width="sm"
      onClose={onClose}
      onSubmit={save}
      dirty={name !== initialName || position !== initialPosition}
      footer={
        <>
          {status && !isDone && open.length > 1 && (
            <Button variant="danger" icon={Trash2} onClick={() => remove(status.id)}>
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
        <Field label={t("common.name")} htmlFor={ids.name} error={showError && invalid ? t("common.nameRequired") : undefined} errorId={ids.error}>
          <TextInput
            id={ids.name}
            name="name"
            value={name}
            autoFocus
            aria-invalid={showError && invalid}
            aria-describedby={showError && invalid ? ids.error : undefined}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        {isDone ? (
          <p className="text-sm text-ink-muted">{t("board.doneHint")}</p>
        ) : (
          places > 1 && (
            <Field label={t("board.position")} htmlFor={ids.position}>
              <Select id={ids.position} value={position} onChange={(e) => setPosition(Number(e.target.value))}>
                {Array.from({ length: places }, (_, i) => (
                  <option key={i} value={i}>
                    {i + 1}
                  </option>
                ))}
              </Select>
            </Field>
          )
        )}
      </div>
    </Dialog>
  );
}
