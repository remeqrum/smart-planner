import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

export function PageHeader({ title, subtitle, actions }: PageHeaderProps) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[28px] leading-tight font-black text-balance first-letter:uppercase">{title}</h1>
        {subtitle && <p className="mt-1 text-ink-muted tabular-nums">{subtitle}</p>}
      </div>
      {actions}
    </header>
  );
}
