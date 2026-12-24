interface RankBarsProps {
  label: string;
  items: { id: string; name: string; color: string; value: number; text: string; hint?: string }[];
  /** Value of a full bar, the largest item by default. */
  max?: number;
}

/** Named values as horizontal bars, readable as a plain list too. */
export function RankBars({ label, items, max = Math.max(...items.map((i) => i.value)) }: RankBarsProps) {
  return (
    <ul aria-label={label} className="grid grid-cols-1 gap-3">
      {items.map((item) => (
        <li key={item.id} className="grid grid-cols-1 gap-1">
          <div className="flex items-baseline gap-3">
            <span className="min-w-0 flex-1 truncate font-bold">{item.name}</span>
            <span className="shrink-0 font-bold tabular-nums">{item.text}</span>
          </div>
          <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-surface-alt">
            <div className="h-full rounded-full" style={{ width: `${max > 0 ? (item.value / max) * 100 : 0}%`, minWidth: item.value > 0 ? 6 : 0, backgroundColor: item.color }} />
          </div>
          {item.hint && <span className="text-sm text-ink-muted tabular-nums">{item.hint}</span>}
        </li>
      ))}
    </ul>
  );
}
