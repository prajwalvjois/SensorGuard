import { useState } from 'react';
import { Save, RotateCcw } from 'lucide-react';
import useStore from '../store/useStore';
import { updateThreshold } from '../hooks/useSocket';
import { usePrefs } from '../lib/theme';
import { SENSORS, SENSOR_KEYS } from '../lib/sensors';
import { PageHeader, Panel, Segmented } from '../components/ui/primitives';

const fields = [
  {
    key: 'spoof', label: 'Alert threshold', min: 1, max: 5,
    description: 'How unusual a reading must be (in standard deviations) once it leaves its quiet zone before an alert is raised and the buzzer sounds.',
  },
  {
    key: 'neighborFlat', label: 'Flat-neighbour limit', min: 0.1, max: 2,
    description: 'An alert is labelled "isolated" when every other sensor stays below this score.',
  },
  {
    key: 'neighborEvent', label: 'Shared-event level', min: 0.5, max: 3,
    description: 'An alert is labelled "multi-sensor" when the other sensors average above this score.',
  },
];

function Slider({ label, description, value, min, max, step = 0.1, disabled, onChange, changed }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_280px] gap-3 md:gap-8 py-4 border-b border-line-soft last:border-0">
      <div>
        <div className="text-[13px] font-medium text-ink flex items-center gap-2">
          {label}
          {changed && <span className="text-2xs text-accent font-medium">unsaved</span>}
        </div>
        <p className="text-xs text-ink-3 mt-1 leading-relaxed">{description}</p>
      </div>
      <div className="flex items-center gap-3">
        <input
          type="range" min={min} max={max} step={step} value={value} disabled={disabled} aria-label={label}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="flex-1 accent-[rgb(var(--accent))] disabled:opacity-50"
        />
        <span className="w-14 text-right font-mono num text-[13px] text-ink">{value.toFixed(1)}σ</span>
      </div>
    </div>
  );
}

export default function Settings() {
  const user = useStore((s) => s.user);
  const isConnected = useStore((s) => s.isConnected);
  const thresholds = useStore((s) => s.thresholds);
  const previewPacketWarning = useStore((s) => s.previewPacketWarning);
  const packetWarning = useStore((s) => s.packetWarning);
  const theme = usePrefs((s) => s.theme);
  const setTheme = usePrefs((s) => s.setTheme);
  const [draft, setDraft] = useState({});
  const canEdit = isConnected && user?.role === 'admin';

  const handleSave = () => {
    for (const [key, value] of Object.entries(draft)) updateThreshold(key, value);
    setDraft({});
  };

  return (
    <div className="space-y-4 max-w-4xl">
      <PageHeader title="Settings" description="Detector thresholds, appearance and session details." />

      <Panel
        title="Detection thresholds"
        subtitle={canEdit ? 'Changes apply to the live detector for every connected dashboard' : 'Read-only — sign in as an admin while connected to change these'}
        actions={canEdit && (
          <>
            <button type="button" className="btn" onClick={() => setDraft({})} disabled={!Object.keys(draft).length}>
              <RotateCcw size={14} /> Reset
            </button>
            <button type="button" className="btn-primary h-8" onClick={handleSave} disabled={!Object.keys(draft).length}>
              <Save size={14} /> Apply
            </button>
          </>
        )}
        bodyClassName="py-0"
      >
        {thresholds ? (
          fields.map(({ key, ...f }) => (
            <Slider
              key={key}
              {...f}
              value={draft[key] ?? thresholds[key]}
              changed={key in draft}
              disabled={!canEdit}
              onChange={(value) => setDraft((prev) => ({ ...prev, [key]: value }))}
            />
          ))
        ) : (
          <p className="text-xs text-ink-3 py-4">Waiting for the backend configuration.</p>
        )}
      </Panel>

      <Panel
        title="Quiet zones"
        subtitle="Deadbands are set in the server's .env file and are not editable here"
      >
        <p className="text-xs text-ink-3 leading-relaxed mb-3">
          A reading must move further than its deadband from the baseline before the detector scores it at all.
          These are the defaults the dashboard uses for its quiet-zone shading.
        </p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {SENSOR_KEYS.map((k) => (
            <div key={k} className="kv rounded-md border border-line-soft bg-raised px-3 py-2">
              <dt>{SENSORS[k].label}</dt>
              <dd className="font-mono">±{SENSORS[k].deadband} {SENSORS[k].unit}</dd>
            </div>
          ))}
        </div>
      </Panel>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Panel title="Appearance">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-[13px] text-ink">Theme</div>
              <p className="text-xs text-ink-3 mt-0.5">Saved on this browser.</p>
            </div>
            <Segmented
              label="Theme"
              value={theme}
              onChange={setTheme}
              options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }]}
            />
          </div>
        </Panel>

        <Panel title="Notifications">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-[13px] text-ink">Packet rejection warning</div>
              <p className="text-xs text-ink-3 mt-0.5">Shown when 10 packets fail within 10 seconds.</p>
            </div>
            <button type="button" className="btn" onClick={previewPacketWarning} disabled={Boolean(packetWarning)}>
              Preview
            </button>
          </div>
        </Panel>
      </div>

      <Panel title="Session">
        <dl className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            ['Name', user?.name || '—'],
            ['Email', user?.email || '—'],
            ['Role', user?.role || '—'],
            ['Live connection', isConnected ? 'Connected' : 'Disconnected'],
          ].map(([k, v]) => (
            <div key={k} className="kv"><dt>{k}</dt><dd className="truncate">{v}</dd></div>
          ))}
        </dl>
      </Panel>

      <p className="text-2xs text-ink-3 text-center pt-2">SensorGuard · IDEA Lab project · 2025–26</p>
    </div>
  );
}
