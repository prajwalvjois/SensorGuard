import { useState, useMemo } from 'react';
import { Search } from 'lucide-react';
import useStore from '../store/useStore';
import { alertsAPI } from '../utils/api';
import { SENSORS, SENSOR_KEYS } from '../lib/sensors';
import { EVENT_CATEGORIES, EVENT_ORDER, SEVERITY, eventCategory } from '../lib/analysis';
import { Panel, Row, StatPanel, VarSelect, Toolbar } from '../components/ui/primitives';
import EventTable from '../components/dashboard/EventTable';

export default function Alerts() {
  const alerts = useStore((s) => s.alerts);
  const [cat, setCat] = useState('all');
  const [sev, setSev] = useState('all');
  const [src, setSrc] = useState('all');
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');

  const counts = useMemo(() => {
    const c = Object.fromEntries(EVENT_ORDER.map((k) => [k, 0]));
    for (const a of alerts) { const k = eventCategory(a); if (k in c) c[k]++; }
    return c;
  }, [alerts]);
  const unacked = alerts.filter((a) => !a.isAcknowledged).length;

  const filtered = useMemo(() => alerts.filter((a) => {
    if (cat !== 'all' && eventCategory(a) !== cat) return false;
    if (sev !== 'all' && a.severity !== sev) return false;
    if (src !== 'all' && a.sensor !== src) return false;
    if (status === 'open' && a.isAcknowledged) return false;
    if (status === 'ack' && !a.isAcknowledged) return false;
    if (q && !`${a.title} ${a.description} ${a.sensor}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  }), [alerts, cat, sev, src, status, q]);

  const handleAck = async (id) => {
    try { await alertsAPI.acknowledge(id); } catch {}
    useStore.setState((s) => ({ alerts: s.alerts.map((a) => (a._id === id ? { ...a, isAcknowledged: true } : a)) }));
  };

  const sources = [...new Set(alerts.map((a) => a.sensor).filter(Boolean))];

  return (
    <div className="space-y-3">
      <Toolbar>
        <VarSelect label="kind" value={cat} onChange={setCat}
          options={[{ value: 'all', label: 'All' }, ...EVENT_ORDER.map((k) => ({ value: k, label: EVENT_CATEGORIES[k].short }))]} />
        <VarSelect label="severity" value={sev} onChange={setSev}
          options={[{ value: 'all', label: 'All' }, ...['critical', 'high', 'medium', 'low'].map((k) => ({ value: k, label: SEVERITY[k].label }))]} />
        <VarSelect label="source" value={src} onChange={setSrc}
          options={[{ value: 'all', label: 'All' }, ...[...new Set([...SENSOR_KEYS, ...sources])].map((k) => ({ value: k, label: SENSORS[k]?.label || k }))]} />
        <VarSelect label="status" value={status} onChange={setStatus}
          options={[{ value: 'all', label: 'All' }, { value: 'open', label: 'Unacknowledged' }, { value: 'ack', label: 'Acknowledged' }]} />
        <div className="relative w-64">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
          <input className="input pl-8" placeholder="Search events" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search events" />
        </div>
      </Toolbar>

      <Row id="ev-counts" title="Counts" count={5}>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          {EVENT_ORDER.map((k) => (
            <StatPanel key={k} height={110} title={EVENT_CATEGORIES[k].label} value={counts[k]}
              tone={counts[k] ? EVENT_CATEGORIES[k].tone : 'good'} info={EVENT_CATEGORIES[k].explain}
              sub={cat === k ? 'filtered' : 'held by dashboard'} />
          ))}
          <StatPanel height={110} title="Unacknowledged" value={unacked} tone={unacked ? 'warn' : 'good'} sub={`of ${alerts.length}`} />
        </div>
      </Row>

      <Row id="ev-table" title="Event log" count={1}>
        <Panel title={`Events · ${filtered.length} of ${alerts.length}`} flush height={620}
          info="Every detector alert and rejected packet, newest first (the dashboard keeps the latest 200). Click a row for a plain-language explanation.">
          <EventTable alerts={filtered} onAck={handleAck}
            emptyText={alerts.length === 0 ? 'No events yet' : 'No events match these filters'} />
        </Panel>
      </Row>
    </div>
  );
}
