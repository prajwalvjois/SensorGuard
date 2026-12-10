import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import useStore from '../store/useStore';
import { useTelemetryStatus } from '../hooks/useTelemetryStatus';
import { SENSORS, SENSOR_KEYS, formatValue, formatDelta } from '../lib/sensors';
import { threatLevel, streamHealth, sensorSummary, eventCategory, alertTime } from '../lib/analysis';
import { useChartTheme, usePrefs, TIME_WINDOWS } from '../lib/theme';
import { Panel, Row, StatPanel, Gauge, BarGauge, StatusPill, toneClasses, useNow, ago } from '../components/ui/primitives';
import SensorTrendChart from '../components/charts/SensorTrendChart';
import EventRateChart from '../components/charts/EventRateChart';
import EventTable from '../components/dashboard/EventTable';

const TEN_MIN = 10 * 60 * 1000;

function headline({ latestReading, isLive, lastTelemetryAt, now, recentRejected }) {
  if (!latestReading) return {
    tone: 'info', label: 'Waiting', title: 'Waiting for the first signed packet',
    body: 'The backend is listening on the broker. Readings appear once the ESP32 publishes a packet that passes the signature, timestamp and nonce checks.',
  };
  if (!isLive) return {
    tone: 'warn', label: 'Stale', title: 'Telemetry has stopped',
    body: `No accepted packet for ${ago(lastTelemetryAt, now).replace(' ago', '')}. The ESP32 may be offline or unable to reach the broker. Values shown are the last ones received.`,
  };
  const p = latestReading.analysis?.primaryAttack;
  if (p) {
    const label = SENSORS[p.sensor]?.label;
    return p.isSpoofing
      ? { tone: 'critical', label: 'Tamper suspected', title: `${label} jumped on its own`, body: `${label} moved ${p.zScore.toFixed(1)}σ from its baseline while the other sensors stayed flat — typical of tampering with or spoofing one sensor. The ESP32 buzzer was triggered.` }
      : { tone: 'serious', label: 'Physical event', title: `Change detected on ${label.toLowerCase()}`, body: `${label} moved ${p.zScore.toFixed(1)}σ and other sensors moved with it — typical of a real change in the room. The ESP32 buzzer was triggered.` };
  }
  if (recentRejected > 0) return {
    tone: 'warn', label: 'Packets rejected', title: 'Readings normal · packets being rejected',
    body: `${recentRejected} packet${recentRejected === 1 ? '' : 's'} failed validation in the last 10 minutes. They never reached the readings, but repeated failures suggest someone is publishing to the broker.`,
  };
  return { tone: 'good', label: 'Healthy', title: 'All sensors within normal range', body: 'Every packet is signed and fresh, and all four readings are inside their quiet zones.' };
}

