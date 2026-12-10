import { useState, useMemo, Fragment } from 'react';
import { Search, CheckCheck, ChevronRight, ChevronDown, ShieldCheck, X } from 'lucide-react';
import { format } from 'date-fns';
import clsx from 'clsx';
import useStore from '../store/useStore';
import { alertsAPI } from '../utils/api';
import { SENSORS } from '../lib/sensors';
import {
  EVENT_CATEGORIES, EVENT_ORDER, SEVERITY, eventCategory, rejectionReason, verdictOf, alertTime,
} from '../lib/analysis';
import { PageHeader, Panel, StatusPill, Segmented, EmptyState, toneClasses, useNow, ago } from '../components/ui/primitives';
import { eventSummary } from '../components/dashboard/EventFeed';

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
    ? [
      ['Reason', rejectionReason(alert).code],
      ['Signature check', av.hmacStatus || '—'],
      ['Source', 'MQTT telemetry topic'],
      ['Severity', SEVERITY[alert.severity]?.label || alert.severity],
    ]
    : [
      ['Sensor', SENSORS[alert.sensor]?.label || alert.sensor],
      ['Deviation', av.deviationZScore != null ? `${av.deviationZScore.toFixed(2)}σ` : '—'],
      ['Other sensors (avg)', av.neighborZScore != null ? `${av.neighborZScore.toFixed(2)}σ` : '—'],
      ['Anomaly score', alert.anomalyScore != null ? `${Math.round(alert.anomalyScore)}/100` : '—'],
      ['Packet signature', av.hmacStatus || '—'],
      ['Severity', SEVERITY[alert.severity]?.label || alert.severity],
    ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-6 px-4 py-4 bg-raised/60 border-t border-line-soft">
      <div>
        <div className="eyebrow mb-1.5">What this means</div>
        <p className="text-xs text-ink-2 leading-relaxed">{meta.explain}</p>
        {isPacket && <p className="text-xs text-ink-2 leading-relaxed mt-2">{rejectionReason(alert).text}.</p>}
        {verdict && <p className="text-xs text-ink-2 leading-relaxed mt-2">{VERDICT_TEXT[verdict]}</p>}
      </div>
      <dl className="grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-3">
        {fields.map(([k, v]) => (
          <div key={k} className="kv"><dt>{k}</dt><dd className="font-mono !text-xs">{v}</dd></div>
        ))}
      </dl>
    </div>
  );
}

