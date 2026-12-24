import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import { useTranslation } from "react-i18next";

export interface ChartSeries {
  key: string;
  name: string;
  /** CSS color. */
  color: string;
}

export interface ChartRow {
  /** Under the column. */
  label: string;
  /** In the tooltip and the table. */
  title: string;
  values: Record<string, number>;
}

interface ColumnChartProps {
  label: string;
  series: ChartSeries[];
  rows: ChartRow[];
  /** Value with its unit. */
  format: (value: number) => string;
  /** Value on the axis. */
  formatTick?: (value: number) => string;
  /** Distance the axis marks may be apart at least, in the unit of the values. */
  minStep?: number;
}

const TICKS = 4;
const AXIS_TEXT = { fill: "var(--color-ink-muted)", fontSize: 12 };

/** Round marks for the axis: 1, 2 or 5 times a power of ten, in steps of `minStep`. */
function axisTicks(max: number, minStep: number): number[] {
  const rough = Math.max(max / minStep / TICKS, 1);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * power).find((s) => s >= rough)! * minStep;
  const count = Math.max(1, Math.ceil(max / step));
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}

/** Stacked columns over time, with a legend, a tooltip and the same numbers as a table. */
export function ColumnChart({ label, series, rows, format, formatTick = String, minStep = 1 }: ColumnChartProps) {
  const { t } = useTranslation();
  const total = (row: ChartRow) => series.reduce((sum, s) => sum + row.values[s.key], 0);
  const ticks = axisTicks(Math.max(...rows.map(total)), minStep);

  const tooltip = ({ active, payload }: TooltipContentProps) => {
    const row = payload[0]?.payload as ChartRow | undefined;
    if (!active || !row) return null;
    return (
      <div className="ui-card grid gap-1 px-3 py-2 text-sm">
        <p className="font-bold">{row.title}</p>
        {series.map((s) => (
          <p key={s.key} className="flex items-center gap-2">
            <Swatch color={s.color} />
            <span className="flex-1 text-ink-muted">{s.name}</span>
            <span className="font-bold tabular-nums">{format(row.values[s.key])}</span>
          </p>
        ))}
      </div>
    );
  };

  return (
    <figure aria-label={label} className="grid grid-cols-1 gap-3">
      <figcaption className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {series.map((s) => (
          <span key={s.key} className="flex items-center gap-2">
            <Swatch color={s.color} />
            {s.name}
          </span>
        ))}
      </figcaption>
      <div className="ui-chart h-60">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} title={label}>
            <CartesianGrid vertical={false} stroke="var(--color-line-soft)" />
            <XAxis dataKey="label" tick={AXIS_TEXT} tickLine={false} axisLine={{ stroke: "var(--color-line)" }} minTickGap={6} />
            <YAxis width={44} tick={AXIS_TEXT} tickLine={false} axisLine={false} ticks={ticks} domain={[0, ticks.at(-1)!]} tickFormatter={formatTick} />
            <Tooltip content={tooltip} cursor={{ fill: "var(--color-surface-alt)", stroke: "none" }} isAnimationActive={false} />
            {series.map((s) => (
              // The outline in the color of the card leaves a gap between the parts of a column.
              <Bar key={s.key} dataKey={(row: ChartRow) => row.values[s.key]} name={s.name} stackId="all" fill={s.color} stroke="var(--color-surface)" strokeWidth={1} maxBarSize={24} radius={3} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="text-sm">
        <summary className="w-fit cursor-pointer rounded-control font-bold text-ink-muted">{t("stats.showTable")}</summary>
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
                <th className="py-1 pr-2 text-right">{t("stats.total")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.title} className="border-b border-line-soft">
                  <th scope="row" className="py-1 pr-4 font-normal">
                    {row.title}
                  </th>
                  {series.map((s) => (
                    <td key={s.key} className="py-1 pr-4 text-right">
                      {format(row.values[s.key])}
                    </td>
                  ))}
                  <td className="py-1 pr-2 text-right font-bold">{format(total(row))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

function Swatch({ color }: { color: string }) {
  return <span aria-hidden="true" className="size-3 shrink-0 rounded-[3px]" style={{ backgroundColor: color }} />;
}
