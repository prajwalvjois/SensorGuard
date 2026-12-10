import { useState, useRef, useEffect } from 'react';
import { Info, CheckCircle2, AlertTriangle, AlertOctagon, AlertCircle, Circle } from 'lucide-react';
import clsx from 'clsx';

// ─── Panel ──────────────────────────────────────────────────────────────────
export function Panel({ title, subtitle, info, actions, children, className, bodyClassName, flush = false }) {
  return (
    <section className={clsx('panel flex flex-col min-w-0', className)}>
      {(title || actions) && (
        <header className="panel-head">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h2 className="panel-title truncate">{title}</h2>
              {info && <InfoHint text={info} />}
            </div>
            {subtitle && <p className="panel-sub mt-0.5 truncate">{subtitle}</p>}
          </div>
          {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
        </header>
      )}
      <div className={clsx(!flush && 'panel-body', 'flex-1 min-h-0', bodyClassName)}>{children}</div>
    </section>
  );
}

// ─── Info hint (plain-language explanation on hover / focus) ────────────────
export function InfoHint({ text, side = 'bottom' }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        className="text-ink-3 hover:text-ink-2 transition-colors"
        aria-label="What does this show?"
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        <Info size={13} strokeWidth={2} />
      </button>
      {open && (
        <span
          role="tooltip"
          className={clsx(
            'absolute left-1/2 -translate-x-1/2 z-50 w-72 rounded-md border border-line bg-raised px-3 py-2',
            'text-xs leading-relaxed text-ink-2 font-normal normal-case tracking-normal shadow-pop',
            side === 'bottom' ? 'top-5' : 'bottom-5',
          )}
        >
          {text}
        </span>
      )}
    </span>
  );
}

// ─── Status ─────────────────────────────────────────────────────────────────
const TONE = {
  good: { dot: 'bg-status-good', wash: 'bg-status-good/10 border-status-good/25', icon: CheckCircle2, text: 'text-status-good' },
  warn: { dot: 'bg-status-warn', wash: 'bg-status-warn/10 border-status-warn/30', icon: AlertTriangle, text: 'text-status-warn' },
  serious: { dot: 'bg-status-serious', wash: 'bg-status-serious/10 border-status-serious/30', icon: AlertCircle, text: 'text-status-serious' },
  critical: { dot: 'bg-status-critical', wash: 'bg-status-critical/10 border-status-critical/30', icon: AlertOctagon, text: 'text-status-critical' },
  info: { dot: 'bg-status-info', wash: 'bg-status-info/10 border-status-info/25', icon: Circle, text: 'text-status-info' },
};

export function toneClasses(tone) {
  return TONE[tone] || TONE.info;
}

export function StatusPill({ tone = 'info', children, icon = true, size = 'sm', className }) {
  const t = toneClasses(tone);
  const Icon = t.icon;
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full border font-medium text-ink whitespace-nowrap',
        size === 'sm' ? 'h-6 px-2 text-xs' : 'h-7 px-2.5 text-[13px]',
        t.wash,
        className,
      )}
    >
      {icon ? <Icon size={size === 'sm' ? 12 : 14} className={t.text} strokeWidth={2.25} /> : <span className={clsx('w-1.5 h-1.5 rounded-full', t.dot)} />}
      {children}
    </span>
  );
}

export function StatusDot({ tone = 'info', pulse = false, className }) {
  const t = toneClasses(tone);
  return <span className={clsx('inline-block w-2 h-2 rounded-full', t.dot, pulse && 'pulse-dot', className)} />;
}

// ─── Segmented control ──────────────────────────────────────────────────────
export function Segmented({ options, value, onChange, label }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          data-active={value === o.value}
          className="seg-item"
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ─── Meter ──────────────────────────────────────────────────────────────────
// fraction in [0, ∞); marker drawn at `mark` (also a fraction of the track).
export function Meter({ fraction, mark, tone = 'info', height = 6, label }) {
  const t = toneClasses(tone);
  const pct = Math.max(0, Math.min(1, fraction ?? 0)) * 100;
  return (
    <div className="relative w-full rounded-full bg-line-soft overflow-hidden" style={{ height }} role="meter"
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label={label}>
      <div className={clsx('absolute inset-y-0 left-0 rounded-full transition-[width] duration-500', t.dot)} style={{ width: `${pct}%` }} />
      {mark != null && (
        <div className="absolute inset-y-0 w-px bg-ink-2" style={{ left: `${Math.min(1, mark) * 100}%` }} />
      )}
    </div>
  );
}

// ─── Empty state ────────────────────────────────────────────────────────────
export function EmptyState({ icon: Icon = Info, title, children, className }) {
  return (
    <div className={clsx('flex flex-col items-center justify-center text-center gap-2 py-10 px-6', className)}>
      <Icon size={22} className="text-ink-3" strokeWidth={1.75} />
      <p className="text-[13px] font-medium text-ink-2">{title}</p>
      {children && <p className="text-xs text-ink-3 max-w-sm leading-relaxed">{children}</p>}
    </div>
  );
}

// ─── Stat ───────────────────────────────────────────────────────────────────
export function Stat({ label, value, unit, sub, info, className }) {
  return (
    <div className={clsx('flex flex-col gap-1 min-w-0', className)}>
      <div className="flex items-center gap-1.5">
        <span className="eyebrow">{label}</span>
        {info && <InfoHint text={info} />}
      </div>
      <div className="flex items-baseline gap-1">
        <span className="text-2xl font-semibold tracking-tight num text-ink">{value}</span>
        {unit && <span className="text-xs text-ink-3">{unit}</span>}
      </div>
      {sub && <div className="text-xs text-ink-3 truncate">{sub}</div>}
    </div>
  );
}

// ─── Page header ────────────────────────────────────────────────────────────
export function PageHeader({ title, description, actions }) {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between mb-5">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>
        {description && <p className="text-[13px] text-ink-2 mt-1">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
    </div>
  );
}

// ─── Ticking "now" for relative times ───────────────────────────────────────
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
  const h = Math.floor(m / 60);
  return `${h}h ago`;
}
