import { ShieldAlert, X } from 'lucide-react';
import useStore from '../../store/useStore';

export default function PacketWarning() {
  const warning = useStore((state) => state.packetWarning);
  const dismiss = useStore((state) => state.dismissPacketWarning);
  if (!warning) return null;

  const { demo, total, duplicates, windowMs, detectedAt } = warning;
  return (
    <aside
      role="alert"
      aria-atomic="true"
      className="fixed right-5 top-[56px] z-50 w-[360px] rounded-[3px] border border-status-warn/40 bg-raised shadow-pop overflow-hidden"
    >
      <div className="h-0.5 bg-status-warn" />
      <div className="flex gap-3 p-4">
        <ShieldAlert size={18} className="shrink-0 text-status-warn mt-0.5" aria-hidden="true" />
        <div className="flex-1 min-w-0">
          <h2 className="text-[13px] font-semibold text-ink">
            {demo ? 'Preview · ' : ''}Burst of rejected packets
          </h2>
          <p className="mt-1 text-xs text-ink-2 leading-relaxed">
            {total} packets failed validation within {windowMs / 1000} s
            ({demo ? 'example at' : 'detected at'} {new Date(detectedAt).toLocaleTimeString()}).
            Someone may be injecting or replaying traffic on the broker.
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-md bg-surface border border-line-soft px-2.5 py-1.5">
              <dt className="text-2xs text-ink-3">Replays</dt>
              <dd className="text-sm font-semibold num text-ink">{duplicates}</dd>
            </div>
            <div className="rounded-md bg-surface border border-line-soft px-2.5 py-1.5">
              <dt className="text-2xs text-ink-3">Other failures</dt>
              <dd className="text-sm font-semibold num text-ink">{total - duplicates}</dd>
            </div>
          </dl>
        </div>
        <button type="button" onClick={dismiss} aria-label="Dismiss packet warning" className="btn-ghost h-7 w-7 px-0 self-start">
          <X size={15} />
        </button>
      </div>
    </aside>
  );
}
