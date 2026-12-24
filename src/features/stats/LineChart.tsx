import { CartesianGrid, Line, LineChart as Lines, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import { useTranslation } from "react-i18next";
import { dateToJs } from "../../lib/time";
import { ticksAround } from "./axis";
import { AXIS_TEXT } from "./ColumnChart";

export interface LinePoint {
  id: string;
  date: string;
  value: number;
}

interface LineChartProps {
  label: string;
  /** By date, the oldest first. */
  points: LinePoint[];
  color: string;
  /** Date for the tooltip and the table. */
  formatDate: (date: string) => string;
  /** Date under the axis. */
  formatShortDate: (date: Date) => string;
  /** Value with its unit. */
  format: (value: number) => string;
  /** Value on the axis. */
  formatTick: (value: number) => string;
  /** The values are seconds: the axis goes in minutes and hours. */
  seconds?: boolean;
}

/** One value over time, with a tooltip and the same numbers as a table. */
export function LineChart({ label, points, color, formatDate, formatShortDate, format, formatTick, seconds }: LineChartProps) {
  const { t } = useTranslation();
  const values = points.map((p) => p.value);
  const ticks = ticksAround(Math.min(...values), Math.max(...values), seconds);
  // Real distances between the days, not one step per point.
  const rows = points.map((p) => ({ ...p, at: dateToJs(p.date).getTime() }));

  const tooltip = ({ active, payload }: TooltipContentProps) => {
    const point = payload[0]?.payload as LinePoint | undefined;
    if (!active || !point) return null;
    return (
      <div className="ui-card px-3 py-2 text-sm">
        <p className="text-ink-muted tabular-nums">{formatDate(point.date)}</p>
        <p className="font-semibold tabular-nums">{format(point.value)}</p>
      </div>
    );
  };

  return (
    <figure aria-label={label} className="grid grid-cols-1 gap-3">
      <div className="ui-chart h-60">
        <ResponsiveContainer width="100%" height="100%">
          <Lines data={rows} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} title={label}>
            <CartesianGrid vertical={false} stroke="var(--color-line-soft)" />
            <XAxis
              dataKey="at"
              type="number"
              scale="time"
              domain={rows.length > 1 ? ["dataMin", "dataMax"] : [rows[0].at - 1, rows[0].at + 1]}
              ticks={rows.length > 1 ? undefined : [rows[0].at]}
              tick={AXIS_TEXT}
              tickLine={false}
              axisLine={{ stroke: "var(--color-line)" }}
              minTickGap={32}
              tickFormatter={(at: number) => formatShortDate(new Date(at))}
            />
            <YAxis width={52} tick={AXIS_TEXT} tickLine={false} axisLine={false} ticks={ticks} domain={[ticks[0], ticks.at(-1)!]} tickFormatter={formatTick} />
            <Tooltip content={tooltip} cursor={{ stroke: "var(--color-line)", strokeWidth: 1 }} isAnimationActive={false} />
            <Line dataKey="value" name={label} stroke={color} strokeWidth={2} dot={rows.length <= 40 ? { r: 4, fill: color, stroke: "var(--color-surface)", strokeWidth: 2 } : false} activeDot={{ r: 5, fill: color, stroke: "var(--color-surface)", strokeWidth: 2 }} isAnimationActive={false} />
          </Lines>
        </ResponsiveContainer>
      </div>
      <details className="text-sm">
        <summary className="w-fit cursor-pointer rounded-control font-medium text-ink-muted">{t("stats.showTable")}</summary>
        <div className="mt-2 max-h-72 overflow-auto">
          <table className="w-full max-w-md text-left tabular-nums">
            <thead>
              <tr className="border-b border-line">
                <th className="py-1 pr-4">{t("stats.when")}</th>
                <th className="py-1 pr-2 text-right">{label}</th>
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={p.id} className="border-b border-line-soft">
                  <th scope="row" className="py-1 pr-4 font-normal">
                    {formatDate(p.date)}
                  </th>
                  <td className="py-1 pr-2 text-right">{format(p.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
