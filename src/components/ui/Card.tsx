import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { IconTile } from "./IconTile";

interface CardProps {
  title?: string;
  icon?: LucideIcon;
  color?: string;
  className?: string;
  children: ReactNode;
}

export function Card({ title, icon, color, className = "", children }: CardProps) {
  return (
    <section className={`ui-card p-5 ${className}`}>
      {title && (
        <h2 className="ui-heading mb-3 flex items-center gap-2.5 text-base">
          {icon && color && <IconTile icon={icon} color={color} size="sm" />}
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}
