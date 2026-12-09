import { useContext, useState, useMemo, useCallback, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { UserContext } from '../../context/UserContext';
import NotificationBell from '../common/NotificationBell';
import {
  LayoutDashboard,
  ClipboardCheck,
  Users,
  BarChart3,
  Folder,
  Target,
  Settings,
  ChevronsLeft,
  ClipboardList,
  FileText,
  Bell,
  Menu,
  X,
  CalendarClock,
} from 'lucide-react';

interface NavLinkItem {
  name: string;
  path: string;
  icon: ReactNode;
}

interface NavGroup {
  label: string;
  items: NavLinkItem[];
}

function AuthLayout({ children }: { children: ReactNode }) {
  const { user, isAdmin } = useContext(UserContext);
  const location = useLocation();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const isActive = useCallback(
    (path: string) => {
      if (path === '/tasks') {
        return (
          location.pathname === '/tasks' ||
          (location.pathname.startsWith('/tasks/') &&
            !location.pathname.startsWith('/tasks/templates'))
        );
      }
      return location.pathname === path || location.pathname.startsWith(`${path}/`);
    },
    [location.pathname]
  );

  const appTitle = 'Cadence';

  const navGroups: NavGroup[] = useMemo(() => {
    if (!user) return [];

    const workspaceItems: NavLinkItem[] = [
      { name: 'Dashboard', path: '/dashboard', icon: <LayoutDashboard className="w-5 h-5" /> },
      { name: 'Focus & Schedule', path: '/schedule', icon: <CalendarClock className="w-5 h-5" /> },
    ];

    const deliveryItems: NavLinkItem[] = [
      {
        name: isAdmin ? 'Tasks' : 'My Tasks',
        path: '/tasks',
        icon: <ClipboardCheck className="w-5 h-5" />,
      },
      { name: 'Projects', path: '/projects', icon: <Folder className="w-5 h-5" /> },
      { name: 'Goals & OKRs', path: '/goals', icon: <Target className="w-5 h-5" /> },
    ];

    if (isAdmin) {
      deliveryItems.push({
        name: 'Templates',
        path: '/tasks/templates',
        icon: <FileText className="w-5 h-5" />,
      });
    }

    const governanceItems: NavLinkItem[] = [
      { name: 'WorkOS', path: '/settings/workos', icon: <Settings className="w-5 h-5" /> },
    ];

    if (isAdmin) {
      governanceItems.push({
        name: 'Users & Teams',
        path: '/users',
        icon: <Users className="w-5 h-5" />,
      });
      governanceItems.push({
        name: 'Reports',
        path: '/reports',
        icon: <BarChart3 className="w-5 h-5" />,
      });
    }

    governanceItems.push({
      name: 'Notifications',
      path: '/settings/notifications',
      icon: <Bell className="w-5 h-5" />,
    });

    return [
      { label: 'Workspace', items: workspaceItems },
      { label: 'Delivery', items: deliveryItems },
      { label: 'Operations', items: governanceItems },
    ];
  }, [user, isAdmin]);

  const closeSidebar = useCallback(() => setIsSidebarOpen(false), []);

  if (!user) {
    return <div className="min-h-screen">{children}</div>;
  }

  const displayRole = user.role || 'Member';

  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-app-bg">
      {/* Mobile Sticky Top Navigation Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between h-14 px-3 sm:px-4 bg-white/95 backdrop-blur-md border-b border-gray-200 md:hidden">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setIsSidebarOpen(true)}
            className="p-2 -ml-1 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30"
            aria-label="Open sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Link to="/" className="flex items-center gap-2 min-w-0">
            <div className="bg-primary p-1.5 rounded-lg shadow-sm shrink-0">
              <ClipboardList className="w-4 h-4 text-white" />
            </div>
            <span className="text-base font-bold text-slate-800 tracking-tight truncate">
              {appTitle}
            </span>
          </Link>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <NotificationBell />
          <Link
            to="/users/profile"
            className="flex items-center p-0.5 rounded-full hover:ring-2 hover:ring-primary/20 transition-all"
            title="Profile Settings"
          >
            {user.profileImageUrl ? (
              <img
                className="h-8 w-8 rounded-full object-cover border border-slate-200"
                src={user.profileImageUrl}
                alt={user.name}
              />
            ) : (
              <div className="h-8 w-8 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs font-bold text-primary">
                {user.name?.charAt(0)?.toUpperCase() || 'U'}
              </div>
            )}
          </Link>
        </div>
      </header>

      {/* Mobile Drawer Overlay Backdrop */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm transition-opacity md:hidden"
          onClick={closeSidebar}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Drawer Container */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 bg-sidebar text-slate-700 flex flex-col transform transition-all duration-200 ease-in-out border-r border-gray-200 shadow-2xl md:shadow-none ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        } ${isSidebarCollapsed ? 'md:w-[72px]' : 'md:w-64'} w-72 sm:w-80`}
      >
        {/* Sidebar Header */}
        <div
          className={`flex items-center ${
            isSidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          } h-14 border-b border-gray-200 bg-white shrink-0`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="bg-primary p-2 rounded-xl shadow-sm shrink-0">
              <ClipboardList className="w-4 h-4 text-white" />
            </div>
            {!isSidebarCollapsed && (
              <Link
                to="/"
                className="text-lg font-bold text-slate-800 tracking-tight truncate"
                onClick={closeSidebar}
              >
                {appTitle}
              </Link>
            )}
          </div>

          <button
            type="button"
            onClick={closeSidebar}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 md:hidden transition-colors"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links List */}
        <nav className="flex-1 px-2.5 py-3 space-y-4 overflow-y-auto custom-scrollbar bg-white">
          {navGroups.map((group) => (
            <div key={group.label}>
              {!isSidebarCollapsed && (
                <div className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((link) => {
                  const active = isActive(link.path);
                  return (
                    <Link
                      key={link.path}
                      to={link.path}
                      onClick={closeSidebar}
                      title={isSidebarCollapsed ? link.name : undefined}
                      className={`group flex items-center gap-3 rounded-xl text-sm font-medium transition-all ${
                        isSidebarCollapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2'
                      } ${
                        active
                          ? 'bg-primary/10 text-primary font-semibold border border-primary/20 shadow-sm'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-transparent'
                      }`}
                    >
                      <span
                        className={`shrink-0 transition-colors ${
                          active ? 'text-primary' : 'text-slate-400 group-hover:text-slate-700'
                        }`}
                      >
                        {link.icon}
                      </span>
                      {!isSidebarCollapsed && <span className="truncate flex-1">{link.name}</span>}
                      {!isSidebarCollapsed && active && (
                        <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Desktop Collapse & User Profile Footer */}
        <div className="border-t border-gray-200 p-2.5 bg-white shrink-0">
          <button
            type="button"
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            className="hidden md:flex items-center justify-center w-full mb-2 p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors border border-gray-200/80"
            title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <ChevronsLeft
              className={`w-4 h-4 transition-transform duration-200 ${
                isSidebarCollapsed ? 'rotate-180' : ''
              }`}
            />
          </button>
          <Link
            to="/users/profile"
            onClick={closeSidebar}
            className={`flex items-center w-full p-2 rounded-xl hover:bg-slate-100 transition-colors ${
              isSidebarCollapsed ? 'justify-center' : 'gap-2.5'
            }`}
            title={isSidebarCollapsed ? user.name : undefined}
          >
            {user.profileImageUrl ? (
              <img
                className="h-8 w-8 rounded-full object-cover shrink-0 border border-slate-200"
                src={user.profileImageUrl}
                alt={`${user.name}'s profile`}
              />
            ) : (
              <div className="h-8 w-8 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-xs font-semibold text-primary shrink-0">
                {user.name?.charAt(0)?.toUpperCase() || 'U'}
              </div>
            )}
            {!isSidebarCollapsed && (
              <div className="flex-1 text-left min-w-0">
                <div className="text-sm font-semibold text-slate-800 truncate">{user.name}</div>
                <div className="text-[11px] text-slate-500 truncate">{displayRole}</div>
              </div>
            )}
          </Link>
        </div>
      </aside>

      {/* Main Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 min-h-screen overflow-x-clip transition-all duration-200 ${
          isSidebarCollapsed ? 'md:ml-[72px]' : 'md:ml-64'
        }`}
      >
        <main className="flex-1 min-w-0">
          <div className="page">
            <div className="page-container py-4 md:py-6">{children}</div>
          </div>
        </main>
      </div>
    </div>
  );
}

export default AuthLayout;
