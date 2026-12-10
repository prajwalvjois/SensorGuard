import { SENSORS, SENSOR_KEYS } from '../../lib/sensors';
import { Panel, StatusPill } from '../ui/primitives';
import { useChartTheme } from '../../lib/theme';

/**
 * What the backend detector sees right now: each sensor's z-score against the
 * alert threshold. A z-score is only produced once a reading leaves its quiet zone.
 */
export default function DetectorPanel({ zScores, threshold, analysis, hasReading }) {
  const theme = useChartTheme();
  const limit = threshold || 2.5;
  const scale = limit * 2;
  const primary = analysis?.primaryAttack;

  return (
    <Panel
      title="Detector view"
      subtitle="Deviation score per sensor"
      info="The backend compares each new reading with the average of its last 59. If it moved more than the deadband, it scores how unusual the move is (z-score, in standard deviations). A score past the marker raises an alert and sounds the ESP32 buzzer."
      className="h-full"
    >
      <div className="space-y-4">
        {SENSOR_KEYS.map((k) => {
          const z = zScores?.[k] ?? 0;
          const over = z > limit;
          const pct = Math.min(1, z / scale) * 100;
          return (
            <div key={k}>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="flex items-center gap-2 text-ink-2">
                  <span className="w-2 h-2 rounded-sm" style={{ background: theme.series[k] }} />
                  {SENSORS[k].label}
                </span>
                <span className="font-mono num text-ink">
                  {hasReading ? `${z.toFixed(2)}σ` : '—'}
                </span>
              </div>
              <div className="relative h-2 rounded-full bg-line-soft">
                <div
                  className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-500"
                  style={{ width: `${pct}%`, background: over ? theme.status.critical : theme.series[k] }}
                />
                <div className="absolute -top-1 -bottom-1 w-0.5 rounded bg-ink-2" style={{ left: '50%' }} title={`Alert threshold ${limit}σ`} />
              </div>
            </div>
          );
        })}
        <div className="flex justify-between text-2xs text-ink-3 font-mono">
          <span>0σ</span>
          <span>threshold {limit}σ</span>
          <span>{scale}σ+</span>
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-line-soft text-xs leading-relaxed text-ink-2">
        {!hasReading ? (
          'Waiting for readings.'
        ) : primary ? (
          <div className="space-y-2">
            <StatusPill tone={primary.isSpoofing ? 'serious' : 'warn'}>
              {primary.isSpoofing ? 'Isolated deviation' : 'Multi-sensor event'}
            </StatusPill>
            <p>
              <span className="text-ink font-medium">{SENSORS[primary.sensor]?.label}</span> moved {primary.zScore.toFixed(1)}σ.
              {primary.isSpoofing
                ? ' The other sensors stayed flat, which points to tampering with this one sensor.'
                : ' Other sensors moved too, which points to a real change in the room.'}
            </p>
          </div>
        ) : (
          'Every sensor is inside its quiet zone, so nothing is being scored.'
        )}
      </div>
    </Panel>
  );
}
