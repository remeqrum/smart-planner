import { TriangleAlert } from "lucide-react";

interface RankBarsProps {
  label: string;
  /** `warn` marks an item that needs attention; its hint says why. */
  items: { id: string; name: string; color: string; value: number; text: string; hint?: string; warn?: boolean }[];
  /** Value of a full bar, the largest item by default. */
  max?: number;
  /** Two columns where there is room, for long lists. */
  columns?: boolean;
}

/** Named values as horizontal bars, readable as a plain list too. */
export function RankBars({ label, items, max = Math.max(...items.map((i) => i.value)), columns = false }: RankBarsProps) {
  return (
    <ul aria-label={label} className={`grid grid-cols-1 gap-3 ${columns ? "gap-x-8 lg:grid-cols-2" : ""}`}>
      {items.map((item) => (
        <li key={item.id} className="grid grid-cols-1 gap-1">
          <div className="flex items-baseline gap-3">
            <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
            <span className="shrink-0 font-semibold tabular-nums">{item.text}</span>
          </div>
          <div aria-hidden="true" className="ui-bar h-2.5 overflow-hidden rounded-full bg-surface-alt">
            <div className="h-full rounded-full" style={{ width: `${max > 0 ? (item.value / max) * 100 : 0}%`, minWidth: item.value > 0 ? 6 : 0, backgroundColor: item.color }} />
          </div>
          {item.hint && (
            <span className={`flex items-center gap-1.5 text-sm tabular-nums ${item.warn ? "font-semibold" : "text-ink-muted"}`}>
              {item.warn && <TriangleAlert size={14} strokeWidth={2.6} aria-hidden="true" className="text-danger" />}
              {item.hint}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
