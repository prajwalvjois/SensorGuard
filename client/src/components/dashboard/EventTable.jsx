import { Fragment, useState } from 'react';
import { format } from 'date-fns';
import { ChevronRight, ChevronDown, CheckCheck, ShieldCheck } from 'lucide-react';
import clsx from 'clsx';
import { SENSORS } from '../../lib/sensors';
import {
  EVENT_CATEGORIES, SEVERITY, eventCategory, rejectionReason, verdictOf, alertTime,
} from '../../lib/analysis';
import { StatusPill, EmptyState, toneClasses, useNow, ago } from '../ui/primitives';

export function eventSummary(alert) {
  const cat = eventCategory(alert);
  if (cat === 'replay' || cat === 'rejected') return rejectionReason(alert).text;
  const z = alert.attackVector?.deviationZScore;
  const label = SENSORS[alert.sensor]?.label || alert.sensor;
  return `${label} moved ${z != null ? `${z.toFixed(1)}σ ` : ''}from its baseline`;
}

const VERDICT_TEXT = {
  isolated: 'Only this sensor moved; the others stayed flat.',
  correlated: 'Other sensors moved with it on average.',
  mixed: 'Some movement on other sensors, but not enough to call it a shared event.',
};

function Detail({ alert }) {
  const cat = eventCategory(alert);
  const meta = EVENT_CATEGORIES[cat];
  const av = alert.attackVector || {};
  const isPacket = cat === 'replay' || cat === 'rejected';
  const verdict = verdictOf(alert);
  const fields = isPacket
    ? [['Reason', rejectionReason(alert).code], ['Signature check', av.hmacStatus || '—'], ['Source', 'MQTT telemetry topic'], ['Severity', SEVERITY[alert.severity]?.label || alert.severity]]
    : [
      ['Sensor', SENSORS[alert.sensor]?.label || alert.sensor],
      ['Deviation', av.deviationZScore != null ? `${av.deviationZScore.toFixed(2)}σ` : '—'],
      ['Other sensors (avg)', av.neighborZScore != null ? `${av.neighborZScore.toFixed(2)}σ` : '—'],
      ['Anomaly score', alert.anomalyScore != null ? `${Math.round(alert.anomalyScore)}/100` : '—'],
      ['Packet signature', av.hmacStatus || '—'],
      ['Severity', SEVERITY[alert.severity]?.label || alert.severity],
    ];
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-6 px-4 py-3 bg-bg/60">
      <div className="text-xs text-ink-2 leading-relaxed space-y-1.5">
        <div className="eyebrow mb-1">What this means</div>
        <p>{meta.explain}</p>
        {isPacket && <p>{rejectionReason(alert).text}.</p>}
        {verdict && <p>{VERDICT_TEXT[verdict]}</p>}
      </div>
      <dl className="grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-2.5">
        {fields.map(([k, v]) => <div key={k} className="kv"><dt>{k}</dt><dd className="font-mono !text-xs">{v}</dd></div>)}
      </dl>
    </div>
  );
}

/** Grafana-like table panel body for alerts. */
export default function EventTable({ alerts, onAck, compact = false, emptyText }) {
  const now = useNow(5000);
  const [open, setOpen] = useState(null);

  if (!alerts.length) {
    return (
      <EmptyState icon={ShieldCheck} title={emptyText || 'No events'}>
        Alerts appear when a sensor leaves its normal range or a packet fails validation.
      </EmptyState>
    );
  }

  return (
    <div className="overflow-auto h-full">
      <table className="w-full text-xs">
        <thead className="sticky top-0 bg-surface z-10">
          <tr className="text-left border-b border-line-soft">
            {!compact && <th className="w-7" />}
            <th className="font-medium text-accent px-2 py-1.5">Time</th>
            <th className="font-medium text-accent px-2 py-1.5">Kind</th>
            {!compact && <th className="font-medium text-accent px-2 py-1.5">Severity</th>}
            <th className="font-medium text-accent px-2 py-1.5">Source</th>
            <th className="font-medium text-accent px-2 py-1.5 w-full">Summary</th>
            {onAck && <th className="font-medium text-accent px-2 py-1.5 text-right">Status</th>}
          </tr>
        </thead>
        <tbody>
          {alerts.map((a) => {
            const c = EVENT_CATEGORIES[eventCategory(a)];
            const t = alertTime(a);
            const isOpen = open === a._id;
            const sev = SEVERITY[a.severity] || SEVERITY.info;
            return (
              <Fragment key={a._id}>
                <tr
                  className={clsx('border-b border-line-soft hover:bg-raised/70', !compact && 'cursor-pointer', isOpen && 'bg-raised/70')}
                  onClick={compact ? undefined : () => setOpen(isOpen ? null : a._id)}
                >
                  {!compact && <td className="pl-2 text-ink-3">{isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</td>}
                  <td className="px-2 py-1.5 whitespace-nowrap">
                    <span className="font-mono num text-ink">{t ? format(t, 'HH:mm:ss') : '—'}</span>
                    <span className="text-ink-3 ml-2">{ago(t, now)}</span>
                  </td>
                  <td className="px-2 py-1.5 whitespace-nowrap"><StatusPill tone={c.tone}>{c.short}</StatusPill></td>
                  {!compact && (
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-ink-2"><span className={`w-1.5 h-1.5 rounded-full ${toneClasses(sev.tone).dot}`} />{sev.label}</span>
                    </td>
                  )}
                  <td className="px-2 py-1.5 whitespace-nowrap text-ink-2">{SENSORS[a.sensor]?.label || a.sensor}</td>
                  <td className="px-2 py-1.5 text-ink-2 max-w-0 truncate">{eventSummary(a)}</td>
                  {onAck && (
                    <td className="px-2 py-1 text-right whitespace-nowrap">
                      {a.isAcknowledged ? (
                        <span className="inline-flex items-center gap-1 text-ink-3"><CheckCheck size={13} />Acknowledged</span>
                      ) : (
                        <button type="button" className="btn h-6 px-2 text-xs" onClick={(e) => { e.stopPropagation(); onAck(a._id); }}>Acknowledge</button>
                      )}
                    </td>
                  )}
                </tr>
                {isOpen && (
                  <tr className="border-b border-line-soft"><td colSpan={7} className="p-0"><Detail alert={a} /></td></tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
