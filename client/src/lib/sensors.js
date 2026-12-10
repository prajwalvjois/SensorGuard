import { Thermometer, Droplets, Sun, AudioLines } from 'lucide-react';

export const SENSOR_KEYS = ['temperature', 'humidity', 'light', 'sound'];

// Deadbands match the backend defaults in server/.env.example. The backend does not
// send its configured values, so these are labelled as defaults wherever they are shown.
export const SENSORS = {
  temperature: {
    key: 'temperature',
    label: 'Temperature',
    short: 'Temp',
    unit: '°C',
    decimals: 1,
    icon: Thermometer,
    hardware: 'DHT22',
    pin: 'GPIO 15',
    range: '−40 to 80 °C',
    accuracy: '±0.5 °C',
    deadband: 3,
    describe: 'Air temperature from the DHT22.',
  },
  humidity: {
    key: 'humidity',
    label: 'Humidity',
    short: 'Hum',
    unit: '%',
    decimals: 1,
    icon: Droplets,
    hardware: 'DHT22',
    pin: 'GPIO 15',
    range: '0 to 100 %RH',
    accuracy: '±2 %RH',
    deadband: 8,
    describe: 'Relative humidity from the DHT22.',
  },
  light: {
    key: 'light',
    label: 'Light',
    short: 'Light',
    unit: 'ADC',
    decimals: 0,
    icon: Sun,
    hardware: 'LDR module',
    pin: 'GPIO 34 · ADC1',
    range: '0 to 4095 counts',
    accuracy: 'Uncalibrated',
    deadband: 150,
    describe: 'Inverted 12-bit LDR reading; higher means brighter.',
  },
  sound: {
    key: 'sound',
    label: 'Sound',
    short: 'Sound',
    unit: 'ADC',
    decimals: 0,
    icon: AudioLines,
    hardware: 'KY-038',
    pin: 'GPIO 35 · ADC1',
    range: '0 to 4095 counts',
    accuracy: 'Uncalibrated',
    deadband: 3000,
    describe: 'Peak-to-peak 12-bit amplitude over each 2 s interval.',
  },
};

export const SAMPLE_INTERVAL_MS = 2000;
export const BASELINE_WINDOW = 60;

export function formatValue(sensor, value, { withUnit = false } = {}) {
  if (value == null || !Number.isFinite(value)) return '—';
  const meta = SENSORS[sensor];
  const text = value.toLocaleString(undefined, {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  });
  return withUnit ? `${text} ${meta.unit}` : text;
}

export function formatDelta(sensor, value) {
  if (value == null || !Number.isFinite(value)) return '—';
  const meta = SENSORS[sensor];
  const text = Math.abs(value).toFixed(meta.decimals);
  if (Number(text) === 0) return `±${text}`;
  return `${value > 0 ? '+' : '−'}${text}`;
}
