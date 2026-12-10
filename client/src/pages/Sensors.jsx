import { useMemo } from 'react';
import { format } from 'date-fns';
import { Cpu } from 'lucide-react';
import useStore from '../store/useStore';
import { useTelemetryStatus } from '../hooks/useTelemetryStatus';
import { SENSORS, SENSOR_KEYS, formatValue, formatDelta, BASELINE_WINDOW } from '../lib/sensors';
import { sensorSummary, dewPoint, streamHealth } from '../lib/analysis';
import { useChartTheme } from '../lib/theme';
import { Panel, PageHeader, StatusPill, InfoHint, Stat } from '../components/ui/primitives';
import SensorTrendChart from '../components/charts/SensorTrendChart';

function Row({ label, value, info }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 border-b border-line-soft last:border-0">
      <dt className="text-xs text-ink-2 flex items-center gap-1">{label}{info && <InfoHint text={info} />}</dt>
      <dd className="text-xs font-mono num text-ink text-right">{value}</dd>
    </div>
  );
}

function SensorPanel({ sensor, points, analysis }) {
  const meta = SENSORS[sensor];
  const theme = useChartTheme();
  const s = useMemo(() => sensorSummary(points, sensor), [points, sensor]);
  const flagged = Boolean(analysis?.isAnomaly?.[sensor]);
  const isolated = analysis?.spoofResults?.[sensor]?.isSpoofing === true;
  const tone = !s ? 'info' : flagged ? (isolated ? 'serious' : 'warn') : s.headroomUsed >= 0.75 ? 'warn' : 'good';
  const status = !s ? 'Waiting' : flagged ? (isolated ? 'Isolated jump' : 'Flagged') : s.headroomUsed >= 0.75 ? 'Near limit' : 'Normal';
  const Icon = meta.icon;
  const rate = s ? `${formatDelta(sensor, s.slopePerMin)} ${meta.unit}/min` : '—';

  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-sm" style={{ background: theme.series[sensor] }} />
          {meta.label}
        </span>
      }
      subtitle={`${meta.hardware} · ${meta.pin}`}
      actions={<StatusPill tone={tone}>{status}</StatusPill>}
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_220px] gap-5">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2 mb-2">
            <Icon size={16} className="text-ink-3 self-center" />
            <span className="text-3xl font-semibold tracking-tight num">{formatValue(sensor, s?.current)}</span>
            <span className="text-xs text-ink-3">{meta.unit}</span>
          </div>
          <SensorTrendChart sensor={sensor} points={points} height={200} />
        </div>
        <dl>
          <Row label="Baseline" value={formatValue(sensor, s?.baseline, { withUnit: true })}
            info={`Average of the previous ${BASELINE_WINDOW - 1} readings — the same baseline the backend detector uses.`} />
          <Row label="Off baseline" value={s ? `${formatDelta(sensor, s.deviation)} ${meta.unit}` : '—'} />
          <Row label="Quiet zone" value={`±${meta.deadband} ${meta.unit}`}
            info="Server default deadband. Changes smaller than this never raise an alert, however unusual they are statistically." />
          <Row label="Zone used" value={s ? `${Math.round(s.headroomUsed * 100)}%` : '—'} />
          <Row label="Noise (1σ)" value={s ? `±${s.noise.toFixed(meta.decimals + 1)} ${meta.unit}` : '—'}
            info="Typical reading-to-reading wobble over the last minute. A noisy sensor needs a bigger move before it stands out." />
          <Row label="Trend" value={s ? `${s.trend.label} · ${rate}` : '—'}
            info="Straight-line fit over the last minute, ignoring flagged spikes." />
          <Row label="2-min range" value={s ? `${formatValue(sensor, s.min)} – ${formatValue(sensor, s.max)}` : '—'} />
          <Row label="Flagged" value={s ? `${s.anomalies} of ${s.samples}` : '—'} />
        </dl>
      </div>
      <div className="mt-4 pt-3 border-t border-line-soft grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
        {[['Model', meta.hardware], ['Pin', meta.pin], ['Range', meta.range], ['Accuracy', meta.accuracy]].map(([k, v]) => (
          <div key={k} className="kv"><dt>{k}</dt><dd className="!text-xs">{v}</dd></div>
        ))}
      </div>
    </Panel>
  );
}

export default function Sensors() {
  const sensorHistory = useStore((s) => s.sensorHistory);
  const latestReading = useStore((s) => s.latestReading);
  const thresholds = useStore((s) => s.thresholds);
  const tickCount = useStore((s) => s.tickCount);
  const { label } = useTelemetryStatus();
  const analysis = latestReading?.analysis;

  const t = latestReading?.sensors?.temperature?.value;
  const rh = latestReading?.sensors?.humidity?.value;
  const dp = dewPoint(t, rh);
  const health = useMemo(() => streamHealth(sensorHistory.temperature), [sensorHistory.temperature]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Sensors"
        description={`ESP32 DevKit V1 · ${label}${latestReading ? ` · last sample ${format(latestReading.timestamp, 'HH:mm:ss')}` : ''}`}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel
          title="Derived environment"
          subtitle="Calculated from temperature and humidity"
          info="Dew point is the temperature at which the air would start to condense. The margin is how far the room is above it — a small margin means condensation on cold surfaces is likely."
        >
          <div className="grid grid-cols-2 gap-4">
            <Stat label="Dew point" value={dp == null ? '—' : dp.toFixed(1)} unit="°C" sub="Magnus formula" />
            <Stat label="Condensation margin" value={dp == null ? '—' : (t - dp).toFixed(1)} unit="°C"
              sub={dp == null ? '' : t - dp < 3 ? 'Condensation likely' : 'Comfortable'} />
          </div>
        </Panel>
        <Panel title="Sampling" subtitle="Accepted packets from the node">
          <div className="grid grid-cols-2 gap-4">
            <Stat label="Interval" value={health?.medianInterval ? health.medianInterval.toFixed(2) : '—'} unit="s" sub="median · target 2 s" />
            <Stat label="Accepted" value={tickCount.toLocaleString()} sub="this session" />
          </div>
        </Panel>
        <Panel title="Detector settings" subtitle="Live values from the backend"
          info="Thresholds can be changed by an admin under Settings. Deadbands are fixed in the server's .env file.">
          <div className="grid grid-cols-2 gap-4">
            <Stat label="Alert threshold" value={thresholds ? thresholds.spoof : '—'} unit="σ" sub="z-score to alert" />
            <Stat label="Baseline window" value={BASELINE_WINDOW} unit="readings" sub="≈ 2 minutes" />
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 2xl:grid-cols-2 gap-4">
        {SENSOR_KEYS.map((k) => (
          <SensorPanel key={k} sensor={k} points={sensorHistory[k]} analysis={analysis} />
        ))}
      </div>

      <div className="flex items-center gap-2 text-xs text-ink-3">
        <Cpu size={13} className="shrink-0" />
        Light and sound are raw 12-bit ADC counts. They need calibration against reference instruments before they can be read as lux or dB.
      </div>
    </div>
  );
}
