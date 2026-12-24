import { useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, IconButton } from "./Button";

interface DialogProps {
  title: string;
  onClose: () => void;
  /** When set, the body is a form and Enter in a field submits it. */
  onSubmit?: () => void | Promise<void>;
  /** There are unsaved changes: Esc, the close button and backdrop clicks ask before discarding them. */
  dirty?: boolean;
  footer?: ReactNode;
  width?: "sm" | "md" | "lg" | "xl";
  children: ReactNode;
}

const WIDTHS = { sm: "w-[min(420px,calc(100vw-2rem))]", md: "w-[min(560px,calc(100vw-2rem))]", lg: "w-[min(680px,calc(100vw-2rem))]", xl: "w-[min(860px,calc(100vw-2rem))]" };

/**
 * Modal dialog on the native <dialog> element (focus trap, Esc and top layer for free).
 * It is open while mounted: render it conditionally and close it by unmounting in onClose.
 */
export function Dialog({ title, onClose, onSubmit, dirty = false, footer, width = "md", children }: DialogProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const pressedOnBackdrop = useRef(false);
  const titleId = useId();
  const submitting = useRef(false);
  const [failed, setFailed] = useState<"save" | "fields" | null>(null);
  const [confirming, setConfirming] = useState(false);
  // autoFocus does nothing in a closed dialog, so the content is added once it is open (before the first paint).
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    setOpen(true);
  }, []);

  // Dialogs can open from inside another dialog's form: keep events from reaching the outer one.
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // A second click while saving must not save twice.
    if (submitting.current) return;
    // Fields with a text that is not a number, see ParsedInput.
    const wrong = ref.current?.querySelector<HTMLElement>("[data-wrong]");
    if (wrong) {
      setFailed("fields");
      wrong.focus();
      return;
    }
    submitting.current = true;
    setFailed(null);
    try {
      await onSubmit?.();
    } catch (error) {
      console.error(error);
      setFailed("save");
    } finally {
      submitting.current = false;
    }
  };

  const requestClose = () => {
    if (dirty) setConfirming(true);
    else onClose();
  };

  const discardPrompt = (
    <>
      <p role="alert" className="min-w-0 flex-1 text-sm font-semibold">
        {t("common.unsavedChanges")}
      </p>
      <Button variant="danger" onClick={onClose}>
        {t("common.discard")}
      </Button>
      <Button variant="primary" autoFocus onClick={() => setConfirming(false)}>
        {t("common.keepEditing")}
      </Button>
    </>
  );

  const body = (
    <>
      {/* The top padding leaves room for the focus ring of the first field. */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-1.5 pb-5">{open && children}</div>
      {failed && (
        <p role="alert" className="px-6 pb-3 text-sm font-semibold text-danger">
          {t(failed === "save" ? "common.saveFailed" : "common.wrongFields")}
        </p>
      )}
      {(footer || confirming) && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line-soft px-6 py-4">{confirming ? discardPrompt : open && footer}</div>
      )}
    </>
  );

  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={`ui-dialog ${WIDTHS[width]}`}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        requestClose();
      }}
      // Browsers let a repeated Esc skip the cancelable event, so Esc is handled here.
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key !== "Escape" || e.nativeEvent.isComposing) return;
        e.preventDefault();
        if (confirming) setConfirming(false);
        else requestClose();
      }}
      // Close on a click that starts and ends on the backdrop (not on a text selection drag).
      onMouseDown={(e) => {
        e.stopPropagation();
        pressedOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (pressedOnBackdrop.current && e.target === e.currentTarget) requestClose();
      }}
    >
      <div className="flex max-h-[calc(100vh-4rem)] flex-col">
        <div className="ui-dialog-head flex items-center justify-between gap-4 px-6 pt-5 pb-2.5">
          <h2 id={titleId} className="ui-heading text-lg">
            {title}
          </h2>
          <IconButton icon={X} label={t("common.close")} onClick={requestClose} />
        </div>
        {onSubmit ? (
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col" noValidate>
            {body}
          </form>
        ) : (
          body
        )}
      </div>
    </dialog>,
    document.body,
  );
}
