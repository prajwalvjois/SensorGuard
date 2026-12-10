import { Outlet, useLocation } from 'react-router-dom';
import clsx from 'clsx';
import Sidebar from './Sidebar';
import Header from './Header';
import PacketWarning from './PacketWarning';
import { usePrefs } from '../../lib/theme';

export default function Layout() {
  const { pathname } = useLocation();
  const open = usePrefs((s) => s.sidebarOpen);
  return (
    <div className="min-h-screen">
      <Sidebar />
      <Header />
      <PacketWarning />
      <main className={clsx('pt-12 min-h-screen transition-[margin] duration-200', open ? 'ml-56' : 'ml-14')}>
        <div key={pathname} className="px-4 py-3 max-w-[1800px] mx-auto">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
