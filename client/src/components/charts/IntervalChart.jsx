import {
  ComposedChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine,
} from 'recharts';
import { format } from 'date-fns';
import { useChartTheme } from '../../lib/theme';
import { SAMPLE_INTERVAL_MS } from '../../lib/sensors';

function IntervalTip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="rounded-md border border-line bg-raised px-3 py-2 text-xs shadow-pop">
      <div className="font-mono text-ink-3">{format(row.t, 'HH:mm:ss')}</div>
      <div className="text-ink mt-0.5">
        <span className="font-mono">{row.seconds.toFixed(2)} s</span>
        <span className="text-ink-2"> since previous packet</span>
      </div>
    </div>
  );
}

/** Time between consecutive accepted packets, against the firmware's 2 s schedule. */
export default function IntervalChart({ intervals, height = 180 }) {
  const theme = useChartTheme();
  const expected = SAMPLE_INTERVAL_MS / 1000;
  const max = Math.max(expected * 2, ...intervals.map((i) => i.seconds));
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={intervals} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={theme.grid} vertical={false} />
          <XAxis
            dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']}
            tickFormatter={(t) => format(t, 'HH:mm:ss')} tick={{ fill: theme.tick, fontSize: 10 }}
            tickLine={false} axisLine={{ stroke: theme.axis }} minTickGap={64}
          />
          <YAxis
            domain={[0, Math.ceil(max)]} width={36} tick={{ fill: theme.tick, fontSize: 10 }}
            tickLine={false} axisLine={false} tickFormatter={(v) => `${v}s`} allowDecimals={false}
          />
          <ReferenceLine
            y={expected} stroke={theme.baseline} strokeDasharray="4 4"
            label={{ value: 'Expected 2 s', position: 'insideTopRight', fill: theme.tick, fontSize: 10 }}
          />
          <Tooltip content={<IntervalTip />} cursor={{ stroke: theme.tick }} isAnimationActive={false} />
          <Line
            dataKey="seconds" stroke={theme.accent} strokeWidth={1.5} dot={false}
            activeDot={{ r: 4, fill: theme.accent, stroke: theme.surface, strokeWidth: 2 }}
            isAnimationActive={false} type="stepAfter"
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
