import { useMemo } from 'react';
import {
  ComposedChart, Area, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { format } from 'date-fns';
import { useChartTheme } from '../../lib/theme';
import { withBaseline } from '../../lib/analysis';
import { SENSORS, formatValue } from '../../lib/sensors';

function TrendTooltip({ active, payload, sensor, theme }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const meta = SENSORS[sensor];
  return (
    <div className="rounded-md border border-line bg-raised px-3 py-2 text-xs shadow-pop min-w-[170px]">
      <div className="text-ink-3 font-mono mb-1.5">{format(row.t, 'HH:mm:ss')}</div>
      <div className="flex items-center justify-between gap-4">
        <span className="flex items-center gap-1.5 text-ink-2">
          <span className="w-2.5 h-0.5 rounded" style={{ background: theme.series[sensor] }} />
          {meta.label}
        </span>
        <span className="font-mono text-ink">{formatValue(sensor, row.value, { withUnit: true })}</span>
      </div>
      {row.baseline != null && (
        <div className="flex items-center justify-between gap-4 mt-1">
          <span className="flex items-center gap-1.5 text-ink-2">
            <span className="w-2.5 border-t border-dashed" style={{ borderColor: theme.baseline }} />
            Baseline
          </span>
          <span className="font-mono text-ink">{formatValue(sensor, row.baseline, { withUnit: true })}</span>
        </div>
      )}
      {row.anomaly != null && (
        <div className="mt-1.5 pt-1.5 border-t border-line-soft text-ink flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full" style={{ background: theme.status.critical }} />
          Flagged by detector
        </div>
      )}
    </div>
  );
}

function AnomalyDot({ cx, cy, payload, color, ring }) {
  if (payload?.anomaly == null || cx == null || cy == null) return null;
  return <circle cx={cx} cy={cy} r={4.5} fill={color} stroke={ring} strokeWidth={2} />;
}

/**
 * One sensor on its own axis: value line, dashed rolling baseline, the shaded
 * quiet zone (baseline ± deadband) and markers where the backend flagged an anomaly.
 */
export default function SensorTrendChart({ sensor, points, height = 220, compact = false, showZone = true }) {
  const theme = useChartTheme();
  const data = useMemo(() => withBaseline(points || [], sensor), [points, sensor]);
  const color = theme.series[sensor];
  const meta = SENSORS[sensor];

  const domain = useMemo(() => {
    if (!data.length) return [0, 1];
    let lo = Infinity;
    let hi = -Infinity;
    for (const d of data) {
      lo = Math.min(lo, d.value);
      hi = Math.max(hi, d.value);
      if (showZone && d.zone && !compact) {
        lo = Math.min(lo, d.zone[0]);
        hi = Math.max(hi, d.zone[1]);
      }
    }
    if (meta.unit === 'ADC') {
      lo = Math.max(0, lo);
      hi = Math.min(4095, hi);
    }
    const pad = Math.max((hi - lo) * 0.12, meta.unit === 'ADC' ? 20 : 0.3);
    const floor = meta.unit === 'ADC' ? Math.max(0, lo - pad) : lo - pad;
    const ceil = meta.unit === 'ADC' ? Math.min(4095, hi + pad) : hi + pad;
    return [floor, ceil];
  }, [data, compact, showZone, meta.unit]);

  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={compact ? { top: 4, right: 2, bottom: 2, left: 2 } : { top: 8, right: 12, bottom: 0, left: 0 }}>
          {!compact && <CartesianGrid stroke={theme.grid} vertical={false} />}
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            hide={compact}
            tickFormatter={(t) => format(t, 'HH:mm:ss')}
            tick={{ fill: theme.tick, fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: theme.axis }}
            minTickGap={64}
          />
          <YAxis
            domain={domain}
            hide={compact}
            width={meta.unit === 'ADC' ? 44 : 38}
            tick={{ fill: theme.tick, fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v) => (meta.decimals ? v.toFixed(1) : Math.round(v))}
            allowDataOverflow
          />
          <Tooltip
            content={<TrendTooltip sensor={sensor} theme={theme} />}
            cursor={{ stroke: theme.tick, strokeWidth: 1 }}
            isAnimationActive={false}
          />
          {showZone && !compact && (
            <Area
              dataKey="zone"
              stroke="none"
              fill={theme.zone}
              fillOpacity={1}
              isAnimationActive={false}
              activeDot={false}
              connectNulls
            />
          )}
          {!compact && (
            <Line
              dataKey="baseline"
              stroke={theme.baseline}
              strokeWidth={1}
              strokeDasharray="4 4"
              dot={false}
              activeDot={false}
              isAnimationActive={false}
              connectNulls
            />
          )}
          <Line
            dataKey="value"
            stroke={color}
            strokeWidth={compact ? 1.5 : 2}
            dot={false}
            activeDot={compact ? false : { r: 4, fill: color, stroke: theme.surface, strokeWidth: 2 }}
            isAnimationActive={false}
          />
          <Line
            dataKey="anomaly"
            stroke="none"
            dot={<AnomalyDot color={theme.status.critical} ring={theme.surface} />}
            activeDot={false}
            isAnimationActive={false}
            legendType="none"
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
