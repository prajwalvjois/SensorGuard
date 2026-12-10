import { useMemo } from 'react';
import { ArrowUpRight, ArrowDownRight, ArrowRight } from 'lucide-react';
import useStore from '../store/useStore';
import { SENSORS, SENSOR_KEYS, formatValue, formatDelta } from '../lib/sensors';
import {
  correlation, describeCorrelation, streamHealth, sensorSummary, mean, stdDev,
  EVENT_CATEGORIES, EVENT_ORDER, eventCategory, rejectionReason, alertTime,
} from '../lib/analysis';
import { useChartTheme, usePrefs, TIME_WINDOWS } from '../lib/theme';
import { Panel, Row, StatPanel, BarGauge, EmptyState, useNow } from '../components/ui/primitives';
import CorrelationMatrix from '../components/charts/CorrelationMatrix';
import EventTimeline from '../components/charts/EventTimeline';
import EventRateChart, { eventFills } from '../components/charts/EventRateChart';
import IntervalChart from '../components/charts/IntervalChart';

const TREND_ICON = { up: ArrowUpRight, down: ArrowDownRight, steady: ArrowRight };

export default function Analytics() {
  const now = useNow(5000);
  const theme = useChartTheme();
  const sensorHistory = useStore((s) => s.sensorHistory);
  const alerts = useStore((s) => s.alerts);
  const count = usePrefs((s) => s.windowPoints);
  const windowLabel = TIME_WINDOWS.find((w) => w.value === count)?.short;

  const windowed = useMemo(
    () => Object.fromEntries(SENSOR_KEYS.map((k) => [k, (sensorHistory[k] || []).slice(-count)])),
    [sensorHistory, count],
  );
  const from = windowed.temperature[0]?.timestamp ?? now - count * 2000;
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
    const values = pts.map((p) => p.value);
    return {
      k, s: sensorSummary(pts, k), avg: mean(values), spread: stdDev(values),
      min: values.length ? Math.min(...values) : null, max: values.length ? Math.max(...values) : null,
      flagged: pts.filter((p) => p.isAnomaly).length, n: pts.length,
    };
  }), [windowed]);

  const strongest = corr.pairs[0];

  return (
    <div className="space-y-3">
      <Row id="an-corr" title="Cross-sensor correlation" count={2}>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-2">
          <Panel title={`Correlation matrix · Pearson r · ${corr.samples} readings`} className="xl:col-span-6"
            info="Whether two sensors move together (towards +1, blue), in opposite directions (towards −1, red) or independently (around 0). Real events usually move several sensors at once; spoofing one sensor breaks its usual relationships.">
            {corr.samples < 5 ? <EmptyState title="Not enough readings yet" /> : <CorrelationMatrix matrix={corr.matrix} />}
          </Panel>
          <Panel title="Relationships, strongest first" className="xl:col-span-6" flush>
            {corr.samples < 5 ? <EmptyState title="Not enough readings yet" /> : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-line-soft text-left">
                    <th className="font-medium text-accent px-3 py-1.5">Pair</th>
                    <th className="font-medium text-accent px-3 py-1.5 text-right">r</th>
                    <th className="font-medium text-accent px-3 py-1.5">Strength</th>
                    <th className="font-medium text-accent px-3 py-1.5">Reading</th>
                  </tr>
                </thead>
                <tbody>
                  {corr.pairs.map(({ a, b, r }) => {
                    const d = describeCorrelation(r);
                    return (
                      <tr key={`${a}-${b}`} className="border-b border-line-soft last:border-0">
                        <td className="px-3 py-2 text-ink whitespace-nowrap">{SENSORS[a].label} × {SENSORS[b].label}</td>
                        <td className="px-3 py-2 text-right font-mono num" style={{ color: r == null ? theme.tick : Math.abs(r) >= 0.4 ? (r > 0 ? theme.positive : theme.negative) : theme.ink2 }}>{r == null ? 'n/a' : r.toFixed(2)}</td>
                        <td className="px-3 py-2 text-ink-2 whitespace-nowrap">{d.strength}</td>
                        <td className="px-3 py-2 text-ink-2">{d.sentence.replace(/^\w+ link — /, '').replace(/^./, (c) => c.toUpperCase())}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            {strongest?.r != null && (
              <p className="px-3 py-2 text-[11px] text-ink-3 border-t border-line-soft">
                Temperature and humidity usually move in opposite directions in a real room. If that link suddenly weakens while one of them jumps, suspect that sensor.
              </p>
            )}
          </Panel>
        </div>
      </Row>

      <Row id="an-events" title={`Events · ${windowLabel}`} count={3}>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-2">
          <Panel title="Events over time" className="xl:col-span-8" height={280}>
            <EventRateChart alerts={alerts} from={from} to={to} height={210} />
          </Panel>
          <Panel title={`Breakdown · ${totalEvents} events`} className="xl:col-span-4" height={280}
            info="Isolated and multi-sensor events come from the physical readings. Replays and rejected packets were refused by the backend before reaching the readings.">
            <div className="h-full flex flex-col justify-center gap-4 px-1">
              {EVENT_ORDER.map((k) => (
                <BarGauge key={k} label={EVENT_CATEGORIES[k].label} value={byCategory[k]} max={Math.max(1, totalEvents)}
                  display={`${byCategory[k]} · ${totalEvents ? Math.round((byCategory[k] / totalEvents) * 100) : 0}%`}
                  color={eventFills(theme)[k]} swatch={eventFills(theme)[k]} />
              ))}
            </div>
          </Panel>
          <Panel title="Event timeline" className="xl:col-span-12"
            info="Each dot is one alert at the time it was raised. Clusters show bursts; a steady row of rejected packets suggests an automated attacker.">
            <EventTimeline alerts={alerts} from={from} to={to} />
          </Panel>
        </div>
      </Row>

      <Row id="an-stream" title="Packet stream" count={6}>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <StatPanel title="Delivery" height={110} value={health ? (health.delivery * 100).toFixed(1) : '—'} unit={health ? '%' : ''}
            sub={health ? `${health.received} of ${health.expected}` : ''}
            tone={!health ? undefined : health.delivery >= 0.99 ? 'good' : health.delivery >= 0.95 ? 'warn' : 'critical'}
            info="Packets received compared with one every 2 seconds." />
          <StatPanel title="Median interval" height={110} value={health?.medianInterval?.toFixed(2) ?? '—'} unit="s" sub="target 2.00 s" />
          <StatPanel title="Jitter" height={110} value={health ? health.jitter.toFixed(2) : '—'} unit="s" sub="spread of intervals"
            tone={!health ? undefined : health.jitter < 0.2 ? 'good' : health.jitter < 1 ? 'warn' : 'critical'} />
          <StatPanel title="Longest gap" height={110} value={health?.longestGap?.toFixed(1) ?? '—'} unit="s"
            sub={health ? `${health.gapCount} gap${health.gapCount === 1 ? '' : 's'} over 5 s` : ''}
            tone={!health ? undefined : health.longestGap <= 5 ? 'good' : 'warn'} />
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-2">
          <Panel title="Seconds between accepted packets" className="xl:col-span-8"
            info="The ESP32 publishes every 2 seconds. Spikes mean lost packets or reconnects; a flat line at 2 s is a healthy link.">
            {health ? <IntervalChart intervals={health.intervals} height={200} /> : <EmptyState title="Waiting for packets" />}
          </Panel>
          <Panel title="Why packets were refused" className="xl:col-span-4" flush
            info="Checks run in order: size and format, sensor values, HMAC signature, timestamp freshness, then nonce reuse. The first failure is recorded.">
            {reasons.length === 0 ? <EmptyState title="No rejected packets">Every packet in this range passed validation.</EmptyState> : (
              <table className="w-full text-xs">
                <thead><tr className="border-b border-line-soft text-left">
                  <th className="font-medium text-accent px-3 py-1.5">Reason</th>
                  <th className="font-medium text-accent px-3 py-1.5 text-right">Count</th>
                </tr></thead>
                <tbody>
                  {reasons.map((r) => (
                    <tr key={r.code} className="border-b border-line-soft last:border-0">
                      <td className="px-3 py-2"><div className="text-ink">{r.text}</div><div className="font-mono text-[11px] text-ink-3">{r.code}</div></td>
                      <td className="px-3 py-2 text-right font-mono num text-ink">{r.n}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </div>
      </Row>

      <Row id="an-stability" title="Sensor stability" count={1}>
        <Panel title={`Per-sensor statistics · ${windowLabel}`} flush
          info="Spread is the standard deviation across the range. Trend is a straight-line fit over the last minute. Isolated vs multi-sensor shows whether a sensor tends to jump alone.">
          <div className="overflow-x-auto">
            <table className="w-full text-xs whitespace-nowrap">
              <thead>
                <tr className="text-left border-b border-line-soft">
                  {['Sensor', 'Mean', 'Spread (1σ)', 'Min', 'Max', 'Trend', 'Flagged', 'Isolated', 'Multi-sensor'].map((h, i) => (
                    <th key={h} className={`font-medium text-accent px-3 py-1.5 ${i > 0 ? 'text-right' : ''}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {stability.map(({ k, s, avg, spread, min, max, flagged, n }) => {
                  const Icon = TREND_ICON[s?.trend.dir || 'steady'];
                  return (
                    <tr key={k} className="border-b border-line-soft last:border-0 hover:bg-raised/60">
                      <td className="px-3 py-2">
                        <span className="flex items-center gap-2 text-ink">
                          <span className="w-2.5 h-2.5 rounded-[2px]" style={{ background: theme.series[k] }} />
                          {SENSORS[k].label}<span className="text-ink-3">{SENSORS[k].unit}</span>
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono num">{formatValue(k, avg)}</td>
                      <td className="px-3 py-2 text-right font-mono num">±{n ? spread.toFixed(SENSORS[k].decimals + 1) : '—'}</td>
                      <td className="px-3 py-2 text-right font-mono num">{formatValue(k, min)}</td>
                      <td className="px-3 py-2 text-right font-mono num">{formatValue(k, max)}</td>
                      <td className="px-3 py-2 text-right"><span className="inline-flex items-center gap-1 text-ink-2"><Icon size={12} />{s ? `${s.trend.label} ${formatDelta(k, s.slopePerMin)}/min` : '—'}</span></td>
                      <td className="px-3 py-2 text-right font-mono num">{flagged}<span className="text-ink-3"> / {n}</span></td>
                      <td className="px-3 py-2 text-right font-mono num">{bySensor[k].isolated}</td>
                      <td className="px-3 py-2 text-right font-mono num">{bySensor[k].correlated}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      </Row>
    </div>
  );
}
