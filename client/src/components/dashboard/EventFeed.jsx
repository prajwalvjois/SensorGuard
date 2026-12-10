import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { ShieldCheck, ArrowRight } from 'lucide-react';
import { Panel, StatusPill, EmptyState, useNow, ago } from '../ui/primitives';
import { EVENT_CATEGORIES, eventCategory, rejectionReason, alertTime } from '../../lib/analysis';
import { SENSORS } from '../../lib/sensors';

export function eventSummary(alert) {
  const cat = eventCategory(alert);
  if (cat === 'replay' || cat === 'rejected') return rejectionReason(alert).text;
  const z = alert.attackVector?.deviationZScore;
  const label = SENSORS[alert.sensor]?.label || alert.sensor;
  return `${label} moved ${z != null ? z.toFixed(1) + 'σ' : ''} from its baseline`;
}

export default function EventFeed({ alerts, limit = 8 }) {
  const now = useNow(5000);
  const rows = alerts.slice(0, limit);
  return (
    <Panel
      title="Recent events"
      subtitle="Detector alerts and rejected packets"
      flush
      actions={<Link to="/alerts" className="btn-ghost h-7 text-xs">View all <ArrowRight size={13} /></Link>}
      className="h-full"
    >
      {rows.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="No events yet">
          Alerts appear here when a sensor leaves its normal range or a packet fails validation.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line-soft">
          {rows.map((a) => {
            const cat = EVENT_CATEGORIES[eventCategory(a)];
            const t = alertTime(a);
            return (
              <li key={a._id} className="flex items-center gap-3 px-4 py-2.5 text-xs">
                <span className="font-mono text-ink-3 num w-16 shrink-0">{t ? format(t, 'HH:mm:ss') : '—'}</span>
                <StatusPill tone={cat.tone} className="w-[118px] justify-start shrink-0">{cat.short}</StatusPill>
                <span className="text-ink-2 truncate flex-1">{eventSummary(a)}</span>
                <span className="text-ink-3 num shrink-0">{ago(t, now)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
