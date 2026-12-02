import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const MAX_HISTORY = 300;

// ─── Auth Slice ───────────────────────────────────────────────────────────────
const createAuthSlice = (set) => ({
  user: null,
  token: null,
  isAuthenticated: false,
  setAuth: (user, token) => set({ user, token, isAuthenticated: true }),
  clearAuth: () => {
    localStorage.removeItem('sg_token');
    set({ user: null, token: null, isAuthenticated: false, packetWarning: null, lastWarningAt: null });
  },
});

// ─── Connection Slice ─────────────────────────────────────────────────────────
const createConnectionSlice = (set) => ({
  isConnected: false,
  connectionStatus: 'disconnected', // 'connecting' | 'connected' | 'disconnected' | 'error'
  lastHeartbeat: null,
  setConnected: (val) =>
    set({ isConnected: val, connectionStatus: val ? 'connected' : 'disconnected', lastHeartbeat: Date.now() }),
  setConnectionStatus: (status) => set({ connectionStatus: status }),
});

// ─── Sensor Slice ─────────────────────────────────────────────────────────────
const readingState = (packet) => ({
  latestReading: packet,
  anomalyScore: packet?.analysis.anomalyScore ?? 0,
  zScores: packet?.analysis.zScores ?? {},
  correlationMatrix: packet?.analysis.correlationMatrix ?? null,
  hmacStatus: packet?.hmac.status ?? 'WAITING',
});

const createSensorSlice = (set) => ({
  ...readingState(null),
  sensorHistory: { temperature: [], humidity: [], light: [], sound: [] },
  lastTelemetryAt: null,
  thresholds: null,
  tickCount: 0,

  updateReading: (packet) => {
    if (packet.source !== 'esp32' || packet.simulationMode !== false || packet.hmac?.status !== 'VALID') return;
    set((state) => {
      const sensorHistory = { ...state.sensorHistory };
      for (const [sensor, data] of Object.entries(packet.sensors)) {
        const point = {
          value: data.value,
          timestamp: packet.timestamp,
          isAnomaly: packet.analysis.isAnomaly[sensor],
          anomalyScore: packet.analysis.anomalyScore,
        };
        sensorHistory[sensor] = [...sensorHistory[sensor].slice(-MAX_HISTORY + 1), point];
      }
      return {
        ...readingState(packet),
        sensorHistory,
        lastTelemetryAt: Date.now(),
        tickCount: state.tickCount + 1,
      };
    });
  },

  setTelemetrySnapshot: ({ history, latestReading, tickCount, thresholds, serverTime }) => {
    const packet = latestReading?.source === 'esp32' && latestReading.simulationMode === false &&
      latestReading.hmac?.status === 'VALID' ? latestReading : null;
    set({
      ...readingState(packet),
      sensorHistory: history,
      lastTelemetryAt: packet ? Date.now() - Math.max(0, serverTime - packet.receivedAt) : null,
      thresholds,
      tickCount,
    });
  },

  setThreshold: (key, value) => set((state) => ({ thresholds: { ...state.thresholds, [key]: value } })),
});

// ─── Alert Slice ──────────────────────────────────────────────────────────────
const createAlertSlice = (set, get) => ({
  alerts: [],
  unreadCount: 0,
  stats: { total: 0, critical: 0, high: 0, medium: 0, low: 0 },

  addAlert: (alert) => {
    const alerts = [alert, ...get().alerts.slice(0, 199)];
    const stats = { ...get().stats };
    stats.total++;
    if (stats[alert.severity] !== undefined) stats[alert.severity]++;
    set({ alerts, unreadCount: get().unreadCount + 1, stats });
  },

  setInitialAlerts: (alerts) => {
    const stats = { total: 0, critical: 0, high: 0, medium: 0, low: 0 };
    for (const a of alerts) {
      stats.total++;
      if (stats[a.severity] !== undefined) stats[a.severity]++;
    }
    set({ alerts, stats });
  },

  markAllRead: () => set({ unreadCount: 0 }),
  clearAlerts: () => set({ alerts: [], unreadCount: 0, stats: { total: 0, critical: 0, high: 0, medium: 0, low: 0 } }),
});

// ─── UI Slice ─────────────────────────────────────────────────────────────────
const createUISlice = (set) => ({
  packetWarning: null,
  lastWarningAt: null,
  receivePacketWarning: (warning) => set(state => state.lastWarningAt === warning.detectedAt ? state : {
    packetWarning: { ...warning, demo: false }, lastWarningAt: warning.detectedAt,
  }),
  previewPacketWarning: () => set(state => state.packetWarning && !state.packetWarning.demo ? state : {
    packetWarning: { detectedAt: Date.now(), windowMs: 10000, total: 10, duplicates: 3, demo: true },
  }),
  dismissPacketWarning: () => set({ packetWarning: null }),
  sidebarExpanded: false,
  setSidebarExpanded: (val) => set({ sidebarExpanded: val }),
});

// ─── Combined Store ───────────────────────────────────────────────────────────
const useStore = create(
  persist(
    (set, get) => ({
      ...createAuthSlice(set),
      ...createConnectionSlice(set),
      ...createSensorSlice(set, get),
      ...createAlertSlice(set, get),
      ...createUISlice(set),
    }),
    {
      name: 'sg-store',
      partialize: (state) => ({ user: state.user, token: state.token, isAuthenticated: state.isAuthenticated }),
    }
  )
);

export default useStore;
