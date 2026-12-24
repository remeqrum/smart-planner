import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";

interface ToastOptions {
  message: string;
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
}

interface ToastApi {
  show(options: ToastOptions): void;
  /** "X deleted" with an Undo button that runs `restore`. */
  deleted(message: string, restore: () => Promise<void>): void;
}

const ToastContext = createContext<ToastApi | null>(null);

const DURATION_MS = 6000;

interface ToastState extends ToastOptions {
  key: number;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const counter = useRef(0);

  const dismiss = useCallback(() => {
    window.clearTimeout(timer.current);
    setToast(null);
  }, []);

  const show = useCallback(
    (options: ToastOptions) => {
      window.clearTimeout(timer.current);
      counter.current += 1;
      setToast({ ...options, key: counter.current });
      timer.current = window.setTimeout(() => setToast(null), DURATION_MS);
    },
    [],
  );

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const api = useMemo<ToastApi>(
    () => ({
      show,
      deleted: (message, restore) => show({ message, actionLabel: t("common.undo"), onAction: restore }),
    }),
    [show, t],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
        {toast && (
          <div key={toast.key} className="ui-toast pointer-events-auto flex items-center gap-3 py-2 pr-2 pl-4 text-sm">
            <span className="font-semibold">{toast.message}</span>
            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                className="ui-toast-action px-2.5 py-1"
                onClick={async () => {
                  const action = toast.onAction;
                  dismiss();
                  await action?.();
                }}
              >
                {toast.actionLabel}
              </button>
            )}
            <button type="button" aria-label={t("common.close")} className="ui-toast-action p-1" onClick={dismiss}>
              <X size={16} strokeWidth={2.6} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}
