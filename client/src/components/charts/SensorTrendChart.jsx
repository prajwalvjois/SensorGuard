import { useMemo } from 'react';
import {
  ComposedChart, Area, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { format } from 'date-fns';
import { useChartTheme } from '../../lib/theme';
import { withBaseline, mean } from '../../lib/analysis';
import { SENSORS, formatValue } from '../../lib/sensors';

function TrendTooltip({ active, payload, sensor, theme }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const meta = SENSORS[sensor];
  return (
    <div className="rounded-[3px] border border-line bg-raised px-2.5 py-2 text-xs shadow-lg min-w-[180px]">
      <div className="text-ink-2 font-mono mb-1.5">{format(row.t, 'yyyy-MM-dd HH:mm:ss')}</div>
      <div className="flex items-center justify-between gap-4">
        <span className="flex items-center gap-1.5 text-ink">
          <span className="w-3 h-1 rounded-sm" style={{ background: theme.series[sensor] }} />{meta.label}
        </span>
        <span className="font-mono text-ink">{formatValue(sensor, row.value, { withUnit: true })}</span>
      </div>
      {row.baseline != null && (
        <div className="flex items-center justify-between gap-4 mt-1">
          <span className="flex items-center gap-1.5 text-ink-2">
            <span className="w-3 border-t border-dashed" style={{ borderColor: theme.baseline }} />Baseline
          </span>
          <span className="font-mono text-ink-2">{formatValue(sensor, row.baseline, { withUnit: true })}</span>
        </div>
      )}
      {row.anomaly != null && (
        <div className="mt-1.5 pt-1.5 border-t border-line text-ink flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full" style={{ background: theme.status.critical }} />Flagged by detector
        </div>
      )}
    </div>
  );
}

function AnomalyDot({ cx, cy, payload, color, ring }) {
  if (payload?.anomaly == null || cx == null || cy == null) return null;
  return <circle cx={cx} cy={cy} r={4} fill={color} stroke={ring} strokeWidth={1.5} />;
}

/**
 * One sensor on its own axis, Grafana style: filled value line, dashed rolling
 * baseline, the quiet zone (baseline ± deadband) and flagged readings, with a
 * legend table underneath.
 */
export default function SensorTrendChart({ sensor, points, height = 220, compact = false, legend = true }) {
  const theme = useChartTheme();
  const data = useMemo(() => withBaseline(points || [], sensor), [points, sensor]);
  const color = theme.series[sensor];
  const meta = SENSORS[sensor];

  const stats = useMemo(() => {
    const v = data.map((d) => d.value);
    if (!v.length) return null;
    return { min: Math.min(...v), max: Math.max(...v), mean: mean(v), last: v[v.length - 1], base: data[data.length - 1].baseline };
  }, [data]);

  const domain = useMemo(() => {
    if (!data.length) return [0, 1];
    let lo = Infinity;
    let hi = -Infinity;
    for (const d of data) {
      lo = Math.min(lo, d.value);
      hi = Math.max(hi, d.value);
      if (d.zone && !compact) { lo = Math.min(lo, d.zone[0]); hi = Math.max(hi, d.zone[1]); }
    }
    if (meta.unit === 'ADC') { lo = Math.max(0, lo); hi = Math.min(4095, hi); }
    const pad = Math.max((hi - lo) * 0.08, meta.unit === 'ADC' ? 20 : 0.3);
    return [meta.unit === 'ADC' ? Math.max(0, lo - pad) : lo - pad, meta.unit === 'ADC' ? Math.min(4095, hi + pad) : hi + pad];
  }, [data, compact, meta.unit]);

  const gradId = `fill-${sensor}-${theme.mode}`;

  return (
    <div className="w-full h-full flex flex-col">
      <div style={{ height }} className="w-full shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={compact ? { top: 2, right: 0, bottom: 0, left: 0 } : { top: 6, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.22} />
                <stop offset="100%" stopColor={color} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            {!compact && <CartesianGrid stroke={theme.grid} />}
            <XAxis
              dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} hide={compact}
              tickFormatter={(t) => format(t, 'HH:mm:ss')} tick={{ fill: theme.tick, fontSize: 11 }}
              tickLine={false} axisLine={{ stroke: theme.axis }} minTickGap={56}
            />
            <YAxis
              domain={domain} hide={compact} width={meta.unit === 'ADC' ? 44 : 58}
              tick={{ fill: theme.tick, fontSize: 11 }} tickLine={false} axisLine={false}
              tickFormatter={(v) => `${meta.decimals ? v.toFixed(1) : Math.round(v)}${meta.unit === 'ADC' ? '' : ` ${meta.unit}`}`}
              allowDataOverflow
            />
            <Tooltip content={<TrendTooltip sensor={sensor} theme={theme} />} cursor={{ stroke: theme.tick, strokeDasharray: '3 3' }} isAnimationActive={false} />
            {!compact && (
              <Area dataKey="zone" stroke="none" fill={theme.zone} fillOpacity={1} isAnimationActive={false} activeDot={false} connectNulls />
            )}
            <Area
              dataKey="value" stroke={color} strokeWidth={compact ? 1.25 : 1.5} fill={`url(#${gradId})`}
              dot={false} activeDot={compact ? false : { r: 3.5, fill: color, stroke: theme.surface, strokeWidth: 1.5 }}
              isAnimationActive={false} baseValue="dataMin"
            />
            {!compact && (
              <Line dataKey="baseline" stroke={theme.baseline} strokeWidth={1} strokeDasharray="4 3" dot={false} activeDot={false} isAnimationActive={false} connectNulls />
            )}
            <Line dataKey="anomaly" stroke="none" dot={<AnomalyDot color={theme.status.critical} ring={theme.surface} />} activeDot={false} isAnimationActive={false} legendType="none" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {legend && !compact && stats && (
        <table className="legend-table mt-1">
          <thead>
            <tr><th /><th>Min</th><th>Max</th><th>Mean</th><th>Current</th></tr>
          </thead>
          <tbody>
            <tr>
              <td><span className="inline-flex items-center gap-1.5"><span className="w-3.5 h-1 rounded-sm" style={{ background: color }} />{meta.label}</span></td>
              <td>{formatValue(sensor, stats.min, { withUnit: true })}</td>
              <td>{formatValue(sensor, stats.max, { withUnit: true })}</td>
              <td>{formatValue(sensor, stats.mean, { withUnit: true })}</td>
              <td className="!text-ink">{formatValue(sensor, stats.last, { withUnit: true })}</td>
            </tr>
            <tr>
              <td><span className="inline-flex items-center gap-1.5 text-ink-2"><span className="w-3.5 border-t border-dashed" style={{ borderColor: theme.baseline }} />Baseline · zone ±{meta.deadband}</span></td>
              <td /><td /><td />
              <td>{formatValue(sensor, stats.base, { withUnit: true })}</td>
            </tr>
          </tbody>
        </table>
      )}
    </div>
  );
}
