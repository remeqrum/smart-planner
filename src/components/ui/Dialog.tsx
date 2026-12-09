import { useId, useLayoutEffect, useRef, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { IconButton } from "./Button";

interface DialogProps {
  title: string;
  onClose: () => void;
  /** When set, the body is a form and Enter in a field submits it. */
  onSubmit?: () => void;
  footer?: ReactNode;
  width?: "sm" | "md" | "lg";
  children: ReactNode;
}

const WIDTHS = { sm: "w-[min(420px,calc(100vw-2rem))]", md: "w-[min(560px,calc(100vw-2rem))]", lg: "w-[min(680px,calc(100vw-2rem))]" };

/**
 * Modal dialog on the native <dialog> element (focus trap, Esc and top layer for free).
 * It is open while mounted: render it conditionally and close it by unmounting in onClose.
 */
export function Dialog({ title, onClose, onSubmit, footer, width = "md", children }: DialogProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const pressedOnBackdrop = useRef(false);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  // Dialogs can open from inside another dialog's form: keep events from reaching the outer one.
  const submit = (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onSubmit?.();
  };

  const body = (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-5">{children}</div>
      {footer && <div className="flex flex-wrap items-center gap-2 border-t border-line-soft px-6 py-4">{footer}</div>}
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
        onClose();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      // Close on a click that starts and ends on the backdrop (not on a text selection drag).
      onMouseDown={(e) => {
        e.stopPropagation();
        pressedOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (pressedOnBackdrop.current && e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[calc(100vh-4rem)] flex-col">
        <div className="flex items-center justify-between gap-4 px-6 pt-5 pb-4">
          <h2 id={titleId} className="ui-heading text-lg">
            {title}
          </h2>
          <IconButton icon={X} label={t("common.close")} onClick={onClose} />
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
