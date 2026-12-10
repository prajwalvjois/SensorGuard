import { useMemo, useState } from 'react';
import useStore from '../store/useStore';
import { useTelemetryStatus } from '../hooks/useTelemetryStatus';
import { SENSORS, SENSOR_KEYS } from '../lib/sensors';
import { threatLevel, streamHealth, eventCategory, alertTime } from '../lib/analysis';
import { useChartTheme } from '../lib/theme';
import { Panel, PageHeader, StatusPill, Stat, Segmented, toneClasses, useNow, ago } from '../components/ui/primitives';
import SensorTile from '../components/dashboard/SensorTile';
import DetectorPanel from '../components/dashboard/DetectorPanel';
import EventFeed from '../components/dashboard/EventFeed';
import SensorTrendChart from '../components/charts/SensorTrendChart';
import clsx from 'clsx';

const TEN_MIN = 10 * 60 * 1000;

function headline({ latestReading, isLive, lastTelemetryAt, now, recentRejected }) {
  if (!latestReading) return {
    title: 'Waiting for the first signed packet',
    body: 'The backend is listening on the broker. Readings appear as soon as the ESP32 publishes a packet that passes the signature, timestamp and nonce checks.',
  };
  if (!isLive) return {
    title: 'Telemetry has stopped',
    body: `No accepted packet for ${ago(lastTelemetryAt, now).replace(' ago', '')}. The ESP32 may be offline or unable to reach the broker. The values below are the last ones received.`,
  };
  const p = latestReading.analysis?.primaryAttack;
  if (p) {
    const label = SENSORS[p.sensor]?.label;
    return p.isSpoofing
      ? { title: `${label} jumped on its own`, body: `${label} moved ${p.zScore.toFixed(1)}σ from its baseline while the other sensors stayed flat. That pattern points to tampering with, or spoofing of, this one sensor. The ESP32 buzzer has been triggered.` }
      : { title: `Physical change detected on ${label.toLowerCase()}`, body: `${label} moved ${p.zScore.toFixed(1)}σ from its baseline and other sensors moved with it, which points to a real change in the room. The ESP32 buzzer has been triggered.` };
  }
  if (recentRejected > 0) return {
    title: 'Readings normal · packets being rejected',
    body: `${recentRejected} packet${recentRejected === 1 ? '' : 's'} failed validation in the last 10 minutes. Rejected packets never reach the readings, but repeated failures suggest someone is publishing to the broker.`,
  };
  return {
    title: 'All sensors within normal range',
    body: 'Every packet is signed and fresh, and all four readings are inside their quiet zones.',
  };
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
  const [focus, setFocus] = useState('temperature');

  const analysis = latestReading?.analysis;
  const level = threatLevel(anomalyScore, Boolean(latestReading));
  const health = useMemo(() => streamHealth(sensorHistory.temperature), [sensorHistory.temperature]);

  const recent = useMemo(() => {
    const since = now - TEN_MIN;
    const r = { rejected: 0, physical: 0 };
    for (const a of alerts) {
      const t = alertTime(a);
      if (t == null || t < since) continue;
      const c = eventCategory(a);
      if (c === 'replay' || c === 'rejected') r.rejected++;
      else if (c === 'isolated' || c === 'correlated') r.physical++;
    }
    return r;
    // recompute every ~10 s rather than every second
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alerts, Math.floor(now / 10000)]);

  const h = headline({ latestReading, isLive, lastTelemetryAt, now, recentRejected: recent.rejected });
  const tone = toneClasses(level.tone);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Overview"
        description="Live state of the ESP32 sensor node, the detector and the packet stream."
      />

      {/* Summary */}
      <section className="panel overflow-hidden">
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="p-5 flex gap-4 border-b xl:border-b-0 xl:border-r border-line-soft">
            <div className={clsx('w-1 rounded-full shrink-0', tone.dot)} />
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-2">
                <span className="eyebrow">Threat level</span>
                <StatusPill tone={level.tone}>{level.label}</StatusPill>
                {latestReading && (
                  <span className="text-xs text-ink-3 num">score {Math.round(anomalyScore)}/100</span>
                )}
              </div>
              <h2 className="text-lg font-semibold text-ink tracking-tight">{h.title}</h2>
              <p className="text-[13px] text-ink-2 mt-1 leading-relaxed max-w-2xl">{h.body}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-2 2xl:grid-cols-4 divide-line-soft">
            <Stat
              className="p-5"
              label="Accepted"
              value={tickCount.toLocaleString()}
              sub="signed packets this session"
              info="Packets that passed signature, timestamp and nonce checks since the backend started."
            />
            <Stat
              className="p-5"
              label="Delivery"
              value={health ? `${(health.delivery * 100).toFixed(1)}%` : '—'}
              sub={health ? `${health.received} of ${health.expected} expected` : 'needs a few packets'}
              info="Packets received compared with the number the ESP32 should have sent at one every 2 seconds, over the visible history."
            />
            <Stat
              className="p-5"
              label="Rejected"
              value={recent.rejected}
              sub="last 10 minutes"
              info="Packets dropped for a bad signature, stale timestamp, reused nonce or invalid data."
            />
            <Stat
              className="p-5"
              label="Physical alerts"
              value={recent.physical}
              sub="last 10 minutes"
              info="Readings that left their quiet zone and crossed the z-score threshold."
            />
          </div>
        </div>
      </section>

      {/* Sensor tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {SENSOR_KEYS.map((k) => (
          <SensorTile
            key={k}
            sensor={k}
            points={sensorHistory[k]}
            flagged={Boolean(analysis?.isAnomaly?.[k])}
            isolated={analysis?.spoofResults?.[k]?.isSpoofing === true}
            live={isLive}
            active={focus === k}
            onSelect={() => setFocus(k)}
          />
        ))}
      </div>

      {/* Explorer + detector */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Panel
          className="xl:col-span-2"
          title={`${SENSORS[focus].label} · last ${Math.max(1, Math.round((health?.spanMinutes || 0)))} min`}
          subtitle={SENSORS[focus].describe}
          info="The solid line is the reading. The dashed line is its baseline (average of the previous 59 readings). The shaded band is the quiet zone — baseline ± the deadband — where the detector ignores changes. Red dots mark readings the backend flagged."
          actions={
            <Segmented
              label="Sensor"
              value={focus}
              onChange={setFocus}
              options={SENSOR_KEYS.map((k) => ({ value: k, label: SENSORS[k].short }))}
            />
          }
        >
          <SensorTrendChart sensor={focus} points={sensorHistory[focus]} height={260} />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 mt-3 text-xs text-ink-2">
            <span className="flex items-center gap-1.5"><span className="w-4 h-0.5 rounded" style={{ background: theme.series[focus] }} />Reading</span>
            <span className="flex items-center gap-1.5"><span className="w-4 border-t border-dashed" style={{ borderColor: theme.baseline }} />Baseline</span>
            <span className="flex items-center gap-1.5"><span className="w-4 h-2.5 rounded-sm" style={{ background: theme.zone }} />Quiet zone (±{SENSORS[focus].deadband} {SENSORS[focus].unit}, default)</span>
            <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{ background: theme.status.critical }} />Flagged reading</span>
          </div>
        </Panel>
        <DetectorPanel
          zScores={zScores}
          threshold={thresholds?.spoof}
          analysis={analysis}
          hasReading={Boolean(latestReading)}
        />
      </div>

      <EventFeed alerts={alerts} />
    </div>
  );
}
