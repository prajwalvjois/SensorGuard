import { ArrowUpRight, ArrowDownRight, ArrowRight } from 'lucide-react';
import clsx from 'clsx';
import { SENSORS, formatValue, formatDelta } from '../../lib/sensors';
import { sensorSummary } from '../../lib/analysis';
import { useChartTheme } from '../../lib/theme';
import { StatusPill, Meter, InfoHint } from '../ui/primitives';
import SensorTrendChart from '../charts/SensorTrendChart';

const TREND_ICON = { up: ArrowUpRight, down: ArrowDownRight, steady: ArrowRight };

export default function SensorTile({ sensor, points, flagged, isolated, live, active, onSelect }) {
  const meta = SENSORS[sensor];
  const theme = useChartTheme();
  const s = sensorSummary(points, sensor);
  const TrendIcon = TREND_ICON[s?.trend.dir || 'steady'];
  const used = s?.headroomUsed ?? 0;
  const tone = !s ? 'info' : flagged ? (isolated ? 'serious' : 'warn') : used >= 0.75 ? 'warn' : 'good';
  const status = !s ? 'Waiting' : flagged ? (isolated ? 'Isolated jump' : 'Flagged') : used >= 0.75 ? 'Near limit' : 'Normal';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(); } }}
      aria-pressed={active}
      className={clsx('cursor-pointer',
        'panel text-left p-4 flex flex-col gap-3 transition-colors hover:border-line',
        active && 'border-line ring-1 ring-accent/40',
        !live && s && 'opacity-80',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: theme.series[sensor] }} />
          <span className="text-[13px] font-medium text-ink truncate">{meta.label}</span>
        </div>
        <StatusPill tone={tone}>{status}</StatusPill>
      </div>

      <div className="flex items-end justify-between gap-2">
        <div className="flex items-baseline gap-1">
          <span className="text-[28px] leading-none font-semibold tracking-tight num text-ink">
            {formatValue(sensor, s?.current)}
          </span>
          <span className="text-xs text-ink-3">{meta.unit}</span>
        </div>
        {s && (
          <div className="text-right text-xs leading-tight">
            <div className="flex items-center justify-end gap-1 text-ink-2">
              <TrendIcon size={13} />
              {s.trend.label}
            </div>
            <div className="text-ink-3 num mt-0.5">{formatDelta(sensor, s.deviation)} vs baseline</div>
          </div>
        )}
      </div>

      <div className="-mx-1">
        <SensorTrendChart sensor={sensor} points={(points || []).slice(-90)} height={44} compact />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-2xs text-ink-3">
          <span className="flex items-center gap-1">
            Quiet-zone used
            <InfoHint text={`How far the reading sits from its baseline, as a share of the ${meta.deadband} ${meta.unit} deadband (server default). The detector ignores anything inside it; past 100% the reading can raise an alert.`} />
          </span>
          <span className="num text-ink-2">{s ? `${Math.round(used * 100)}%` : '—'}</span>
        </div>
        <Meter fraction={used} tone={used >= 1 ? 'critical' : used >= 0.75 ? 'warn' : 'good'} label={`${meta.label} quiet zone used`} />
      </div>
    </div>
  );
}
