import { useLocation, useNavigate } from 'react-router-dom';
import { Bell, Moon, Sun, Menu, Clock, LayoutGrid, Star } from 'lucide-react';
import { format } from 'date-fns';
import clsx from 'clsx';
import useStore from '../../store/useStore';
import { useTelemetryStatus } from '../../hooks/useTelemetryStatus';
import { usePrefs, TIME_WINDOWS } from '../../lib/theme';
import { StatusDot, useNow, ago } from '../ui/primitives';
import { NAV } from './Sidebar';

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
  const sidebarOpen = usePrefs((s) => s.sidebarOpen);
  const toggleSidebar = usePrefs((s) => s.toggleSidebar);
  const windowPoints = usePrefs((s) => s.windowPoints);
  const setWindowPoints = usePrefs((s) => s.setWindowPoints);

  const page = NAV.find((n) => n.path === location.pathname) || NAV[0];
  const tone = isLive ? 'good' : !isConnected ? 'critical' : lastTelemetryAt ? 'warn' : 'info';

  return (
    <header
      className={clsx(
        'fixed top-0 right-0 z-30 h-12 flex items-center gap-2 px-3 border-b border-line-soft bg-surface transition-[left] duration-200',
        sidebarOpen ? 'left-56' : 'left-14',
      )}
    >
      <button type="button" className="btn-ghost w-8 px-0" onClick={toggleSidebar} aria-label="Toggle sidebar" title="Toggle sidebar">
        <Menu size={17} />
      </button>

      <div className="flex items-center gap-2 min-w-0 text-[14px]">
        <LayoutGrid size={15} className="text-ink-3 shrink-0" />
        <span className="text-ink-2 hidden sm:inline">SensorGuard</span>
        <span className="text-ink-3 hidden sm:inline">/</span>
        <span className="text-ink font-medium truncate">{page.label}</span>
        <Star size={14} className="text-ink-3 ml-1 hidden md:block" />
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <div className="hidden md:flex items-center gap-2 h-8 px-2.5 rounded-[3px] border border-line text-xs" role="status">
          <StatusDot tone={tone} pulse={isLive} />
          <span className="text-ink">{label}</span>
          {lastTelemetryAt && <span className="text-ink-3 num">· {ago(lastTelemetryAt, now)}</span>}
        </div>

        <label className="flex items-center h-8 rounded-[3px] border border-line text-[13px] text-ink pl-2.5 gap-1.5 bg-bg" title="Time range for charts and analytics">
          <Clock size={14} className="text-ink-2" />
          <select
            value={windowPoints}
            onChange={(e) => setWindowPoints(Number(e.target.value))}
            className="bg-transparent outline-none cursor-pointer pr-2 h-full"
            aria-label="Time range"
          >
            {TIME_WINDOWS.map((w) => <option key={w.value} value={w.value}>{w.label}</option>)}
          </select>
        </label>

        <div className="hidden lg:flex items-center h-8 px-2.5 rounded-[3px] border border-line text-xs text-ink-2 gap-1.5">
          <span className="text-status-good">Live</span>
          <span className="font-mono num">{format(now, 'HH:mm:ss')}</span>
        </div>

        <button type="button" className="btn-ghost w-8 px-0" onClick={toggleTheme}
          title={theme === 'dark' ? 'Light theme' : 'Dark theme'} aria-label="Toggle colour theme">
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>

        <button type="button" className="btn-ghost w-8 px-0 relative"
          onClick={() => { markAllRead(); navigate('/alerts'); }}
          aria-label={`Events${unreadCount ? `, ${unreadCount} unread` : ''}`} title="Events">
          <Bell size={16} />
          {unreadCount > 0 && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-status-critical" />}
        </button>
      </div>
    </header>
  );
}