export default function Alerts() {
  const now = useNow(5000);
  const alerts = useStore((s) => s.alerts);
  const [cat, setCat] = useState('all');
  const [sev, setSev] = useState('all');
  const [openOnly, setOpenOnly] = useState(false);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);

  const counts = useMemo(() => {
    const c = Object.fromEntries(EVENT_ORDER.map((k) => [k, 0]));
    for (const a of alerts) { const k = eventCategory(a); if (k in c) c[k]++; }
    return c;
  }, [alerts]);

  const filtered = useMemo(() => alerts.filter((a) => {
    if (cat !== 'all' && eventCategory(a) !== cat) return false;
    if (sev !== 'all' && a.severity !== sev) return false;
    if (openOnly && a.isAcknowledged) return false;
    if (q && !`${a.title} ${a.description} ${a.sensor}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  }), [alerts, cat, sev, openOnly, q]);

  const handleAck = async (id) => {
    try { await alertsAPI.acknowledge(id); } catch {}
    useStore.setState((s) => ({ alerts: s.alerts.map((a) => (a._id === id ? { ...a, isAcknowledged: true } : a)) }));
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Events"
        description="Every detector alert and rejected packet, newest first. Expand a row for a plain-language explanation."
      />

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {EVENT_ORDER.map((k) => {
          const c = EVENT_CATEGORIES[k];
          const active = cat === k;
          return (
            <button
              key={k}
              type="button"
              onClick={() => setCat(active ? 'all' : k)}
              aria-pressed={active}
              className={clsx('panel p-4 text-left transition-colors hover:border-line', active && 'border-line ring-1 ring-accent/40')}
            >
              <div className="flex items-center gap-2 text-xs text-ink-2">
                <span className={`w-2 h-2 rounded-full ${toneClasses(c.tone).dot}`} />
                {c.label}
              </div>
              <div className="text-2xl font-semibold num mt-1.5">{counts[k]}</div>
              <div className="text-2xs text-ink-3 mt-1 line-clamp-2 leading-relaxed">{c.explain}</div>
            </button>
          );
        })}
      </div>

      <Panel flush>
        <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-line-soft">
          <div className="relative flex-1 min-w-[220px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
            <input className="input pl-9" placeholder="Search events" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search events" />
          </div>
          {cat !== 'all' && (
            <button type="button" className="btn h-8 text-xs" onClick={() => setCat('all')}>
              {EVENT_CATEGORIES[cat].short} only <X size={13} />
            </button>
          )}
          <Segmented
            label="Severity"
            value={sev}
            onChange={setSev}
            options={[{ value: 'all', label: 'Any severity' }, ...['critical', 'high', 'medium', 'low'].map((k) => ({ value: k, label: SEVERITY[k].label }))]}
          />
          <label className="flex items-center gap-2 text-xs text-ink-2 whitespace-nowrap cursor-pointer select-none">
            <input type="checkbox" className="accent-[rgb(var(--accent))]" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />
            Unacknowledged only
          </label>
        </div>

        {filtered.length === 0 ? (
          <EmptyState icon={ShieldCheck} title={alerts.length === 0 ? 'No events yet' : 'No events match these filters'}>
            {alerts.length === 0 ? 'Monitoring is active. Events appear here as soon as something happens.' : 'Clear a filter to see more.'}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-ink-3 border-b border-line-soft">
                  <th className="w-8" />
                  <th className="font-medium px-3 py-2.5">Time</th>
                  <th className="font-medium px-3 py-2.5">Kind</th>
                  <th className="font-medium px-3 py-2.5">Severity</th>
                  <th className="font-medium px-3 py-2.5">Source</th>
                  <th className="font-medium px-3 py-2.5 w-full">Summary</th>
                  <th className="font-medium px-3 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((a) => {
                  const c = EVENT_CATEGORIES[eventCategory(a)];
                  const t = alertTime(a);
                  const isOpen = open === a._id;
                  const sevMeta = SEVERITY[a.severity] || SEVERITY.info;
                  return (
                    <Fragment key={a._id}>
                      <tr
                        className={clsx('border-b border-line-soft cursor-pointer hover:bg-raised/60', isOpen && 'bg-raised/60')}
                        onClick={() => setOpen(isOpen ? null : a._id)}
                      >
                        <td className="pl-4 text-ink-3">{isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="font-mono num text-ink">{t ? format(t, 'HH:mm:ss') : '—'}</div>
                          <div className="text-2xs text-ink-3">{ago(t, now)}</div>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap"><StatusPill tone={c.tone}>{c.short}</StatusPill></td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 text-ink-2">
                            <span className={`w-1.5 h-1.5 rounded-full ${toneClasses(sevMeta.tone).dot}`} />{sevMeta.label}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-ink-2">{SENSORS[a.sensor]?.label || a.sensor}</td>
                        <td className="px-3 py-2.5 text-ink-2 max-w-0 truncate">{eventSummary(a)}</td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          {a.isAcknowledged ? (
                            <span className="inline-flex items-center gap-1 text-ink-3"><CheckCheck size={13} />Acknowledged</span>
                          ) : (
                            <button
                              type="button"
                              className="btn h-7 text-xs"
                              onClick={(e) => { e.stopPropagation(); handleAck(a._id); }}
                            >
                              Acknowledge
                            </button>
                          )}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="border-b border-line-soft">
                          <td colSpan={7} className="p-0"><Detail alert={a} /></td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="px-4 py-2.5 border-t border-line-soft text-2xs text-ink-3">
          Showing {filtered.length} of {alerts.length} events held by the dashboard (most recent 200).
        </div>
      </Panel>
    </div>
  );
}
