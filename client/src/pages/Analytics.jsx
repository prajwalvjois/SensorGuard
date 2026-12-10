import { useMemo, useState } from 'react';
import { ArrowUpRight, ArrowDownRight, ArrowRight } from 'lucide-react';
import useStore from '../store/useStore';
import { SENSORS, SENSOR_KEYS, formatValue, formatDelta } from '../lib/sensors';
import {
  correlation, describeCorrelation, streamHealth, sensorSummary, mean, stdDev,
  EVENT_CATEGORIES, EVENT_ORDER, eventCategory, rejectionReason, alertTime,
} from '../lib/analysis';
import { useChartTheme } from '../lib/theme';
import { Panel, PageHeader, Segmented, Stat, EmptyState, toneClasses, useNow } from '../components/ui/primitives';
import CorrelationMatrix from '../components/charts/CorrelationMatrix';
import EventTimeline from '../components/charts/EventTimeline';
import IntervalChart from '../components/charts/IntervalChart';

const WINDOWS = [
  { value: 30, label: '1 min' },
  { value: 150, label: '5 min' },
  { value: 300, label: '10 min' },
];

const TREND_ICON = { up: ArrowUpRight, down: ArrowDownRight, steady: ArrowRight };

export default function Analytics() {
  const now = useNow(5000);
  const theme = useChartTheme();
  const sensorHistory = useStore((s) => s.sensorHistory);
  const alerts = useStore((s) => s.alerts);
  const [count, setCount] = useState(150);

  const windowed = useMemo(
    () => Object.fromEntries(SENSOR_KEYS.map((k) => [k, (sensorHistory[k] || []).slice(-count)])),
    [sensorHistory, count],
  );
  const from = windowed.temperature[0]?.timestamp ?? now - (count * 2000);
  const to = Math.max(now, windowed.temperature[windowed.temperature.length - 1]?.timestamp ?? now);

  const corr = useMemo(() => correlation(windowed, count), [windowed, count]);
  const health = useMemo(() => streamHealth(windowed.temperature), [windowed]);

  const windowAlerts = useMemo(
    () => alerts.filter((a) => { const t = alertTime(a); return t != null && t >= from && t <= to; }),
    [alerts, from, to],
  );

  const byCategory = useMemo(() => {
    const c = Object.fromEntries(EVENT_ORDER.map((k) => [k, 0]));
    for (const a of windowAlerts) { const k = eventCategory(a); if (k in c) c[k]++; }
    return c;
  }, [windowAlerts]);
  const totalEvents = Object.values(byCategory).reduce((a, b) => a + b, 0);

  const bySensor = useMemo(() => {
    const c = Object.fromEntries(SENSOR_KEYS.map((k) => [k, { isolated: 0, correlated: 0 }]));
    for (const a of windowAlerts) {
      const k = eventCategory(a);
      if ((k === 'isolated' || k === 'correlated') && c[a.sensor]) c[a.sensor][k]++;
    }
    return c;
  }, [windowAlerts]);

  const reasons = useMemo(() => {
    const m = new Map();
    for (const a of windowAlerts) {
      const k = eventCategory(a);
      if (k !== 'replay' && k !== 'rejected') continue;
      const r = rejectionReason(a);
      m.set(r.code, { ...r, n: (m.get(r.code)?.n || 0) + 1 });
    }
    return [...m.values()].sort((a, b) => b.n - a.n);
  }, [windowAlerts]);

  const stability = useMemo(() => SENSOR_KEYS.map((k) => {
    const pts = windowed[k];
    const s = sensorSummary(pts, k);
    const values = pts.map((p) => p.value);
    return {
      k,
      s,
      avg: mean(values),
      spread: stdDev(values),
      min: values.length ? Math.min(...values) : null,
      max: values.length ? Math.max(...values) : null,
      flagged: pts.filter((p) => p.isAnomaly).length,
      n: pts.length,
    };
  }), [windowed]);

  const windowLabel = WINDOWS.find((w) => w.value === count)?.label;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Analytics"
        description="How the sensors relate to each other, what kinds of events occurred and how healthy the packet stream is."
        actions={<Segmented label="Time window" value={count} onChange={setCount} options={WINDOWS} />}
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Panel
          className="xl:col-span-2"
          title="Cross-sensor correlation"
          subtitle={`Pearson r over the last ${corr.samples} readings`}
          info="Correlation measures whether two sensors move together (towards +1), in opposite directions (towards −1) or independently (around 0). Real physical events usually move several sensors at once; spoofing one sensor breaks its usual relationships with the others."
        >
          {corr.samples < 5 ? (
            <EmptyState title="Not enough readings yet">Correlation needs at least five readings in the window.</EmptyState>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-6">
              <CorrelationMatrix matrix={corr.matrix} />
              <div>
                <div className="eyebrow mb-2">Relationships, strongest first</div>
                <ul className="divide-y divide-line-soft">
                  {corr.pairs.map(({ a, b, r }) => {
                    const d = describeCorrelation(r);
                    return (
                      <li key={`${a}-${b}`} className="py-2 flex items-start gap-3">
                        <span className="font-mono text-xs num text-ink w-12 shrink-0 pt-0.5">{r == null ? 'n/a' : r.toFixed(2)}</span>
                        <div className="min-w-0">
                          <div className="text-xs text-ink font-medium">{SENSORS[a].label} × {SENSORS[b].label}</div>
                          <div className="text-xs text-ink-3">{d.sentence}</div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          )}
        </Panel>

        <Panel
          title="Event breakdown"
          subtitle={`${totalEvents} event${totalEvents === 1 ? '' : 's'} in the last ${windowLabel}`}
          info="Every alert falls into one of four kinds. The first two come from the physical readings; the last two are packets the backend refused."
        >
          <ul className="space-y-4">
            {EVENT_ORDER.map((k) => {
              const cat = EVENT_CATEGORIES[k];
              const n = byCategory[k];
              const pct = totalEvents ? n / totalEvents : 0;
              return (
                <li key={k}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="flex items-center gap-2 text-ink font-medium">
                      <span className={`w-2 h-2 rounded-full ${toneClasses(cat.tone).dot}`} />
                      {cat.label}
                    </span>
                    <span className="num text-ink-2"><span className="text-ink font-semibold">{n}</span> · {Math.round(pct * 100)}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-line-soft overflow-hidden">
                    <div className={`h-full rounded-full ${toneClasses(cat.tone).dot}`} style={{ width: `${pct * 100}%` }} />
                  </div>
                  <p className="text-2xs text-ink-3 mt-1.5 leading-relaxed">{cat.explain}</p>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>

      <Panel
        title="Event timeline"
        subtitle={`When each kind of event happened · last ${windowLabel}`}
        info="Each dot is one alert, placed at the time it was raised. Clusters show bursts of activity; a steady row of rejected packets suggests an automated attacker."
      >
        <EventTimeline alerts={alerts} from={from} to={to} />
      </Panel>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Panel
          className="xl:col-span-2"
          title="Packet stream"
          subtitle="Seconds between consecutive accepted packets"
          info="The ESP32 publishes every 2 seconds. Spikes mean packets were lost or the node was busy reconnecting; a flat line at 2 s is a healthy link."
        >
          {!health ? (
            <EmptyState title="Waiting for packets" />
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                <Stat label="Delivery" value={`${(health.delivery * 100).toFixed(1)}%`} sub={`${health.received} of ${health.expected}`} />
                <Stat label="Median interval" value={health.medianInterval?.toFixed(2)} unit="s" sub="expected 2.00 s" />
                <Stat label="Jitter" value={health.jitter.toFixed(2)} unit="s" sub="spread of intervals" />
                <Stat label="Longest gap" value={health.longestGap?.toFixed(1)} unit="s" sub={`${health.gapCount} gap${health.gapCount === 1 ? '' : 's'} over 5 s`} />
              </div>
              <IntervalChart intervals={health.intervals} />
            </>
          )}
        </Panel>

        <Panel
          title="Why packets were refused"
          subtitle={`Rejections in the last ${windowLabel}`}
          info="Every packet is checked in order: size and format, sensor values, HMAC signature, timestamp freshness, then nonce reuse. The first failed check is recorded."
          flush
        >
          {reasons.length === 0 ? (
            <EmptyState title="No rejected packets">Every packet in this window passed validation.</EmptyState>
          ) : (
            <ul className="divide-y divide-line-soft">
              {reasons.map((r) => (
                <li key={r.code} className="px-4 py-3 flex items-start gap-3">
                  <span className="text-lg font-semibold num text-ink w-8 shrink-0 leading-none pt-0.5">{r.n}</span>
                  <div className="min-w-0">
                    <div className="text-xs text-ink">{r.text}</div>
                    <div className="text-2xs font-mono text-ink-3 mt-0.5">{r.code}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel
        title="Sensor stability"
        subtitle={`Behaviour of each sensor over the last ${windowLabel}`}
        info="Spread is the standard deviation across the whole window. Noise is the short-term wobble over the last minute. Alerts by kind show whether a sensor tends to jump alone or together with the others."
        flush
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs whitespace-nowrap">
            <thead>
              <tr className="text-left text-ink-3 border-b border-line-soft">
                {['Sensor', 'Average', 'Spread (1σ)', 'Min – max', 'Trend', 'Flagged', 'Isolated', 'Multi-sensor'].map((h, i) => (
                  <th key={h} className={`font-medium px-4 py-2.5 ${i > 0 ? 'text-right' : ''}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {stability.map(({ k, s, avg, spread, min, max, flagged, n }) => {
                const Icon = TREND_ICON[s?.trend.dir || 'steady'];
                return (
                  <tr key={k} className="border-b border-line-soft last:border-0">
                    <td className="px-4 py-2.5">
                      <span className="flex items-center gap-2 text-ink font-medium">
                        <span className="w-2.5 h-2.5 rounded-sm" style={{ background: theme.series[k] }} />
                        {SENSORS[k].label}
                        <span className="text-ink-3 font-normal">{SENSORS[k].unit}</span>
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono num">{formatValue(k, avg)}</td>
                    <td className="px-4 py-2.5 text-right font-mono num">±{n ? spread.toFixed(SENSORS[k].decimals + 1) : '—'}</td>
                    <td className="px-4 py-2.5 text-right font-mono num">{formatValue(k, min)} – {formatValue(k, max)}</td>
                    <td className="px-4 py-2.5 text-right">
                      <span className="inline-flex items-center gap-1 text-ink-2">
                        <Icon size={12} />{s ? `${s.trend.label} ${formatDelta(k, s.slopePerMin)}/min` : '—'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono num">{flagged} <span className="text-ink-3">/ {n}</span></td>
                    <td className="px-4 py-2.5 text-right font-mono num">{bySensor[k].isolated}</td>
                    <td className="px-4 py-2.5 text-right font-mono num">{bySensor[k].correlated}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
