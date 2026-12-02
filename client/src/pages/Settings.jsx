import { useState } from 'react';
import { motion } from 'framer-motion';
import { Sliders, Cpu, Shield, Save } from 'lucide-react';
import useStore from '../store/useStore';
import { updateThreshold } from '../hooks/useSocket';

function Section({ icon: I, title, children }) {
  return (
    <div className="bg-white/60 backdrop-blur-xl border border-white/80 shadow-lg shadow-slate-200/50 rounded-2xl overflow-hidden">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-slate-200/60 bg-white/40">
        <I size={18} className="text-indigo-600 stroke-[2]"/><span className="text-lg font-extrabold text-slate-800">{title}</span>
      </div>
      <div className="p-6">{children}</div>
    </div>
  );
}

function SliderField({ label, value, min, max, step=0.1, unit, description, disabled, onChange }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-bold text-slate-700">{label}</p>
          {description&&<p className="text-xs text-slate-500 font-medium mt-0.5">{description}</p>}
        </div>
        <span className="font-mono text-base font-black text-indigo-600">{value.toFixed(step<1?1:0)}{unit}</span>
      </div>
      <div className="relative h-2 rounded-full bg-slate-200 shadow-inner">
        <div className="absolute inset-y-0 left-0 rounded-full bg-indigo-500 shadow-sm" style={{ width:`${pct}%` }}/>
        <input type="range" min={min} max={max} step={step} value={value} disabled={disabled} aria-label={label}
          onChange={e=>onChange(parseFloat(e.target.value))}
          className="absolute inset-0 w-full opacity-0 cursor-pointer h-full"/>
      </div>
      <div className="flex justify-between text-xs text-slate-400 font-mono font-semibold"><span>{min}{unit}</span><span>{max}{unit}</span></div>
    </div>
  );
}

const fields = [
  { key: 'spoof', label: 'Anomaly Z-Score', min: 1, max: 5,
    description: 'Minimum Z-score for a reading that crosses the physical deadband.' },
  { key: 'neighborFlat', label: 'Flat Neighbor Z-Score', min: 0.1, max: 2,
    description: 'A deviation is isolated when every other channel is below this value.' },
  { key: 'neighborEvent', label: 'Correlated Neighbor Z-Score', min: 0.5, max: 3,
    description: 'A deviation is correlated when its neighbors average above this value.' },
];

export default function Settings() {
  const { user, isConnected, thresholds } = useStore();
  const [draft, setDraft] = useState({});
  const canEdit = isConnected && user?.role === 'admin';
  const handleSave = () => {
    for (const [key, value] of Object.entries(draft)) updateThreshold(key, value);
    setDraft({});
  };

  return (
    <div className="space-y-8 pb-10 max-w-3xl">
      <div className="border-b border-slate-200 pb-6">
        <h1 className="text-3xl font-black text-slate-800 tracking-tight">Settings</h1>
        <p className="text-sm font-medium text-slate-500 mt-1">Detection thresholds and ESP32 telemetry</p>
      </div>

      <Section icon={Sliders} title="Detection Thresholds">
        {thresholds ? (
          <div className="space-y-8">
            {fields.map(({ key, ...field }) => (
              <SliderField
                key={key}
                {...field}
                unit="σ"
                value={draft[key] ?? thresholds[key]}
                disabled={!canEdit}
                onChange={value => setDraft(previous => ({ ...previous, [key]: value }))}
              />
            ))}
            {canEdit && (
              <motion.button
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white disabled:opacity-50"
                onClick={handleSave}
                disabled={!Object.keys(draft).length}
                whileTap={{ scale: 0.98 }}
              >
                <Save size={16}/> Apply Settings
              </motion.button>
            )}
          </div>
        ) : <p className="text-sm text-slate-500">Waiting for the backend configuration</p>}
      </Section>

      <Section icon={Cpu} title="ESP32 Telemetry">
        <p className="text-sm text-slate-600">
          Configure Wi-Fi, the broker's LAN address and the shared HMAC key in the firmware.
          The ESP32 publishes every two seconds while its clock and MQTT connection are ready.
        </p>
      </Section>

      <Section icon={Shield} title="Active Session">
        <div className="grid grid-cols-2 gap-4 text-sm font-mono">
          {[['User',user?.name||'—'],['Email',user?.email||'—'],['Role',(user?.role||'—').toUpperCase()],['Socket',isConnected ? 'Connected' : 'Disconnected']].map(([k,v])=>(
            <div key={k} className="px-4 py-3 rounded-xl bg-slate-50 border border-slate-100 flex flex-col">
              <p className="text-slate-400 text-xs font-bold uppercase tracking-wider mb-1">{k}</p>
              <p className="text-slate-800 font-bold">{v}</p>
            </div>
          ))}
        </div>
      </Section>

      <p className="text-xs text-slate-400 font-mono font-semibold text-center pt-8 pb-4">SensorGuard v1.0 · IDEA Lab EL Project · AY 2025–26</p>
    </div>
  );
}
