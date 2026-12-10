import { useLocation, useNavigate } from 'react-router-dom';
import { Bell, Moon, Sun } from 'lucide-react';
import { format } from 'date-fns';
import useStore from '../../store/useStore';
import { useTelemetryStatus } from '../../hooks/useTelemetryStatus';
import { usePrefs } from '../../lib/theme';
import { StatusDot, useNow, ago } from '../ui/primitives';

const titles = {
  '/dashboard': 'Overview',
  '/sensors': 'Sensors',
  '/analytics': 'Analytics',
  '/alerts': 'Events',
  '/settings': 'Settings',
};

export default function Header() {
  const location = useLocation();
  const navigate = useNavigate();
  const now = useNow();
  const { isLive, label } = useTelemetryStatus();
  const lastTelemetryAt = useStore((s) => s.lastTelemetryAt);
  const isConnected = useStore((s) => s.isConnected);
  const unreadCount = useStore((s) => s.unreadCount);
  const markAllRead = useStore((s) => s.markAllRead);
  const theme = usePrefs((s) => s.theme);
  const toggleTheme = usePrefs((s) => s.toggleTheme);

  const tone = isLive ? 'good' : !isConnected ? 'critical' : lastTelemetryAt ? 'warn' : 'info';

  return (
    <header className="fixed top-0 right-0 left-56 z-30 h-14 flex items-center gap-4 px-6 border-b border-line-soft bg-bg/85 backdrop-blur">
      <div className="flex items-center gap-2 text-[13px] min-w-0">
        <span className="text-ink-3">SensorGuard</span>
        <span className="text-ink-3">/</span>
        <span className="text-ink font-medium truncate">{titles[location.pathname] || 'Overview'}</span>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <div className="hidden md:flex items-center gap-2 h-8 px-3 rounded-md border border-line-soft bg-surface text-xs" role="status">
          <StatusDot tone={tone} pulse={isLive} />
          <span className="text-ink">{label}</span>
          {lastTelemetryAt && (
            <span className="text-ink-3 num">· last packet {ago(lastTelemetryAt, now)}</span>
          )}
        </div>

        <div className="hidden lg:block h-8 px-3 leading-8 rounded-md text-xs font-mono text-ink-2 num">
          {format(now, 'HH:mm:ss')} <span className="text-ink-3">{format(now, 'dd MMM')}</span>
        </div>

        <button
          type="button"
          className="btn-ghost w-8 px-0"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          aria-label="Toggle colour theme"
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>

        <button
          type="button"
          className="btn-ghost w-8 px-0 relative"
          onClick={() => { markAllRead(); navigate('/alerts'); }}
          title="Open events"
          aria-label={`Events${unreadCount ? `, ${unreadCount} unread` : ''}`}
        >
          <Bell size={16} />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-status-critical ring-2 ring-bg" />
          )}
        </button>
      </div>
    </header>
  );
}
