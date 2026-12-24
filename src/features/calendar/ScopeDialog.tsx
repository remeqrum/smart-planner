import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import type { EditScope } from "../../data/eventsRepository";

interface ScopeDialogProps {
  action: "edit" | "delete";
  /** A new recurrence rule cannot apply to a single occurrence. */
  allowThis?: boolean;
  /** For workouts: a program has no "all", and the words are different. */
  texts?: { title: string; this: string; following: string };
  onSelect: (scope: EditScope) => void | Promise<void>;
  onClose: () => void;
}

/** Asks which occurrences of a recurring event an edit or deletion applies to. */
export function ScopeDialog({ action, allowThis = true, texts, onSelect, onClose }: ScopeDialogProps) {
  const { t } = useTranslation();
  const scopes: EditScope[] = texts ? ["this", "following"] : allowThis ? ["this", "following", "all"] : ["following", "all"];
  return (
    <Dialog title={texts?.title ?? t(`calendar.scope.${action}`)} width="sm" onClose={onClose} footer={<Button onClick={onClose}>{t("common.cancel")}</Button>}>
      <div className="grid gap-2.5 pt-1">
        {scopes.map((scope, i) => (
          <Button key={scope} variant={action === "delete" ? "danger" : "secondary"} autoFocus={i === 0} onClick={() => onSelect(scope)}>
            {(scope !== "all" && texts?.[scope]) || t(`calendar.scope.${scope}`)}
          </Button>
        ))}
      </div>
    </Dialog>
  );
}
