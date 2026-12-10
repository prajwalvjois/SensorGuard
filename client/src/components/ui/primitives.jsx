import { useState, useRef, useEffect } from 'react';
import { Info, CheckCircle2, AlertTriangle, AlertOctagon, AlertCircle, Circle, ChevronDown, ChevronRight } from 'lucide-react';
import { AreaChart, Area, ResponsiveContainer, YAxis } from 'recharts';
import clsx from 'clsx';
import { usePrefs, useChartTheme } from '../../lib/theme';

// ─── Panel (Grafana-style: centred title, flat border) ──────────────────────
export function Panel({ title, info, actions, children, className, bodyClassName, height, flush = false }) {
  return (
    <section className={clsx('gpanel', className)} style={height ? { height } : undefined}>
      {(title || actions) && (
        <header className="gpanel-title relative">
          <span className="truncate">{title}</span>
          {info && <InfoHint text={info} />}
          {actions && <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">{actions}</div>}
        </header>
      )}
      <div className={clsx(!flush && 'px-2.5 pb-2.5', 'flex-1 min-h-0', bodyClassName)}>{children}</div>
    </section>
  );
}

// ─── Collapsible row (like Grafana dashboard rows) ──────────────────────────
export function Row({ id, title, count, children, className }) {
  const collapsed = usePrefs((s) => Boolean(s.collapsed[id]));
  const toggle = usePrefs((s) => s.toggleRow);
  return (
    <div className={clsx('space-y-2', className)}>
      <button
        type="button"
        onClick={() => toggle(id)}
        aria-expanded={!collapsed}
        className="flex items-center gap-1.5 text-[14px] font-medium text-ink hover:text-accent transition-colors py-1"
      >
        {collapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
        {title}
        {collapsed && count != null && <span className="text-xs text-ink-3 font-normal">({count} panels)</span>}
      </button>
      {!collapsed && children}
    </div>
  );
}

// ─── Info hint ──────────────────────────────────────────────────────────────
export function InfoHint({ text }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        className="text-ink-3 hover:text-ink transition-colors"
        aria-label="What does this show?"
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={(e) => e.stopPropagation()}
      >
        <Info size={12} strokeWidth={2} />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute left-1/2 -translate-x-1/2 top-5 z-50 w-72 rounded-[3px] border border-line bg-raised px-3 py-2 text-xs leading-relaxed text-ink-2 font-normal normal-case tracking-normal text-left shadow-lg"
        >
          {text}
        </span>
      )}
    </span>
  );
}

// ─── Status ─────────────────────────────────────────────────────────────────
const TONE = {
  good: { dot: 'bg-status-good', wash: 'bg-status-good/10 border-status-good/30', icon: CheckCircle2, text: 'text-status-good' },
  warn: { dot: 'bg-status-warn', wash: 'bg-status-warn/10 border-status-warn/35', icon: AlertTriangle, text: 'text-status-warn' },
  serious: { dot: 'bg-status-serious', wash: 'bg-status-serious/10 border-status-serious/35', icon: AlertCircle, text: 'text-status-serious' },
  critical: { dot: 'bg-status-critical', wash: 'bg-status-critical/10 border-status-critical/35', icon: AlertOctagon, text: 'text-status-critical' },
  info: { dot: 'bg-status-info', wash: 'bg-status-info/10 border-status-info/30', icon: Circle, text: 'text-status-info' },
};

export function toneClasses(tone) {
  return TONE[tone] || TONE.info;
}

export function StatusPill({ tone = 'info', children, className }) {
  const t = toneClasses(tone);
  const Icon = t.icon;
  return (
    <span className={clsx('inline-flex items-center gap-1.5 h-[22px] px-2 rounded-[3px] border text-xs font-medium text-ink whitespace-nowrap', t.wash, className)}>
      <Icon size={12} className={t.text} strokeWidth={2.25} />
      {children}
    </span>
  );
}

export function StatusDot({ tone = 'info', pulse = false, className }) {
  return <span className={clsx('inline-block w-2 h-2 rounded-full', toneClasses(tone).dot, pulse && 'pulse-dot', className)} />;
}

