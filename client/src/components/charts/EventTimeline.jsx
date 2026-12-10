import { useMemo, useRef, useState, useLayoutEffect } from 'react';
import { format } from 'date-fns';
import { useChartTheme } from '../../lib/theme';
import { eventFills } from './EventRateChart';
import { EVENT_CATEGORIES, EVENT_ORDER, eventCategory, alertTime } from '../../lib/analysis';

const ROW_H = 30;
const LABEL_W = 112;

/** One row per event category along a shared time axis. */
export default function EventTimeline({ alerts, from, to }) {
  const theme = useChartTheme();
  const wrap = useRef(null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState(null);

  useLayoutEffect(() => {
    if (!wrap.current) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);

  const events = useMemo(
    () => alerts
      .map((a) => ({ a, t: alertTime(a), cat: eventCategory(a) }))
      .filter((e) => e.t != null && e.t >= from && e.t <= to && EVENT_ORDER.includes(e.cat)),
    [alerts, from, to],
  );

  const plotW = Math.max(50, width - LABEL_W - 8);
  const x = (t) => LABEL_W + ((t - from) / Math.max(1, to - from)) * plotW;
  const height = EVENT_ORDER.length * ROW_H + 24;
  const ticks = useMemo(() => {
    const n = Math.max(2, Math.min(6, Math.floor(plotW / 110)));
    return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
  }, [from, to, plotW]);

  return (
    <div ref={wrap} className="relative w-full">
      <svg width={width} height={height} role="img" aria-label="Event timeline by category">
        {EVENT_ORDER.map((cat, i) => {
          const y = i * ROW_H + ROW_H / 2;
          const count = events.filter((e) => e.cat === cat).length;
          return (
            <g key={cat}>
              <text x={0} y={y + 4} fontSize={12} fill={theme.ink2}>{EVENT_CATEGORIES[cat].short}</text>
              <text x={LABEL_W - 12} y={y + 4} fontSize={11} fill={theme.tick} textAnchor="end" fontFamily="JetBrains Mono, monospace">{count}</text>
              <line x1={LABEL_W} x2={LABEL_W + plotW} y1={y} y2={y} stroke={theme.grid} />
            </g>
          );
        })}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={0} y2={EVENT_ORDER.length * ROW_H} stroke={theme.grid} strokeDasharray="2 4" />
            <text x={x(t)} y={height - 6} fontSize={11} fill={theme.tick} textAnchor="middle" fontFamily="JetBrains Mono, monospace">
              {format(t, 'HH:mm:ss')}
            </text>
          </g>
        ))}
        {events.map((e) => {
          const row = EVENT_ORDER.indexOf(e.cat);
          const cy = row * ROW_H + ROW_H / 2;
          const cx = x(e.t);
          const color = eventFills(theme)[e.cat];
          return (
            <g key={e.a._id} onMouseEnter={() => setHover({ e, cx, cy })} onMouseLeave={() => setHover(null)}>
              <circle cx={cx} cy={cy} r={10} fill="transparent" />
              <circle cx={cx} cy={cy} r={hover?.e === e ? 6 : 4.5} fill={color} stroke={theme.surface} strokeWidth={2} />
            </g>
          );
        })}
      </svg>
      {hover && (
        <div
          className="absolute z-10 pointer-events-none rounded-[3px] border border-line bg-raised px-2.5 py-2 text-xs shadow-lg w-56"
          style={{ left: Math.min(hover.cx + 10, width - 230), top: hover.cy + 10 }}
        >
          <div className="font-mono text-ink-3">{format(hover.e.t, 'HH:mm:ss')}</div>
          <div className="text-ink font-medium mt-0.5">{EVENT_CATEGORIES[hover.e.cat].label}</div>
          <div className="text-ink-2 mt-0.5 capitalize">{hover.e.a.sensor}</div>
        </div>
      )}
    </div>
  );
}
