import { useState } from 'react';
import { Save, RotateCcw } from 'lucide-react';
import useStore from '../store/useStore';
import { updateThreshold } from '../hooks/useSocket';
import { usePrefs } from '../lib/theme';
import { SENSORS, SENSOR_KEYS } from '../lib/sensors';
import { Panel, Row, Segmented } from '../components/ui/primitives';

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
    <div className="space-y-3 max-w-5xl">
      <Row id="st-detector" title="Detector" count={2}>

      <Panel title="Detection thresholds"
        info={canEdit ? 'Changes apply to the live detector for every connected dashboard.' : 'Read-only — sign in as an admin while connected to change these.'}>
        <div className="flex items-center justify-between gap-3 px-1 pb-1 border-b border-line-soft">
          <span className="text-xs text-ink-3">{canEdit ? 'Applies to the live detector for every connected dashboard' : 'Read-only — sign in as an admin while connected'}</span>
          {canEdit && (
            <div className="flex gap-2">
              <button type="button" className="btn h-7 text-xs" onClick={() => setDraft({})} disabled={!Object.keys(draft).length}>
                <RotateCcw size={13} /> Reset
              </button>
              <button type="button" className="btn-primary h-7 text-xs" onClick={handleSave} disabled={!Object.keys(draft).length}>
                <Save size={13} /> Apply
              </button>
            </div>
          )}
        </div>
        <div className="px-1">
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
        </div>
      </Panel>

      <Panel title="Quiet zones" info="Deadbands are set in the server's .env file and are not editable here.">
        <p className="text-xs text-ink-3 leading-relaxed mb-3">
          A reading must move further than its deadband from the baseline before the detector scores it at all.
          These are the defaults the dashboard uses for its quiet-zone shading.
        </p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {SENSOR_KEYS.map((k) => (
            <div key={k} className="kv rounded-[3px] border border-line-soft bg-bg px-3 py-2">
              <dt>{SENSORS[k].label}</dt>
              <dd className="font-mono">±{SENSORS[k].deadband} {SENSORS[k].unit}</dd>
            </div>
          ))}
        </div>
      </Panel>

      </Row>

      <Row id="st-prefs" title="Preferences" count={3}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        <Panel title="Appearance">
          <div className="flex items-center justify-between gap-4 h-full px-1">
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
          <div className="flex items-center justify-between gap-4 h-full px-1">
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
        <dl className="grid grid-cols-2 md:grid-cols-4 gap-4 px-1 py-1">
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

      </Row>

      <p className="text-2xs text-ink-3 text-center pt-2">SensorGuard · IDEA Lab project · 2025–26</p>
    </div>
  );
}
