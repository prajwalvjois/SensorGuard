import { useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const usePrefs = create(
  persist(
    (set) => ({
      theme: 'dark',
      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),
    }),
    { name: 'sg-ui' },
  ),
);

export function useApplyTheme() {
  const theme = usePrefs((s) => s.theme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
}

// Categorical series colours, validated for CVD separation and contrast on each
// mode's surface (temperature, humidity, light, sound in that order).
const SERIES = {
  dark: { temperature: '#e76624', humidity: '#338ced', light: '#d28e05', sound: '#9887ef' },
  light: { temperature: '#f47230', humidity: '#257de0', light: '#f2a600', sound: '#6a4ce2' },
};

const CHROME = {
  dark: {
    surface: '#161a20',
    grid: '#262b33',
    axis: '#3a414c',
    tick: '#7a8391',
    ink: '#e6e8eb',
    ink2: '#a0a7b1',
    zone: 'rgba(160,167,177,0.10)',
    baseline: '#a0a7b1',
    accent: '#849aff',
    // diverging ramp for correlation: negative pole, neutral, positive pole
    negative: '#eb6263',
    neutral: '#2a3039',
    positive: '#338ced',
  },
  light: {
    surface: '#ffffff',
    grid: '#eceef2',
    axis: '#c9ced6',
    tick: '#6b7480',
    ink: '#14171c',
    ink2: '#525a66',
    zone: 'rgba(82,90,102,0.08)',
    baseline: '#525a66',
    accent: '#4052c8',
    negative: '#dc3c3d',
    neutral: '#eef0f3',
    positive: '#257de0',
  },
};

export const STATUS_HEX = {
  good: '#0aac23',
  warn: '#fbb315',
  serious: '#f18a59',
  critical: '#dc3c3d',
  info: '#8c96a5',
};

export function useChartTheme() {
  const theme = usePrefs((s) => s.theme);
  return { mode: theme, series: SERIES[theme], ...CHROME[theme], status: STATUS_HEX };
}

// Linear blend between two hex colours, t in [0, 1].
export function mix(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
