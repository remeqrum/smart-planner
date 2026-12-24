import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

interface FieldProps {
  label: string;
  htmlFor?: string;
  error?: string;
  errorId?: string;
  className?: string;
  children: ReactNode;
}

/** Label above a control, with an optional inline error. */
export function Field({ label, htmlFor, error, errorId, className = "", children }: FieldProps) {
  return (
    <div className={`grid content-start gap-1.5 ${className}`}>
      <label htmlFor={htmlFor} className="text-sm font-semibold">
        {label}
      </label>
      {children}
      {error && (
        <p id={errorId} className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function TextInput({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input autoComplete="off" className={`ui-input min-h-10 w-full px-3 py-1 ${className}`} {...props} />;
}

export function TextArea({ className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`ui-input w-full resize-y px-3 py-2 ${className}`} rows={3} {...props} />;
}

export function Select({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`ui-input min-h-10 cursor-pointer px-3 py-1 ${className}`} {...props} />;
}
