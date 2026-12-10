import { useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// UI preferences only (theme, sidebar, time window, collapsed rows). Kept apart
// from the telemetry store so nothing here touches how data is fetched.
export const usePrefs = create(
  persist(
    (set) => ({
      theme: 'dark',
      sidebarOpen: true,
      windowPoints: 150,
      collapsed: {},
      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      setWindowPoints: (windowPoints) => set({ windowPoints }),
      toggleRow: (id) => set((s) => ({ collapsed: { ...s.collapsed, [id]: !s.collapsed[id] } })),
    }),
    { name: 'sg-ui', version: 2, migrate: (state) => ({ theme: state?.theme === 'light' ? 'light' : 'dark' }) },
  ),
);

export const TIME_WINDOWS = [
  { value: 30, label: 'Last 1 minute', short: '1m' },
  { value: 150, label: 'Last 5 minutes', short: '5m' },
  { value: 300, label: 'Last 10 minutes', short: '10m' },
];

export function useApplyTheme() {
  const theme = usePrefs((s) => s.theme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
}

// Series colours per sensor, validated for colour-blind separation and contrast
// on each theme's panel colour.
const SERIES = {
  dark: { temperature: '#e0742a', humidity: '#5794f2', light: '#bb9509', sound: '#b877d9' },
  light: { temperature: '#e8741c', humidity: '#3274d9', light: '#d9a400', sound: '#8f3bb8' },
};

const STATUS = {
  dark: { good: '#73bf69', warn: '#fade2a', serious: '#ff9830', critical: '#f2495c', info: '#8082a0' },
  light: { good: '#56a64b', warn: '#b88d00', serious: '#e0752d', critical: '#e02f44', info: '#787e8a' },
};

const CHROME = {
  dark: {
    surface: '#181b1f',
    grid: '#2a2d33',
    axis: '#34373e',
    tick: '#8e8f9b',
    ink: '#d6d6e2',
    ink2: '#9697a3',
    zone: 'rgba(204,204,220,0.07)',
    baseline: '#9697a3',
    accent: '#6e9fff',
    negative: '#f2495c',
    neutral: '#22252b',
    positive: '#5794f2',
  },
  light: {
    surface: '#ffffff',
    grid: '#eceef1',
    axis: '#d6d9de',
    tick: '#6c727c',
    ink: '#24292e',
    ink2: '#585e66',
    zone: 'rgba(36,41,46,0.06)',
    baseline: '#585e66',
    accent: '#3d71d9',
    negative: '#e02f44',
    neutral: '#f1f2f4',
    positive: '#3274d9',
  },
};

export function useChartTheme() {
  const theme = usePrefs((s) => s.theme);
  return { mode: theme, series: SERIES[theme], status: STATUS[theme], ...CHROME[theme] };
}

export function mix(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
