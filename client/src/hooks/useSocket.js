import { useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import useStore from '../store/useStore';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || undefined;

let socketInstance = null;

export const useSocket = () => {
  const socketRef = useRef(null);
  const {
    token, isAuthenticated,
    setConnected, setConnectionStatus,
    updateReading, setTelemetrySnapshot, setThreshold,
    addAlert, setInitialAlerts,
  } = useStore();

  const connect = useCallback(() => {
    if (!isAuthenticated || !token) return;
    if (socketRef.current?.connected) return;

    setConnectionStatus('connecting');

    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: 10,
      timeout: 10000,
    });

    socketRef.current = socket;
    socketInstance = socket;

    socket.on('connect', () => {
      console.log('[Socket] Connected:', socket.id);
      setConnected(true);
    });

    socket.on('disconnect', (reason) => {
      console.log('[Socket] Disconnected:', reason);
      setConnected(false);
    });

    socket.on('connect_error', (err) => {
      console.error('[Socket] Error:', err.message);
      setConnectionStatus('error');
    });

    socket.io.on('reconnect_attempt', () => setConnectionStatus('connecting'));

    // ─── Data Events ────────────────────────────────────────────────────
    socket.on('sensorReading', (packet) => {
      updateReading(packet);
    });

    socket.on('telemetrySnapshot', setTelemetrySnapshot);
    socket.on('rejectionBurst', useStore.getState().receivePacketWarning);
    socket.on('thresholdUpdated', ({ key, value }) => setThreshold(key, value));

    socket.on('newAlert', (alert) => {
      addAlert(alert);
    });

    socket.on('initialAlerts', (alerts) => {
      setInitialAlerts(alerts);
    });

    return socket;
  }, [isAuthenticated, token, setConnected, setConnectionStatus, updateReading, setTelemetrySnapshot, setThreshold, addAlert, setInitialAlerts]);

  useEffect(() => {
    const socket = connect();
    return () => {
      if (socket) {
        socket.io.removeAllListeners('reconnect_attempt');
        socket.removeAllListeners();
        socket.disconnect();
        socketInstance = null;
        socketRef.current = null;
        setConnected(false);
      }
    };
  }, [connect, setConnected]);

  return socketRef;
};

/**
 * Emit events to the server from anywhere in the app.
 * Use via getSocket().emit(...) outside of React components.
 */
export const getSocket = () => socketInstance;

/**
 * Update anomaly detection thresholds.
 */
export const updateThreshold = (key, value) => {
  socketInstance?.emit('updateThreshold', { key, value });
};