// ─── Stat panel: big value coloured by threshold, optional sparkline ────────
export function StatPanel({ title, info, value, unit, sub, tone, spark, sparkColor, height = 120, className }) {
  const theme = useChartTheme();
  const color = tone ? theme.status[tone] : theme.ink;
  const line = sparkColor || color;
  return (
    <Panel title={title} info={info} height={height} className={className} flush>
      <div className="relative h-full overflow-hidden">
        {spark?.length > 1 && (
          <div className="absolute inset-x-0 bottom-0 h-[42%] pointer-events-none">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={spark.map((v, i) => ({ i, v }))} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                <YAxis hide domain={['dataMin', 'dataMax']} />
                <Area dataKey="v" stroke={line} strokeWidth={1.5} fill={line} fillOpacity={0.12} isAnimationActive={false} dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
        <div className={clsx('relative h-full flex flex-col items-center px-2 text-center', spark?.length > 1 ? 'justify-start pt-1' : 'justify-center pb-3')}>
          <div className="flex items-baseline gap-1 leading-none">
            <span className="text-[32px] font-medium num tracking-tight" style={{ color }}>{value}</span>
            {unit && <span className="text-base" style={{ color }}>{unit}</span>}
          </div>
          {sub && <div className="text-xs text-ink-2 mt-1.5 truncate max-w-full">{sub}</div>}
        </div>
      </div>
    </Panel>
  );
}

// ─── Gauge: 240° arc with a threshold ring, Grafana style ───────────────────
export function Gauge({ value, min = 0, max = 100, thresholds, format = (v) => Math.round(v), unit, size = 150 }) {
  const theme = useChartTheme();
  const steps = thresholds || [
    { at: min, tone: 'good' },
    { at: min + (max - min) * 0.75, tone: 'warn' },
    { at: max, tone: 'critical' },
  ];
  const clamp = (v) => Math.max(min, Math.min(max, v));
  const frac = (v) => (clamp(v) - min) / (max - min);
  const start = -210;
  const sweep = 240;
  const r = size * 0.38;
  const cx = size / 2;
  const cy = size * 0.52;
  const pt = (f, rad) => {
    const a = ((start + sweep * f) * Math.PI) / 180;
    return [cx + rad * Math.cos(a), cy + rad * Math.sin(a)];
  };
  const arc = (f0, f1, rad) => {
    const [x0, y0] = pt(f0, rad);
    const [x1, y1] = pt(f1, rad);
    const large = (f1 - f0) * sweep > 180 ? 1 : 0;
    return `M ${x0} ${y0} A ${rad} ${rad} 0 ${large} 1 ${x1} ${y1}`;
  };
  const v = value ?? min;
  let tone = steps[0].tone;
  for (const s of steps) if (v >= s.at) tone = s.tone;
  const color = value == null ? theme.tick : theme.status[tone];
  const f = value == null ? 0 : frac(v);

  return (
    <svg viewBox={`0 0 ${size} ${size * 0.82}`} className="w-full h-full" role="img" aria-label={`${format(v)}${unit || ''}`}>
      {steps.map((s, i) => {
        const next = steps[i + 1]?.at ?? max;
        if (next <= s.at && i < steps.length - 1) return null;
        return <path key={i} d={arc(frac(s.at), frac(i === steps.length - 1 ? max : next), r + 9)} stroke={theme.status[s.tone]} strokeWidth={3} fill="none" />;
      })}
      <path d={arc(0, 1, r)} stroke={theme.grid} strokeWidth={12} fill="none" />
      {f > 0.002 && <path d={arc(0, f, r)} stroke={color} strokeWidth={12} fill="none" />}
      <text x={cx} y={cy + 6} textAnchor="middle" fontSize={size * 0.17} fontWeight={500} fill={color} style={{ fontVariantNumeric: 'tabular-nums' }}>
        {value == null ? '—' : format(v)}{unit && <tspan fontSize={size * 0.09}>{unit}</tspan>}
      </text>
    </svg>
  );
}

// ─── Horizontal bar gauge ───────────────────────────────────────────────────
export function BarGauge({ label, value, max, display, color, mark, swatch }) {
  const theme = useChartTheme();
  const pct = Math.max(0, Math.min(1, (value || 0) / max)) * 100;
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="flex items-center gap-1.5 text-ink-2">
          {swatch && <span className="w-2.5 h-2.5 rounded-[2px]" style={{ background: swatch }} />}
          {label}
        </span>
        <span className="font-mono num" style={{ color }}>{display}</span>
      </div>
      <div className="relative h-4 rounded-[2px]" style={{ background: theme.grid }}>
        <div className="absolute inset-y-0 left-0 rounded-[2px] transition-[width] duration-500" style={{ width: `${pct}%`, background: color, opacity: 0.85 }} />
        {mark != null && <div className="absolute -top-0.5 -bottom-0.5 w-0.5" style={{ left: `${(mark / max) * 100}%`, background: theme.ink }} />}
      </div>
    </div>
  );
}

// ─── Segmented control ──────────────────────────────────────────────────────
export function Segmented({ options, value, onChange, label }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} data-active={value === o.value}
          className="seg-item" onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ─── Variable pill (dropdown) ───────────────────────────────────────────────
export function VarSelect({ label, value, onChange, options }) {
  return (
    <label className="var-pill">
      <span className="var-label">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

// ─── Empty state ────────────────────────────────────────────────────────────
export function EmptyState({ icon: Icon = Info, title, children, className }) {
  return (
    <div className={clsx('h-full flex flex-col items-center justify-center text-center gap-1.5 py-6 px-4', className)}>
      <Icon size={18} className="text-ink-3" strokeWidth={1.75} />
      <p className="text-[13px] text-ink-2">{title}</p>
      {children && <p className="text-xs text-ink-3 max-w-sm leading-relaxed">{children}</p>}
    </div>
  );
}

// ─── Dashboard toolbar row under the top bar ────────────────────────────────
export function Toolbar({ children, right }) {
  return (
    <div className="flex flex-wrap items-center gap-2 mb-3">
      {children}
      {right && <div className="ml-auto flex items-center gap-2">{right}</div>}
    </div>
  );
}

// ─── Time helpers ───────────────────────────────────────────────────────────
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(Date.now);
  const ref = useRef();
  useEffect(() => {
    ref.current = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(ref.current);
  }, [intervalMs]);
  return now;
}

export function ago(ms, now = Date.now()) {
  if (ms == null) return '—';
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.floor(m / 60)}h ago`;
}
