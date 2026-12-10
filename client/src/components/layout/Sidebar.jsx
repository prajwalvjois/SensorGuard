import { NavLink, useNavigate } from 'react-router-dom';
import { LayoutGrid, Activity, BarChart3, ListFilter, Settings2, LogOut, ShieldCheck, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import clsx from 'clsx';
import useStore from '../../store/useStore';
import { usePrefs } from '../../lib/theme';
import { StatusDot } from '../ui/primitives';

export const NAV = [
  { icon: LayoutGrid, label: 'Overview', path: '/dashboard' },
  { icon: Activity, label: 'Sensors', path: '/sensors' },
  { icon: BarChart3, label: 'Analytics', path: '/analytics' },
  { icon: ListFilter, label: 'Events', path: '/alerts', badge: true },
  { icon: Settings2, label: 'Settings', path: '/settings' },
];

export default function Sidebar() {
  const navigate = useNavigate();
  const open = usePrefs((s) => s.sidebarOpen);
  const toggleSidebar = usePrefs((s) => s.toggleSidebar);
  const clearAuth = useStore((s) => s.clearAuth);
  const unreadCount = useStore((s) => s.unreadCount);
  const isConnected = useStore((s) => s.isConnected);
  const user = useStore((s) => s.user);

  return (
    <aside
      className={clsx(
        'fixed inset-y-0 left-0 z-40 flex flex-col border-r border-line-soft bg-surface transition-[width] duration-200',
        open ? 'w-56' : 'w-14',
      )}
      aria-label="Sidebar"
    >
      <div className={clsx('h-12 flex items-center border-b border-line-soft shrink-0', open ? 'px-3 gap-2.5' : 'justify-center')}>
        <div className="w-8 h-8 rounded-[3px] bg-accent/15 flex items-center justify-center shrink-0">
          <ShieldCheck size={17} className="text-accent" strokeWidth={2.25} />
        </div>
        {open && <span className="text-[14px] font-semibold tracking-tight text-ink truncate">SensorGuard</span>}
      </div>

      <nav className="flex-1 overflow-y-auto py-2 px-2 space-y-0.5" aria-label="Main">
        {NAV.map(({ icon: Icon, label, path, badge }) => (
          <NavLink
            key={path}
            to={path}
            title={open ? undefined : label}
            className={({ isActive }) => clsx(
              'relative flex items-center h-9 rounded-[3px] text-[13px] transition-colors',
              open ? 'gap-3 px-2.5' : 'justify-center',
              isActive ? 'bg-raised text-ink font-medium' : 'text-ink-2 hover:text-ink hover:bg-raised/60',
            )}
          >
            {({ isActive }) => (
              <>
                {isActive && <span className="absolute left-0 top-1 bottom-1 w-[3px] rounded-r bg-gradient-to-b from-[#f2495c] to-[#ff9830]" />}
                <Icon size={17} strokeWidth={isActive ? 2.25 : 2} />
                {open && <span className="flex-1 truncate">{label}</span>}
                {badge && unreadCount > 0 && (
                  open ? (
                    <span className="min-w-[20px] h-[18px] px-1 rounded-full bg-status-critical text-[11px] font-semibold text-white num flex items-center justify-center">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  ) : (
                    <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-status-critical" />
                  )
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-line-soft p-2 space-y-1">
        <div className={clsx('flex items-center h-8 text-xs text-ink-2', open ? 'gap-2 px-2.5' : 'justify-center')} title={isConnected ? 'Backend connected' : 'Backend offline'}>
          <StatusDot tone={isConnected ? 'good' : 'critical'} />
          {open && (isConnected ? 'Backend connected' : 'Backend offline')}
        </div>
        {open && (
          <div className="flex items-center gap-2.5 px-2.5 py-1.5">
            <div className="w-7 h-7 rounded-full bg-raised border border-line flex items-center justify-center text-xs font-semibold text-ink-2 shrink-0">
              {(user?.name || user?.email || 'A')[0].toUpperCase()}
            </div>
            <div className="flex-1 min-w-0 leading-tight">
              <div className="text-xs font-medium text-ink truncate">{user?.name || user?.email?.split('@')[0] || 'Operator'}</div>
              <div className="text-[11px] text-ink-3 capitalize">{user?.role || 'viewer'}</div>
            </div>
          </div>
        )}
        <button
          type="button"
          className={clsx('btn-ghost w-full', open ? 'justify-start px-2.5' : 'px-0')}
          title="Sign out"
          onClick={() => { clearAuth(); navigate('/login'); }}
        >
          <LogOut size={16} />{open && 'Sign out'}
        </button>
        <button
          type="button"
          className={clsx('btn-ghost w-full', open ? 'justify-start px-2.5' : 'px-0')}
          onClick={toggleSidebar}
          title={open ? 'Collapse sidebar' : 'Expand sidebar'}
          aria-label={open ? 'Collapse sidebar' : 'Expand sidebar'}
        >
          {open ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
          {open && 'Collapse'}
        </button>
      </div>
    </aside>
  );
}