export default function Dashboard() {
  const now = useNow();
  const theme = useChartTheme();
  const { isLive } = useTelemetryStatus();
  const latestReading = useStore((s) => s.latestReading);
  const sensorHistory = useStore((s) => s.sensorHistory);
  const anomalyScore = useStore((s) => s.anomalyScore);
  const zScores = useStore((s) => s.zScores);
  const tickCount = useStore((s) => s.tickCount);
  const thresholds = useStore((s) => s.thresholds);
  const alerts = useStore((s) => s.alerts);
  const lastTelemetryAt = useStore((s) => s.lastTelemetryAt);
  const windowPoints = usePrefs((s) => s.windowPoints);
  const windowLabel = TIME_WINDOWS.find((w) => w.value === windowPoints)?.short;

  const analysis = latestReading?.analysis;
  const level = threatLevel(anomalyScore, Boolean(latestReading));
  const windowed = useMemo(
    () => Object.fromEntries(SENSOR_KEYS.map((k) => [k, (sensorHistory[k] || []).slice(-windowPoints)])),
    [sensorHistory, windowPoints],
  );
  const health = useMemo(() => streamHealth(windowed.temperature), [windowed]);
  const summaries = useMemo(
    () => Object.fromEntries(SENSOR_KEYS.map((k) => [k, sensorSummary(sensorHistory[k], k)])),
    [sensorHistory],
  );

  const tenMinBucket = Math.floor(now / 10000);
  const recent = useMemo(() => {
    const since = Date.now() - TEN_MIN;
    const r = { rejected: 0, physical: 0 };
    for (const a of alerts) {
      const t = alertTime(a);
      if (t == null || t < since) continue;
      const c = eventCategory(a);
      if (c === 'replay' || c === 'rejected') r.rejected++;
      else if (c === 'isolated' || c === 'correlated') r.physical++;
    }
    return r;
  }, [alerts, tenMinBucket]);

  const h = headline({ latestReading, isLive, lastTelemetryAt, now, recentRejected: recent.rejected });
  const age = lastTelemetryAt ? Math.round((now - lastTelemetryAt) / 1000) : null;
  const from = windowed.temperature[0]?.timestamp ?? now - windowPoints * 2000;
  const limit = thresholds?.spoof || 2.5;

  return (
    <div className="space-y-3">
      <Row id="ov-facts" title="Quick facts" count={6}>
        <div className="grid grid-cols-2 md:grid-cols-6 xl:grid-cols-12 gap-2">
          <Panel title="Status" className="col-span-2 md:col-span-6 xl:col-span-4" height={156}>
            <div className="h-full flex gap-3">
              <div className={clsx('w-1 rounded-full shrink-0', toneClasses(h.tone).dot)} />
              <div className="min-w-0">
                <div className="flex items-center gap-2"><StatusPill tone={h.tone}>{h.label}</StatusPill></div>
                <div className="text-[15px] font-medium text-ink mt-1.5">{h.title}</div>
                <p className="text-xs text-ink-2 mt-1 leading-relaxed line-clamp-3">{h.body}</p>
              </div>
            </div>
          </Panel>
          <Panel title="Threat score" className="col-span-2 xl:col-span-2" height={156}
            info="Highest deviation across the four sensors, scaled so 5σ = 100. The detector alerts from 50 (2.5σ) upwards.">
            <div className="h-full flex flex-col items-center">
              <div className="flex-1 w-full min-h-0">
                <Gauge value={latestReading ? anomalyScore : null} thresholds={[{ at: 0, tone: 'good' }, { at: 40, tone: 'warn' }, { at: 60, tone: 'serious' }, { at: 80, tone: 'critical' }]} />
              </div>
              <div className="text-xs text-ink-2 -mt-1">{level.label}</div>
            </div>
          </Panel>
          <StatPanel className="col-span-1 md:col-span-2 xl:col-span-2" height={156} title="Accepted packets"
            value={tickCount.toLocaleString()} sub="this session" tone={tickCount ? 'good' : undefined}
            info="Packets that passed signature, timestamp and nonce checks since the backend started." />
          <StatPanel className="col-span-1 md:col-span-2 xl:col-span-2" height={156} title="Delivery"
            value={health ? (health.delivery * 100).toFixed(1) : '—'} unit={health ? '%' : ''}
            sub={health ? `${health.received}/${health.expected} expected · ${windowLabel}` : 'needs packets'}
            tone={!health ? undefined : health.delivery >= 0.99 ? 'good' : health.delivery >= 0.95 ? 'warn' : 'critical'}
            info="Packets received compared with one every 2 seconds over the selected time range." />
          <StatPanel className="col-span-1 md:col-span-2 xl:col-span-2" height={156} title="Rejected · 10m"
            value={recent.rejected} sub={age == null ? 'no packets yet' : `last packet ${age}s ago`}
            tone={recent.rejected ? 'critical' : 'good'}
            info="Packets dropped for a bad signature, stale timestamp, reused nonce or invalid data." />
        </div>
      </Row>

      <Row id="ov-readings" title="Sensor readings" count={4}>
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-2">
          {SENSOR_KEYS.map((k) => {
            const s = summaries[k];
            const flagged = analysis?.isAnomaly?.[k];
            const used = s?.headroomUsed ?? 0;
            const tone = !s ? undefined : flagged || used >= 1 ? 'critical' : used >= 0.75 ? 'warn' : 'good';
            return (
              <StatPanel key={k} height={130} title={SENSORS[k].label}
                value={formatValue(k, s?.current)} unit={SENSORS[k].unit}
                sub={s ? `${formatDelta(k, s.deviation)} vs baseline · ${s.trend.label}` : 'waiting'}
                tone={tone} sparkColor={theme.series[k]}
                spark={windowed[k].map((p) => p.value)}
                info={`${SENSORS[k].describe} The number turns amber past 75% of the quiet zone (±${SENSORS[k].deadband} ${SENSORS[k].unit}) and red once the detector flags it.`} />
            );
          })}
        </div>
      </Row>

      <Row id="ov-telemetry" title="Telemetry" count={4}>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-2">
          {SENSOR_KEYS.map((k) => (
            <Panel key={k} title={`${SENSORS[k].label} (${SENSORS[k].unit})`}
              info="Filled line: reading. Dashed line: baseline (average of the previous 59 readings). Shaded band: quiet zone, baseline ± deadband, where changes are ignored. Red dots: readings the backend flagged.">
              <SensorTrendChart sensor={k} points={windowed[k]} height={190} />
            </Panel>
          ))}
        </div>
      </Row>

      <Row id="ov-detection" title="Detection" count={2}>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-2">
          <Panel title="Deviation score (z)" className="xl:col-span-5" height={250}
            info="Once a reading leaves its quiet zone the backend scores how unusual it is, in standard deviations. The white marker is the alert threshold; past it the buzzer sounds.">
            <div className="h-full flex flex-col justify-center gap-3.5 px-1">
              {SENSOR_KEYS.map((k) => {
                const z = zScores?.[k] ?? 0;
                return (
                  <BarGauge key={k} label={SENSORS[k].label} swatch={theme.series[k]} value={z} max={limit * 2} mark={limit}
                    display={latestReading ? `${z.toFixed(2)}σ` : '—'}
                    color={z > limit ? theme.status.critical : z > 0 ? theme.status.warn : theme.status.good} />
                );
              })}
              <div className="flex justify-between text-[11px] text-ink-3 font-mono"><span>0σ</span><span>threshold {limit}σ</span><span>{limit * 2}σ</span></div>
            </div>
          </Panel>
          <Panel title="Quiet zone used" className="xl:col-span-7" height={250}
            info="How far each reading sits from its baseline, as a share of its deadband (server defaults). Below 100% the detector ignores the change entirely.">
            <div className="h-full grid grid-cols-4 gap-2">
              {SENSOR_KEYS.map((k) => (
                <div key={k} className="flex flex-col items-center min-w-0">
                  <div className="flex-1 w-full min-h-0">
                    <Gauge value={summaries[k] ? Math.min(150, summaries[k].headroomUsed * 100) : null} max={150} unit="%"
                      thresholds={[{ at: 0, tone: 'good' }, { at: 75, tone: 'warn' }, { at: 100, tone: 'critical' }]} />
                  </div>
                  <div className="text-xs text-ink-2 flex items-center gap-1.5 -mt-1">
                    <span className="w-2.5 h-2.5 rounded-[2px]" style={{ background: theme.series[k] }} />{SENSORS[k].label}
                  </div>
                  <div className="text-[11px] text-ink-3 font-mono">±{SENSORS[k].deadband} {SENSORS[k].unit}</div>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </Row>

      <Row id="ov-events" title="Events" count={2}>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-2">
          <Panel title={`Events over time · ${windowLabel}`} className="xl:col-span-5" height={290}
            info="Detector alerts and rejected packets per time bucket, stacked by kind.">
            <EventRateChart alerts={alerts} from={from} to={now} height={220} />
          </Panel>
          <Panel title="Recent events" className="xl:col-span-7" height={290} flush
            actions={<Link to="/alerts" className="btn-ghost h-6 text-xs">View all</Link>}>
            <EventTable alerts={alerts.slice(0, 12)} compact emptyText="No events yet" />
          </Panel>
        </div>
      </Row>
    </div>
  );
}
