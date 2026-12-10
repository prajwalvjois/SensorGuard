import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import PacketWarning from './PacketWarning';

export default function Layout() {
  const { pathname } = useLocation();
  return (
    <div className="min-h-screen">
      <Sidebar />
      <Header />
      <PacketWarning />
      <main className="ml-56 pt-14 min-h-screen">
        <div key={pathname} className="max-w-[1480px] mx-auto px-6 py-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
