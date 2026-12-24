import type { ReactNode } from "react";

/** Numbers side by side. Their parts share rows, so the values stay in line when a name wraps. */
export function StatList({ columns = 4, children }: { columns?: 4 | 5; children: ReactNode }) {
  return <dl className={`-my-2 grid grid-cols-2 gap-x-6 ${columns === 5 ? "xl:grid-cols-5" : "xl:grid-cols-4"}`}>{children}</dl>;
}

/** One number with its name. Belongs into a StatList. */
export function StatTile({ label, value, hint }: { label: string; value: string; hint?: ReactNode }) {
  return (
    <div className="row-span-3 grid grid-rows-subgrid py-2">
      <dt className="self-end text-sm text-ink-muted">{label}</dt>
      <dd className="ui-number text-2xl font-extrabold">{value}</dd>
      {hint && <dd className="text-xs text-ink-muted">{hint}</dd>}
    </div>
  );
}
