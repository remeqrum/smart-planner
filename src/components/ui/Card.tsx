import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { IconTile } from "./IconTile";

interface CardProps {
  title?: string;
  icon?: LucideIcon;
  color?: string;
  /** Small control on the right of the title, e.g. an add button. */
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Card({ title, icon, color, action, className = "", children }: CardProps) {
  return (
    <section className={`ui-card p-5 ${className}`}>
      {title && (
        <div className="ui-card-head mb-3 flex min-h-9 items-center justify-between gap-2">
          <h2 className="ui-heading flex items-center gap-2.5 text-base">
            {icon && color && <IconTile icon={icon} color={color} size="sm" />}
            {title}
          </h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
