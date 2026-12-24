import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

export function PageHeader({ title, subtitle, actions }: PageHeaderProps) {
  return (
    <header className="mb-6">
      {/* The same height with and without buttons, so the title does not move between sections. */}
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="ui-page-title first-letter:uppercase">{title}</h1>
        {actions}
      </div>
      {subtitle && <p className="text-ink-muted tabular-nums">{subtitle}</p>}
    </header>
  );
}
