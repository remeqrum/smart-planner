import { CartesianGrid, Line, LineChart as Lines, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import { useTranslation } from "react-i18next";
import { dateToJs } from "../../lib/time";
import { ticksAround } from "./axis";
import { AXIS_TEXT } from "./ColumnChart";

export interface TrendSeries {
  key: string;
  name: string;
  color: string;
  /** Single measured values are dots, what is computed from them is a line. */
  kind: "line" | "dots" | "dashes";
}

export interface TrendRow {
  date: string;
  values: Record<string, number | undefined>;
}

interface TrendChartProps {
  label: string;
  series: TrendSeries[];
  /** By date, the oldest first. */
  rows: TrendRow[];
  /** The days on the axis: charts with the same span can be compared one under the other. */
  span: { start: string; end: string };
  formatDate: (date: string) => string;
  formatShortDate: (date: Date) => string;
  format: (value: number) => string;
  formatTick: (value: number) => string;
}

/** Several lines over the same days, with a legend, a tooltip and the numbers as a table. */
export function TrendChart({ label, series, rows, span, formatDate, formatShortDate, format, formatTick }: TrendChartProps) {
  const { t } = useTranslation();
  const values = rows.flatMap((r) => series.flatMap((s) => r.values[s.key] ?? []));
  const ticks = ticksAround(Math.min(...values), Math.max(...values));
  const data = rows.map((r) => ({ ...r, at: dateToJs(r.date).getTime() }));

  const tooltip = ({ active, payload }: TooltipContentProps) => {
    const row = payload[0]?.payload as TrendRow | undefined;
    if (!active || !row) return null;
    return (
      <div className="ui-card grid gap-1 px-3 py-2 text-sm">
        <p className="text-ink-muted tabular-nums">{formatDate(row.date)}</p>
        {series.map((s) => {
          const value = row.values[s.key];
          return value === undefined ? null : (
            <p key={s.key} className="flex items-center gap-2">
              <Mark series={s} />
              <span className="flex-1 text-ink-muted">{s.name}</span>
              <span className="font-semibold tabular-nums">{format(value)}</span>
            </p>
          );
        })}
      </div>
    );
  };

  return (
    <figure aria-label={label} className="grid grid-cols-1 gap-3">
      <figcaption className="flex flex-wrap items-baseline gap-x-5 gap-y-1 text-sm">
        <b>{label}</b>
        {series.map((s) => (
          <span key={s.key} className="flex items-center gap-2">
            <Mark series={s} />
            {s.name}
          </span>
        ))}
      </figcaption>
      <div className="ui-chart h-52">
        <ResponsiveContainer width="100%" height="100%">
          <Lines data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} title={label}>
            <CartesianGrid vertical={false} stroke="var(--color-line-soft)" />
            <XAxis
              dataKey="at"
              type="number"
              scale="time"
              domain={[dateToJs(span.start).getTime(), dateToJs(span.end).getTime()]}
              tick={AXIS_TEXT}
              tickLine={false}
              axisLine={{ stroke: "var(--color-line)" }}
              minTickGap={32}
              tickFormatter={(at: number) => formatShortDate(new Date(at))}
            />
            <YAxis width={52} tick={AXIS_TEXT} tickLine={false} axisLine={false} ticks={ticks} domain={[ticks[0], ticks.at(-1)!]} tickFormatter={formatTick} />
            <Tooltip content={tooltip} cursor={{ stroke: "var(--color-line)", strokeWidth: 1 }} isAnimationActive={false} />
            {series.map((s) => (
              <Line
                key={s.key}
                dataKey={(row: TrendRow) => row.values[s.key]}
                name={s.name}
                // A target holds until the next one, it does not glide there.
                type={s.kind === "dashes" ? "stepAfter" : "linear"}
                stroke={s.color}
                strokeWidth={s.kind === "dots" ? 0 : 2}
                strokeDasharray={s.kind === "dashes" ? "6 5" : undefined}
                connectNulls
                dot={s.kind === "dots" ? { r: 3, fill: s.color, fillOpacity: 0.55, strokeWidth: 0 } : false}
                activeDot={{ r: 5, fill: s.color, stroke: "var(--color-surface)", strokeWidth: 2 }}
                isAnimationActive={false}
              />
            ))}
          </Lines>
        </ResponsiveContainer>
      </div>
      <details className="text-sm">
        <summary className="w-fit cursor-pointer rounded-control font-medium text-ink-muted">{t("stats.showTable")}</summary>
        <div className="mt-2 max-h-72 overflow-auto">
          <table className="w-full text-left tabular-nums">
            <thead>
              <tr className="border-b border-line">
                <th className="py-1 pr-4">{t("stats.when")}</th>
                {series.map((s) => (
                  <th key={s.key} className="py-1 pr-4 text-right">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((r) => (
                <tr key={r.date} className="border-b border-line-soft">
                  <th scope="row" className="py-1 pr-4 font-normal">
                    {formatDate(r.date)}
                  </th>
                  {series.map((s) => {
                    const value = r.values[s.key];
                    return (
                      <td key={s.key} className="py-1 pr-4 text-right">
                        {value === undefined ? "-" : format(value)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

/** Looks like the series does in the chart. */
function Mark({ series: { kind, color } }: { series: TrendSeries }) {
  return (
    <svg width="18" height="10" aria-hidden="true" className="shrink-0">
      {kind === "dots" ? <circle cx="9" cy="5" r="3.5" fill={color} fillOpacity="0.55" /> : <line x1="1" x2="17" y1="5" y2="5" stroke={color} strokeWidth="2.5" strokeDasharray={kind === "dashes" ? "5 3" : undefined} />}
    </svg>
  );
}
