import { useState } from 'react';
import { Eye, EyeOff, AlertCircle, ShieldCheck, Fingerprint, Activity, Radio, Check } from 'lucide-react';
import { authAPI } from '../utils/api';
import useStore from '../store/useStore';

const DEFAULT_EMAIL = 'admin@sensorguard.io';
const DEFAULT_PASS = 'Guard@2025';

const features = [
  { icon: Fingerprint, title: 'Signed at the source', text: 'Every packet carries an HMAC-SHA256 signature, a fresh timestamp and a one-time nonce.' },
  { icon: Activity, title: 'Physics-aware detection', text: 'Readings are scored against a rolling baseline only after they leave a physical quiet zone.' },
  { icon: Radio, title: 'Closed loop', text: 'A confirmed anomaly sounds the buzzer on the ESP32 within one sampling cycle.' },
];

// Faint grid of a sensor trace, drawn once — decorative only.
function Trace() {
  const pts = Array.from({ length: 48 }, (_, i) => {
    const y = 60 + Math.sin(i / 3) * 8 + Math.sin(i / 1.3) * 3 + (i === 31 ? -38 : 0);
    return `${i * 12},${y.toFixed(1)}`;
  }).join(' ');
  return (
    <svg viewBox="0 0 564 120" className="w-full h-24" aria-hidden="true">
      {[20, 50, 80, 110].map((y) => <line key={y} x1="0" x2="564" y1={y} y2={y} stroke="rgb(var(--line))" strokeDasharray="2 6" />)}
      <polyline points={pts} fill="none" stroke="rgb(var(--accent))" strokeWidth="1.5" strokeOpacity="0.8" />
      <circle cx={31 * 12} cy={60 + Math.sin(31 / 3) * 8 + Math.sin(31 / 1.3) * 3 - 38} r="4" fill="#f2495c" stroke="rgb(var(--surface))" strokeWidth="2" />
    </svg>
  );
}

export default function Login() {
  const { setAuth } = useStore();
  const [form, setForm] = useState({ email: DEFAULT_EMAIL, password: DEFAULT_PASS });
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [phase, setPhase] = useState('idle'); // 'idle' | 'connecting' | 'authenticated'

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    setPhase('connecting');

    try {
      const { data } = await authAPI.login(form);
      if (data.success) {
        setPhase('authenticated');
        localStorage.setItem('sg_token', data.token);
        localStorage.setItem('sg_user', JSON.stringify(data.user));
        setTimeout(() => setAuth(data.user, data.token), 500);
      }
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'Authentication failed. Check credentials.';
      setError(msg);
      setPhase('idle');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] bg-bg">
      {/* Brand panel */}
      <div className="hidden lg:flex flex-col justify-between p-12 border-r border-line-soft bg-surface">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[3px] bg-accent/15 flex items-center justify-center">
            <ShieldCheck size={18} className="text-accent" strokeWidth={2.25} />
          </div>
          <span className="text-[15px] font-semibold tracking-tight">SensorGuard</span>
        </div>

        <div className="max-w-lg">
          <div className="eyebrow mb-3">Sensor integrity monitor</div>
          <h1 className="text-3xl font-semibold tracking-tight leading-tight text-ink">
            Know that every reading is real — and when it isn’t.
          </h1>
          <p className="text-[14px] text-ink-2 mt-3 leading-relaxed">
            Live telemetry from an ESP32 node, verified packet by packet and checked for physical tampering.
          </p>
          <div className="mt-8 gpanel p-4">
            <Trace />
          </div>
          <ul className="mt-8 space-y-5">
            {features.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3">
                <div className="w-8 h-8 rounded-[3px] border border-line bg-raised flex items-center justify-center shrink-0">
                  <Icon size={15} className="text-ink-2" />
                </div>
                <div>
                  <div className="text-[13px] font-medium text-ink">{title}</div>
                  <div className="text-xs text-ink-3 mt-0.5 leading-relaxed">{text}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-2xs text-ink-3">IDEA Lab project · RV College of Engineering · 2025–26</p>
      </div>

      {/* Form */}
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm gpanel p-8">
          <div className="lg:hidden flex items-center gap-2.5 mb-8">
            <ShieldCheck size={20} className="text-accent" />
            <span className="text-[15px] font-semibold">SensorGuard</span>
          </div>

          {phase === 'authenticated' ? (
            <div className="gpanel p-8 flex flex-col items-center text-center gap-3">
              <div className="w-10 h-10 rounded-full bg-status-good/15 flex items-center justify-center">
                <Check size={20} className="text-status-good" />
              </div>
              <p className="text-[15px] font-semibold">Signed in</p>
              <p className="text-xs text-ink-3">Opening the live session…</p>
            </div>
          ) : (
            <>
              <h2 className="text-xl font-semibold tracking-tight">Sign in</h2>
              <p className="text-[13px] text-ink-2 mt-1 mb-6">Use your operator account to open the monitor.</p>

              <form onSubmit={handleSubmit} className="space-y-4">
                <label className="block">
                  <span className="text-xs font-medium text-ink-2">Email</span>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="input mt-1.5 h-10"
                    placeholder="operator@sensorguard.io"
                    autoComplete="email"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-ink-2">Password</span>
                  <div className="relative mt-1.5">
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      className="input h-10 pr-10"
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      className="absolute right-2 top-1/2 -translate-y-1/2 btn-ghost h-7 w-7 px-0"
                      onClick={() => setShowPass(!showPass)}
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                    >
                      {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </label>

                {error && (
                  <div role="alert" className="flex items-start gap-2 rounded-[3px] border border-status-critical/30 bg-status-critical/10 px-3 py-2.5 text-xs text-ink">
                    <AlertCircle size={14} className="text-status-critical mt-0.5 shrink-0" />
                    {error}
                  </div>
                )}

                <button type="submit" disabled={loading} className="btn-primary w-full h-10">
                  {phase === 'connecting' ? 'Signing in…' : 'Sign in'}
                </button>
              </form>

              <p className="text-xs text-ink-3 mt-6 leading-relaxed">
                Local default: <span className="font-mono text-ink-2">{DEFAULT_EMAIL}</span> /{' '}
                <span className="font-mono text-ink-2">{DEFAULT_PASS}</span>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
