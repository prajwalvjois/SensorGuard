import { useEffect, useState } from 'react';
import useStore from '../store/useStore';

const liveTimeoutMs = 8000;

export function useTelemetryStatus() {
  const isConnected = useStore(state => state.isConnected);
  const lastTelemetryAt = useStore(state => state.lastTelemetryAt);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!isConnected) return { isLive: false, label: 'Dashboard disconnected' };
  if (!lastTelemetryAt) return { isLive: false, label: 'Waiting for ESP32 telemetry' };
  if (now - lastTelemetryAt >= liveTimeoutMs) return { isLive: false, label: 'ESP32 telemetry stale' };
  return { isLive: true, label: 'Live ESP32 telemetry' };
}
