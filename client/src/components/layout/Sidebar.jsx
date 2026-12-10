import { NavLink, useNavigate } from 'react-router-dom';
import { LayoutGrid, Activity, BarChart3, ListFilter, Settings2, LogOut, ShieldCheck } from 'lucide-react';
import clsx from 'clsx';
import useStore from '../../store/useStore';
import { StatusDot } from '../ui/primitives';

const groups = [
  {
    label: 'Monitor',
    items: [
      { icon: LayoutGrid, label: 'Overview', path: '/dashboard' },
      { icon: Activity, label: 'Sensors', path: '/sensors' },
      { icon: BarChart3, label: 'Analytics', path: '/analytics' },
      { icon: ListFilter, label: 'Events', path: '/alerts', badge: true },
    ],
  },
  {
    label: 'System',
    items: [{ icon: Settings2, label: 'Settings', path: '/settings' }],
  },
];

export default function Sidebar() {
  const navigate = useNavigate();
  const clearAuth = useStore((s) => s.clearAuth);
  const unreadCount = useStore((s) => s.unreadCount);
  const isConnected = useStore((s) => s.isConnected);
  const user = useStore((s) => s.user);

  return (
    <aside className="fixed inset-y-0 left-0 z-40 w-56 flex flex-col border-r border-line-soft bg-surface">
      <div className="h-14 flex items-center gap-2.5 px-4 border-b border-line-soft">
        <div className="w-7 h-7 rounded-md bg-accent/15 flex items-center justify-center">
          <ShieldCheck size={16} className="text-accent" strokeWidth={2.25} />
        </div>
        <div className="leading-tight">
          <div className="text-[13px] font-semibold text-ink tracking-tight">SensorGuard</div>
          <div className="text-2xs text-ink-3">Integrity monitor</div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-5" aria-label="Main">
        {groups.map((g) => (
          <div key={g.label}>
            <div className="eyebrow px-2.5 mb-1.5">{g.label}</div>
            <ul className="space-y-0.5">
              {g.items.map(({ icon: Icon, label, path, badge }) => (
                <li key={path}>
                  <NavLink
                    to={path}
                    className={({ isActive }) => clsx(
                      'relative flex items-center gap-2.5 h-8 px-2.5 rounded-md text-[13px] transition-colors',
                      isActive ? 'bg-raised text-ink font-medium' : 'text-ink-2 hover:text-ink hover:bg-raised/60',
                    )}
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-accent" />}
                        <Icon size={15} strokeWidth={isActive ? 2.25 : 2} className={isActive ? 'text-accent' : ''} />
                        <span className="flex-1">{label}</span>
                        {badge && unreadCount > 0 && (
                          <span className="min-w-[20px] h-[18px] px-1 rounded-full bg-status-critical/15 text-[11px] font-semibold text-ink num flex items-center justify-center">
                            {unreadCount > 99 ? '99+' : unreadCount}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-line-soft p-3 space-y-2">
        <div className="flex items-center gap-2 px-1.5 text-xs text-ink-2">
          <StatusDot tone={isConnected ? 'good' : 'critical'} />
          {isConnected ? 'Backend connected' : 'Backend offline'}
        </div>
        <div className="flex items-center gap-2.5 px-1.5 py-1">
          <div className="w-7 h-7 rounded-full bg-raised border border-line flex items-center justify-center text-xs font-semibold text-ink-2">
            {(user?.name || user?.email || 'A')[0].toUpperCase()}
          </div>
          <div className="flex-1 min-w-0 leading-tight">
            <div className="text-xs font-medium text-ink truncate">{user?.name || user?.email?.split('@')[0] || 'Operator'}</div>
            <div className="text-2xs text-ink-3 capitalize">{user?.role || 'viewer'}</div>
          </div>
          <button
            type="button"
            className="btn-ghost h-7 px-1.5"
            title="Sign out"
            aria-label="Sign out"
            onClick={() => { clearAuth(); navigate('/login'); }}
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
}
