import type { ButtonHTMLAttributes } from "react";
import type { LucideIcon } from "lucide-react";

const VARIANTS = {
  primary: "ui-button-primary",
  secondary: "ui-button-secondary",
  ghost: "ui-button-ghost",
  danger: "ui-button-danger",
} as const;

const SIZES = {
  sm: { box: "min-h-9 gap-1.5 px-3 py-1 text-sm", icon: 16 },
  md: { box: "min-h-10 gap-2 px-4 py-1", icon: 18 },
} as const;

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  icon?: LucideIcon;
}

export function Button({ variant = "secondary", size = "md", icon: Icon, className = "", children, type = "button", ...rest }: ButtonProps) {
  const s = SIZES[size];
  return (
    <button type={type} className={`${VARIANTS[variant]} inline-flex items-center justify-center ${s.box} ${className}`} {...rest}>
      {Icon && <Icon size={s.icon} strokeWidth={2.4} aria-hidden="true" />}
      {children}
    </button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon;
  /** Required: icon-only buttons need an accessible name. */
  label: string;
  size?: number;
}

export function IconButton({ icon: Icon, label, size = 18, className = "", type = "button", ...rest }: IconButtonProps) {
  return (
    <button type={type} aria-label={label} title={label} className={`ui-button-ghost grid place-items-center p-1.5 ${className}`} {...rest}>
      <Icon size={size} strokeWidth={2.4} aria-hidden="true" />
    </button>
  );
}
