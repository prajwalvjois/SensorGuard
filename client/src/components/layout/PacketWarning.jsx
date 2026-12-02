import { ShieldAlert, X } from 'lucide-react';
import useStore from '../../store/useStore';

export default function PacketWarning() {
  const warning = useStore(state => state.packetWarning);
  const dismiss = useStore(state => state.dismissPacketWarning);
  if (!warning) return null;

  const { demo, total, duplicates, windowMs, detectedAt } = warning;
  return (
    <aside role="alert" aria-atomic="true" className="fixed right-4 top-24 z-50 flex max-w-sm gap-3 rounded-xl border border-amber-400 bg-amber-50 p-4 text-amber-950 shadow-xl">
      <ShieldAlert size={22} className="shrink-0" aria-hidden="true" />
      <div>
        <h2 className="font-bold">{demo ? 'Demo · Packet rejection warning' : 'Packet rejection warning'}</h2>
        <p className="mt-1 text-sm">
          {demo ? 'Example' : 'Detected'} at {new Date(detectedAt).toLocaleTimeString()}.
          {' '}{total} packets rejected within {windowMs / 1000} seconds.
        </p>
        <p className="mt-1 text-sm">{duplicates} duplicates · {total - duplicates} other validation failures</p>
      </div>
      <button type="button" onClick={dismiss} aria-label="Dismiss packet warning" className="self-start rounded p-1 hover:bg-amber-100">
        <X size={18} />
      </button>
    </aside>
  );
}
