import type { ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { shortDate } from '../lib/dates';

// Chart palette tuned to the product's design system (muted, colorblind-safe pairs).
export const CHART_COLORS = ['#3F6386', '#78947E', '#B7893A', '#8A6F9E', '#C27A72', '#5E8C99', '#24364B', '#A3A86B'];

const GRID = 'var(--c-chart-grid)';
const AXIS = { stroke: 'var(--c-border-strong)', tickLine: false, axisLine: false } as const;

export interface SeriesDef {
  key: string;
  label: string;
  color?: string;
  dashed?: boolean;
}

export interface RefLine {
  y: number;
  label: string;
  color?: string;
}

/**
 * A line chart for values over dates. `data` rows must have a `date` (YYYY-MM-DD)
 * key plus one numeric key per series. Pass `width` for fixed-size print output.
 */
export function TrendChart({
  data,
  series,
  height = 240,
  width,
  yLabel,
  refLines = [],
  yDomain,
  unit,
  animate = true,
}: {
  data: Record<string, unknown>[];
  series: SeriesDef[];
  height?: number;
  width?: number;
  yLabel?: string;
  refLines?: RefLine[];
  yDomain?: [number | 'auto', number | 'auto'];
  unit?: string;
  animate?: boolean;
}) {
  const chart = (
    <LineChart data={data} width={width} height={width ? height : undefined} margin={{ top: 10, right: 16, bottom: 4, left: -8 }}>
      <CartesianGrid stroke={GRID} vertical={false} />
      <XAxis dataKey="date" tickFormatter={(d: string) => shortDate(d)} {...AXIS} tickMargin={8} minTickGap={16} />
      <YAxis
        {...AXIS}
        domain={yDomain ?? ['auto', 'auto']}
        width={52}
        label={yLabel ? { value: yLabel, angle: -90, position: 'insideLeft', offset: 18, style: { fontSize: 11, fill: 'var(--c-muted)' } } : undefined}
      />
      <Tooltip
        labelFormatter={(d) => shortDate(String(d))}
        formatter={(v, name) => [`${v}${unit ? ` ${unit}` : ''}`, name]}
        contentStyle={{ color: 'var(--c-text)' }}
      />
      {series.length > 1 && <Legend iconType="plainline" wrapperStyle={{ paddingTop: 6 }} />}
      {refLines.map((r) => (
        <ReferenceLine
          key={r.label + r.y}
          y={r.y}
          stroke={r.color ?? '#B7893A'}
          strokeDasharray="5 4"
          ifOverflow="extendDomain"
          label={{ value: r.label, position: 'insideTopRight', fontSize: 11, fill: r.color ?? '#85611F' }}
        />
      ))}
      {series.map((s, i) => (
        <Line
          key={s.key}
          type="monotone"
          dataKey={s.key}
          name={s.label}
          stroke={s.color ?? CHART_COLORS[i % CHART_COLORS.length]}
          strokeWidth={2}
          strokeDasharray={s.dashed ? '5 4' : undefined}
          dot={{ r: 3.5, strokeWidth: 0, fill: s.color ?? CHART_COLORS[i % CHART_COLORS.length] }}
          activeDot={{ r: 5 }}
          connectNulls
          isAnimationActive={animate}
        />
      ))}
    </LineChart>
  );
  if (width) return chart;
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        {chart}
      </ResponsiveContainer>
    </div>
  );
}

export function SimpleBarChart({
  data,
  xKey,
  series,
  height = 220,
  width,
  stacked,
  xFormatter,
  animate = true,
  layout = 'horizontal',
  yWidth,
}: {
  data: Record<string, unknown>[];
  xKey: string;
  series: SeriesDef[];
  height?: number;
  width?: number;
  stacked?: boolean;
  xFormatter?: (v: string) => string;
  animate?: boolean;
  layout?: 'horizontal' | 'vertical';
  yWidth?: number;
}) {
  const vertical = layout === 'vertical';
  const chart = (
    <BarChart
      data={data}
      width={width}
      height={width ? height : undefined}
      layout={layout}
      margin={{ top: 8, right: 12, bottom: 4, left: vertical ? 4 : -12 }}
      barCategoryGap={vertical ? 6 : '22%'}
    >
      <CartesianGrid stroke={GRID} vertical={vertical} horizontal={!vertical} />
      {vertical ? (
        <>
          <XAxis type="number" {...AXIS} allowDecimals={false} />
          <YAxis type="category" dataKey={xKey} {...AXIS} width={yWidth ?? 120} tickFormatter={xFormatter} />
        </>
      ) : (
        <>
          <XAxis dataKey={xKey} {...AXIS} tickFormatter={xFormatter} tickMargin={8} minTickGap={8} />
          <YAxis {...AXIS} allowDecimals={false} width={44} />
        </>
      )}
      <Tooltip cursor={{ fill: 'var(--c-surface-3)' }} labelFormatter={(l) => (xFormatter ? xFormatter(String(l)) : String(l))} contentStyle={{ color: 'var(--c-text)' }} />
      {series.length > 1 && <Legend iconType="square" wrapperStyle={{ paddingTop: 6 }} />}
      {series.map((s, i) => (
        <Bar
          key={s.key}
          dataKey={s.key}
          name={s.label}
          stackId={stacked ? 'a' : undefined}
          fill={s.color ?? CHART_COLORS[i % CHART_COLORS.length]}
          radius={stacked ? 0 : vertical ? [0, 3, 3, 0] : [3, 3, 0, 0]}
          maxBarSize={vertical ? 18 : 36}
          isAnimationActive={animate}
        />
      ))}
    </BarChart>
  );
  if (width) return chart;
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        {chart}
      </ResponsiveContainer>
    </div>
  );
}

export function ChartEmpty({ children, height = 200 }: { children: ReactNode; height?: number }) {
  return (
    <div style={{ height }} className="flex items-center justify-center rounded-md border border-dashed border-line-strong px-6 text-center text-[13px] text-muted">
      {children}
    </div>
  );
}
