import { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { format } from 'date-fns';
import { useChartTheme } from '../../lib/theme';
import { EVENT_CATEGORIES, EVENT_ORDER, eventCategory, alertTime } from '../../lib/analysis';

function RateTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-[3px] border border-line bg-raised px-2.5 py-2 text-xs shadow-lg min-w-[170px]">
      <div className="font-mono text-ink-2 mb-1">{format(label, 'HH:mm:ss')} bucket</div>
      {payload.slice().reverse().map((p) => (
        <div key={p.dataKey} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-ink"><span className="w-2.5 h-2.5 rounded-[2px]" style={{ background: p.fill }} />{EVENT_CATEGORIES[p.dataKey].short}</span>
          <span className="font-mono text-ink">{p.value}</span>
        </div>
      ))}
    </div>
  );
}

// One colour per event kind, shared by every event chart. Replay and rejected
// share the critical tone, so rejected takes a softer step of the same red.
export function eventFills(theme) {
  return {
    isolated: theme.status.serious,
    correlated: theme.status.warn,
    replay: theme.status.critical,
    rejected: theme.mode === 'dark' ? '#a8323f' : '#f08a96',
  };
}

/** Events per time bucket, stacked by kind. */
export default function EventRateChart({ alerts, from, to, height = 200 }) {
  const theme = useChartTheme();
  const span = Math.max(60_000, to - from);
  const bucket = span <= 90_000 ? 10_000 : span <= 360_000 ? 30_000 : 60_000;

  const data = useMemo(() => {
    const start = Math.floor(from / bucket) * bucket;
    const rows = [];
    for (let t = start; t <= to; t += bucket) rows.push({ t, ...Object.fromEntries(EVENT_ORDER.map((k) => [k, 0])) });
    for (const a of alerts) {
      const t = alertTime(a);
      const k = eventCategory(a);
      if (t == null || t < start || t > to || !EVENT_ORDER.includes(k)) continue;
      const row = rows[Math.floor((t - start) / bucket)];
      if (row) row[k]++;
    }
    return rows;
  }, [alerts, from, to, bucket]);

  const fills = eventFills(theme);

  return (
    <div className="w-full h-full flex flex-col">
      <div style={{ height }} className="shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 6, right: 8, bottom: 0, left: 0 }} barCategoryGap={2}>
            <CartesianGrid stroke={theme.grid} />
            <XAxis dataKey="t" tickFormatter={(t) => format(t, 'HH:mm:ss')} tick={{ fill: theme.tick, fontSize: 11 }} tickLine={false} axisLine={{ stroke: theme.axis }} minTickGap={56} />
            <YAxis allowDecimals={false} width={28} tick={{ fill: theme.tick, fontSize: 11 }} tickLine={false} axisLine={false} />
            <Tooltip content={<RateTip />} cursor={{ fill: theme.zone }} isAnimationActive={false} />
            {EVENT_ORDER.map((k, i) => (
              <Bar key={k} dataKey={k} stackId="e" fill={fills[k]} isAnimationActive={false}
                radius={i === EVENT_ORDER.length - 1 ? [2, 2, 0, 0] : 0} stroke={theme.surface} strokeWidth={1} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1.5 text-xs text-ink">
        {EVENT_ORDER.map((k) => (
          <span key={k} className="flex items-center gap-1.5"><span className="w-3.5 h-1 rounded-sm" style={{ background: fills[k] }} />{EVENT_CATEGORIES[k].short}</span>
        ))}
        <span className="text-ink-3 ml-auto">{bucket / 1000}s buckets</span>
      </div>
    </div>
  );
}
