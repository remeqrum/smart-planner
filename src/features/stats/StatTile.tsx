import type { ReactNode } from "react";

/** One number with its name. Belongs into a <dl>. */
export function StatTile({ label, value, hint }: { label: string; value: string; hint?: ReactNode }) {
  return (
    <div className="ui-card flex flex-col px-4 py-3">
      <dt className="text-sm font-bold text-ink-muted">{label}</dt>
      <dd className="text-2xl font-extrabold">{value}</dd>
      {hint && <dd className="text-xs text-ink-muted">{hint}</dd>}
    </div>
  );
}
