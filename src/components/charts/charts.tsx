"use client";

/**
 * Chart components (Recharts). Conventions from the dataviz method:
 * one y-axis, thin marks with 4px rounded data-ends, 2px lines with >=8px
 * markers, recessive grid/axes, hover tooltips, legend only for >=2 series,
 * and a table view for every chart. Colours: validated reference palette;
 * sentiment uses the blue<->red diverging pair with a gray neutral midpoint.
 */
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export const COLORS = {
  series: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac"],
  positive: "#257de0",
  mixed: "#f2a600",
  neutral: "#a3a3a3",
  negative: "#ec4647",
  grid: "#e7e7e7",
  axis: "#c2c2c2",
  ink2: "#666666",
};

const axisProps = { stroke: COLORS.axis, tick: { fill: COLORS.ink2, fontSize: 12 }, tickLine: false } as const;

function TooltipBox({ active, payload, label, suffix }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string; suffix?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-sm">
      <p className="mb-1 font-medium">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 tabular-nums">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          <span className="text-muted-foreground">{p.name}</span>
          <span className="ml-auto font-medium">{p.value ?? "—"}{suffix ?? ""}</span>
        </p>
      ))}
    </div>
  );
}

function TableView({ columns, rows }: { columns: string[]; rows: (string | number | null)[][] }) {
  return (
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer text-muted-foreground hover:text-foreground">View as table</summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full tabular-nums">
          <thead>
            <tr className="border-b text-left text-muted-foreground">{columns.map((c) => <th key={c} className="py-1 pr-3 font-medium">{c}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-b last:border-0">{r.map((v, j) => <td key={j} className="py-1 pr-3">{v ?? "—"}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function VolumeChart({ data }: { data: { label: string; reviews: number }[] }) {
  return (
    <div>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barCategoryGap="30%">
            <CartesianGrid vertical={false} stroke={COLORS.grid} />
            <XAxis dataKey="label" {...axisProps} />
            <YAxis allowDecimals={false} {...axisProps} axisLine={false} />
            <Tooltip cursor={{ fill: "rgba(0,0,0,0.04)" }} content={<TooltipBox />} />
            <Bar dataKey="reviews" name="Reviews" fill={COLORS.series[0]} radius={[4, 4, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <TableView columns={["Period", "Reviews"]} rows={data.map((d) => [d.label, d.reviews])} />
    </div>
  );
}

export function SentimentStackChart({ data }: { data: { label: string; positive: number; mixed: number; neutral: number; negative: number }[] }) {
  const series = [
    { key: "positive", name: "Positive", color: COLORS.positive },
    { key: "mixed", name: "Mixed", color: COLORS.mixed },
    { key: "neutral", name: "Neutral", color: COLORS.neutral },
    { key: "negative", name: "Negative", color: COLORS.negative },
  ] as const;
  return (
    <div>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barCategoryGap="30%">
            <CartesianGrid vertical={false} stroke={COLORS.grid} />
            <XAxis dataKey="label" {...axisProps} />
            <YAxis allowDecimals={false} {...axisProps} axisLine={false} />
            <Tooltip cursor={{ fill: "rgba(0,0,0,0.04)" }} content={<TooltipBox />} />
            <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: COLORS.ink2 }} />
            {series.map((s, i) => (
              <Bar key={s.key} dataKey={s.key} name={s.name} stackId="s" fill={s.color} stroke="#ffffff" strokeWidth={2} maxBarSize={28} radius={i === series.length - 1 ? [4, 4, 0, 0] : 0} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <TableView columns={["Period", "Positive", "Mixed", "Neutral", "Negative"]} rows={data.map((d) => [d.label, d.positive, d.mixed, d.neutral, d.negative])} />
    </div>
  );
}

export function RatingTrendChart({ data, minSample }: { data: { label: string; avg: number | null; rated: number }[]; minSample: number }) {
  return (
    <div>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={COLORS.grid} />
            <XAxis dataKey="label" {...axisProps} />
            <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} {...axisProps} axisLine={false} />
            <Tooltip content={<TooltipBox suffix=" ★" />} />
            <Line type="monotone" dataKey="avg" name="Average rating" stroke={COLORS.series[0]} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, stroke: "#fff", fill: COLORS.series[0] }} activeDot={{ r: 5 }} connectNulls={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Months with fewer than {minSample} ratings are left blank.</p>
      <TableView columns={["Month", "Average", "Ratings"]} rows={data.map((d) => [d.label, d.avg, d.rated])} />
    </div>
  );
}

export function ScoreTrendChart({ data, series }: { data: Record<string, string | number | null>[]; series: { key: string; name: string }[] }) {
  return (
    <div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={COLORS.grid} />
            <XAxis dataKey="label" {...axisProps} />
            <YAxis domain={[0, 100]} {...axisProps} axisLine={false} />
            <Tooltip content={<TooltipBox />} />
            {series.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: COLORS.ink2 }} />}
            {series.map((s, i) => (
              <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={COLORS.series[i % COLORS.series.length]} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, stroke: "#fff", fill: COLORS.series[i % COLORS.series.length] }} connectNulls={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <TableView columns={["Month", ...series.map((s) => s.name)]} rows={data.map((d) => [String(d.label), ...series.map((s) => (d[s.key] as number | null) ?? null)])} />
    </div>
  );
}
