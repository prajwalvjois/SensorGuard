import { Shield, Cpu } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import useStore from '../store/useStore';
import { useTelemetryStatus } from '../hooks/useTelemetryStatus';
import SensorCard from '../components/dashboard/SensorCard';
import AnomalyGauge from '../components/dashboard/AnomalyGauge';
import AttackLog from '../components/dashboard/AttackLog';
import LiveTelemetryGraph from '../components/dashboard/LiveTelemetryGraph';

// Top-level metric card
function MetricCard({ icon: Icon, label, value, sub, color = '#00e5ff', trend }) {
  // Use a softer blue for light theme instead of neon cyan
  const displayColor = color === '#00e5ff' ? '#0ea5e9' : color;
  return (
    <div className="bg-white/60 backdrop-blur-xl border border-white/80 shadow-lg shadow-slate-200/50 rounded-2xl p-6">
      <div className="flex items-start justify-between mb-4">
        <div
          className="flex items-center justify-center w-8 h-8 rounded-lg"
          style={{ background: `${displayColor}12`, border: `1px solid ${displayColor}22` }}
        >
          <Icon size={15} color={displayColor} strokeWidth={1.5} />
        </div>
        {trend !== undefined && (
          <span
            className="text-xs font-semibold px-2 py-0.5 rounded shadow-sm"
            style={{
              background: trend > 0 ? '#fee2e2' : '#dcfce7',
              color: trend > 0 ? '#ef4444' : '#22c55e',
            }}
          >
            {trend > 0 ? '+' : ''}{trend}
          </span>
        )}
      </div>
      <p className="text-4xl lg:text-5xl font-black tracking-tight mb-1" style={{ color: displayColor }}>
        {value}
      </p>
      <p className="text-sm font-bold text-slate-500 uppercase tracking-widest">{label}</p>
      {sub && <p className="text-xs text-slate-400 mt-1 font-medium tracking-wide">{sub}</p>}
    </div>
  );
}

export default function Dashboard() {
  const { isLive, label } = useTelemetryStatus();
  const {
    latestReading,
    sensorHistory,
    anomalyScore,
    zScores,
    hmacStatus,
    tickCount,
    previewPacketWarning,
    packetWarning,
  } = useStore();

  const sensors = latestReading?.sensors || {};
  const analysis = latestReading?.analysis || {};

  const lastUpdate = latestReading
    ? formatDistanceToNow(latestReading.timestamp, { addSuffix: true })
    : null;

  return (
    <div className="space-y-4 pb-8">
      {/* ── Header Row ─────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 pb-2">
        <div>
          <h1 className="text-2xl font-black text-slate-800 tracking-tight">Executive Dashboard</h1>
          <p className="text-sm text-slate-500 font-medium">Live operational telemetry and threat heuristics</p>
        </div>
        <span role="status" className={isLive ? 'font-semibold text-emerald-700' : 'font-semibold text-slate-500'}>
          {label}
        </span>
        <button type="button" onClick={previewPacketWarning} disabled={Boolean(packetWarning)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
          Demo packet warning
        </button>
      </div>

      {/* ── Row 1: Live Telemetry & Threat Level ────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-1">
          {latestReading
            ? <AnomalyGauge score={anomalyScore} zScores={zScores} />
            : <div className="card rounded-xl p-5 text-sm text-slate-500">Awaiting anomaly baseline</div>}
        </div>
        
        <div className="lg:col-span-3">
          <LiveTelemetryGraph />
        </div>
      </div>

      {/* ── Row 2: Sensor cards ──────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
        {['temperature', 'humidity', 'light', 'sound'].map((sensor) => (
          <SensorCard
            key={sensor}
            sensor={sensor}
            data={sensorHistory[sensor] || []}
            currentValue={sensors[sensor]?.value}
            zScore={zScores[sensor] || 0}
            isAnomaly={analysis.isAnomaly?.[sensor] || false}
            hmacStatus={hmacStatus}
            isSpoofed={analysis.spoofResults?.[sensor]?.isSpoofing === true}
          />
        ))}
      </div>

      {/* ── Row 3: Logs & Metrics ──────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3">
          <AttackLog />
        </div>
        
        <div className="lg:col-span-1 flex flex-col justify-end gap-6 h-full">
          <MetricCard
            icon={Shield}
            label="HMAC Status"
            value={hmacStatus}
            color={latestReading ? '#10b981' : '#64748b'}
            sub="SHA-256 packet signing"
          />
          <MetricCard
            icon={Cpu}
            label="Sensor Ticks"
            value={tickCount.toLocaleString()}
            color="#6366f1"
            sub={lastUpdate ? `Last device sample ${lastUpdate}` : label}
          />
        </div>
      </div>

      {/* ── System info footer ──────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 rounded-xl text-xs font-mono text-slate-500 bg-white border border-slate-200 mt-6 shadow-sm">
        <span>SESSION · {latestReading?.sessionId?.slice(0, 8) || '--------'}</span>
        <span>SOURCE · ESP32</span>
        <span>PROTOCOL · MQTT + HMAC-SHA256</span>
      </div>
    </div>
  );
}
