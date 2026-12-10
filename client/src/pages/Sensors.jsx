import { useMemo, useState } from 'react';
import useStore from '../store/useStore';
import { SENSORS, SENSOR_KEYS, formatValue, formatDelta, BASELINE_WINDOW } from '../lib/sensors';
import { sensorSummary, dewPoint, streamHealth } from '../lib/analysis';
import { useChartTheme, usePrefs } from '../lib/theme';
import { Panel, Row, StatPanel, Gauge, VarSelect, Toolbar } from '../components/ui/primitives';
import SensorTrendChart from '../components/charts/SensorTrendChart';

function SensorRow({ sensor, points, windowPoints, analysis }) {
  const meta = SENSORS[sensor];
  const theme = useChartTheme();
  const s = useMemo(() => sensorSummary(points, sensor), [points, sensor]);
  const flagged = analysis?.isAnomaly?.[sensor];
  const isolated = analysis?.spoofResults?.[sensor]?.isSpoofing === true;
  const used = s?.headroomUsed ?? 0;
  const tone = !s ? undefined : flagged || used >= 1 ? 'critical' : used >= 0.75 ? 'warn' : 'good';
  const windowed = useMemo(() => (points || []).slice(-windowPoints), [points, windowPoints]);

  return (
    <Row id={`sn-${sensor}`} title={`${meta.label} · ${meta.hardware} · ${meta.pin}`} count={8}>
      <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
        <StatPanel title="Current" height={110} value={formatValue(sensor, s?.current)} unit={meta.unit} tone={tone}
          sub={flagged ? (isolated ? 'flagged · isolated' : 'flagged') : 'live'} />
        <StatPanel title="Baseline" height={110} value={formatValue(sensor, s?.baseline)} unit={meta.unit}
          sub={`mean of last ${BASELINE_WINDOW - 1}`}
          info={`Average of the previous ${BASELINE_WINDOW - 1} readings — the same baseline the backend detector uses.`} />
        <StatPanel title="Off baseline" height={110} value={s ? formatDelta(sensor, s.deviation) : '—'} unit={meta.unit} tone={tone}
          sub={`quiet zone ±${meta.deadband}`} />
        <StatPanel title="Noise (1σ)" height={110} value={s ? `±${s.noise.toFixed(meta.decimals + 1)}` : '—'} unit={meta.unit}
          sub="last minute"
          info="Typical reading-to-reading wobble over the last minute. A noisy sensor needs a bigger move before it stands out." />
        <StatPanel title="Trend" height={110} value={s ? formatDelta(sensor, s.slopePerMin) : '—'} unit={`${meta.unit}/min`}
          sub={s?.trend.label || '—'} info="Straight-line fit over the last minute, ignoring flagged spikes." />
        <Panel title="Quiet zone used" height={110}
          info="Distance from baseline as a share of the deadband (server default). Past 100% the reading can raise an alert.">
          <Gauge value={s ? Math.min(150, used * 100) : null} max={150} unit="%"
            thresholds={[{ at: 0, tone: 'good' }, { at: 75, tone: 'warn' }, { at: 100, tone: 'critical' }]} />
        </Panel>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-2">
        <Panel title={`${meta.label} (${meta.unit})`} className="xl:col-span-9"
          info="Filled line: reading. Dashed: baseline. Shaded band: quiet zone. Red dots: readings the backend flagged.">
          <SensorTrendChart sensor={sensor} points={windowed} height={220} />
        </Panel>
        <Panel title="Device" className="xl:col-span-3">
          <dl className="h-full flex flex-col justify-center gap-3 px-1">
            {[
              ['Model', meta.hardware], ['Pin', meta.pin], ['Range', meta.range], ['Accuracy', meta.accuracy],
              ['Flagged readings', s ? `${s.anomalies} of ${s.samples}` : '—'],
              ['2-min range', s ? `${formatValue(sensor, s.min)} – ${formatValue(sensor, s.max)} ${meta.unit}` : '—'],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-3 border-b border-line-soft pb-2 last:border-0 text-xs">
                <dt className="text-ink-2">{k}</dt><dd className="font-mono num text-ink text-right">{v}</dd>
              </div>
            ))}
            <div className="flex items-center gap-1.5 text-[11px] text-ink-3">
              <span className="w-2.5 h-2.5 rounded-[2px] shrink-0" style={{ background: theme.series[sensor] }} />{meta.describe}
            </div>
          </dl>
        </Panel>
      </div>
    </Row>
  );
}

export default function Sensors() {
  const sensorHistory = useStore((s) => s.sensorHistory);
  const latestReading = useStore((s) => s.latestReading);
  const thresholds = useStore((s) => s.thresholds);
  const tickCount = useStore((s) => s.tickCount);
  const windowPoints = usePrefs((s) => s.windowPoints);
  const [only, setOnly] = useState('all');
  const analysis = latestReading?.analysis;

  const t = latestReading?.sensors?.temperature?.value;
  const rh = latestReading?.sensors?.humidity?.value;
  const dp = dewPoint(t, rh);
  const health = useMemo(() => streamHealth((sensorHistory.temperature || []).slice(-windowPoints)), [sensorHistory.temperature, windowPoints]);
  const keys = only === 'all' ? SENSOR_KEYS : [only];

  return (
    <div className="space-y-3">
      <Toolbar>
        <VarSelect label="sensor" value={only} onChange={setOnly}
          options={[{ value: 'all', label: 'All' }, ...SENSOR_KEYS.map((k) => ({ value: k, label: SENSORS[k].label }))]} />
        <VarSelect label="node" value="esp32" onChange={() => {}} options={[{ value: 'esp32', label: 'ESP32 DevKit V1' }]} />
      </Toolbar>

      <Row id="sn-env" title="Environment and sampling" count={5}>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          <StatPanel title="Dew point" height={110} value={dp == null ? '—' : dp.toFixed(1)} unit="°C" sub="from temperature + humidity"
            info="The temperature at which the air would start to condense (Magnus formula)." />
          <StatPanel title="Condensation margin" height={110} value={dp == null ? '—' : (t - dp).toFixed(1)} unit="°C"
            tone={dp == null ? undefined : t - dp < 3 ? 'warn' : 'good'}
            sub={dp == null ? '' : t - dp < 3 ? 'condensation likely' : 'comfortable'}
            info="How far the room is above its dew point. Under about 3 °C, cold surfaces may get damp." />
          <StatPanel title="Sample interval" height={110} value={health?.medianInterval ? health.medianInterval.toFixed(2) : '—'} unit="s"
            sub="median · target 2 s" tone={health ? (Math.abs(health.medianInterval - 2) < 0.25 ? 'good' : 'warn') : undefined} />
          <StatPanel title="Accepted packets" height={110} value={tickCount.toLocaleString()} sub="this session" />
          <StatPanel title="Alert threshold" height={110} value={thresholds ? thresholds.spoof : '—'} unit="σ" sub="change under Settings" />
        </div>
      </Row>

      {keys.map((k) => (
        <SensorRow key={k} sensor={k} points={sensorHistory[k]} windowPoints={windowPoints} analysis={analysis} />
      ))}

      <p className="text-xs text-ink-3 px-1">
        Light and sound are raw 12-bit ADC counts. They need calibration against reference instruments before they can be read as lux or dB.
      </p>
    </div>
  );
}
