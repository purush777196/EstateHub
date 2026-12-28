import React, { useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import * as Icons from 'lucide-react';
import { Bell, ChevronLeft, ChevronRight, Home, LogOut, Menu, Search, X } from 'lucide-react';
import { BrandLogo, Breadcrumbs } from '@/components/common';
import { Avatar, Button, Input, LanguageSelector, SimulatedBanner, ThemeToggle } from '@/components/ui';
import { ROLE_META } from '@/constants';
import { DASHBOARD_NAV } from '@/routes/dashboardNav';
import { useAuthStore } from '@/store/authStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useThemeStore } from '@/store/themeStore';
import type { UserRole } from '@/types';

const iconMap = Icons as unknown as Record<string, React.ComponentType<{ className?: string }>>;

export const DashboardLayout: React.FC<{ role: UserRole }> = ({ role }) => {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');

  const { sidebarCollapsed, toggleSidebar } = useThemeStore();
  const { currentUser, loginAsRole, logout } = useAuthStore();
  const { notifications, markAsRead, markAllAsRead } = useNotificationStore();
  const navigate = useNavigate();
  const location = useLocation();

  const navItems = DASHBOARD_NAV[role];
  const roleInfo = ROLE_META[role];
  const unread = notifications.filter((n) => !n.read).length;

  const breadcrumbs = useMemo(() => {
    const active = navItems.find((n) => n.to === location.pathname);
    return [
      { label: roleInfo.label, to: roleInfo.route },
      ...(active && active.to !== roleInfo.route ? [{ label: active.label }] : []),
    ];
  }, [navItems, location.pathname, roleInfo]);

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!globalSearch.trim()) return;
    navigate(`/buy?q=${encodeURIComponent(globalSearch.trim())}`);
    setGlobalSearch('');
  };

  const todayStr = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const renderSidebarContent = (compact: boolean) => (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
          <BrandLogo compact={compact} />
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Toggle sidebar"
            className="hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:inline-flex dark:hover:bg-slate-800"
          >
            {compact ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {!compact && (
          <div className="mx-3 mt-3 rounded-xl bg-slate-100 p-2.5 dark:bg-slate-800/70">
            <p className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
              Active Workspace
            </p>
            <p className="text-xs font-bold text-slate-900 dark:text-white">{roleInfo.label}</p>
            <p className="text-[10px] text-[#059669]">{roleInfo.teamMember}</p>
          </div>
        )}

        <nav className="mt-3 space-y-1 px-2.5" aria-label="Dashboard Navigation">
          {navItems.map((item) => {
            const IconComp = iconMap[item.iconName] ?? Icons.Circle;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === roleInfo.route}
                onClick={() => setMobileNavOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                    isActive
                      ? 'bg-[#0F172A] text-white shadow-sm dark:bg-[#059669]'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`
                }
              >
                <IconComp className="h-4 w-4 shrink-0" />
                {!compact && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-200 p-3 dark:border-slate-800">
        {!compact && (
          <div className="mb-2">
            <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              Switch Demo Dashboard
            </label>
            <select
              aria-label="Switch demo dashboard role"
              value={role}
              onChange={(e) => {
                const nextRole = e.target.value as UserRole;
                loginAsRole(nextRole);
                navigate(ROLE_META[nextRole].route);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {(Object.keys(ROLE_META) as UserRole[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_META[r].label}
                </option>
              ))}
            </select>
          </div>
        )}
        <Link
          to="/"
          className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Home className="h-4 w-4 shrink-0" />
          {!compact && <span>Public Marketplace</span>}
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] dark:bg-slate-950">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-slate-200 bg-white transition-all duration-200 lg:block dark:border-slate-800 dark:bg-slate-900 ${
          sidebarCollapsed ? 'w-[74px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen overflow-y-auto">
          {renderSidebarContent(sidebarCollapsed)}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 overflow-y-auto bg-white dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation"
              className="absolute top-3 right-3 rounded-lg p-1.5 text-slate-500"
            >
              <X className="h-5 w-5" />
            </button>
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur-md sm:px-6 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open menu"
                className="rounded-xl border border-slate-200 p-2 lg:hidden dark:border-slate-700"
              >
                <Menu className="h-5 w-5" />
              </button>
              <form onSubmit={handleGlobalSearch} className="relative hidden sm:block sm:w-72">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <Input
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  placeholder="Global property search..."
                  className="pl-9"
                />
              </form>
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden text-xs font-medium text-slate-500 md:inline">
                {todayStr}
              </span>
              <LanguageSelector />
              <ThemeToggle />

              {/* Notifications Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((v) => !v);
                    setProfileOpen(false);
                  }}
                  aria-label="Notifications"
                  className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Bell className="h-4 w-4" />
                  {unread > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white">
                      {unread}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-luxury dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        Notifications ({unread} unread)
                      </span>
                      <button
                        type="button"
                        onClick={markAllAsRead}
                        className="text-[11px] font-semibold text-[#059669] hover:underline"
                      >
                        Mark all read
                      </button>
                    </div>
                    <div className="max-h-72 space-y-2 overflow-y-auto">
                      {notifications.slice(0, 8).map((n) => (
                        <div
                          key={n.id}
                          onClick={() => markAsRead(n.id)}
                          className={`cursor-pointer rounded-xl p-2.5 text-xs transition ${
                            n.read
                              ? 'bg-slate-50 text-slate-500 dark:bg-slate-800/40'
                              : 'bg-emerald-50/70 text-slate-900 dark:bg-emerald-950/30 dark:text-white'
                          }`}
                        >
                          <p className="font-semibold">{n.title}</p>
                          <p className="mt-0.5 line-clamp-2 text-[11px]">{n.message}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Profile Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen((v) => !v);
                    setNotifOpen(false);
                  }}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white py-1 pr-2.5 pl-1.5 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
                >
                  <Avatar src={currentUser?.avatar} name={currentUser?.name ?? 'Demo User'} size="sm" />
                  <div className="hidden text-left sm:block">
                    <p className="max-w-[110px] truncate text-xs font-bold text-slate-900 dark:text-white">
                      {currentUser?.name ?? 'Demo User'}
                    </p>
                    <p className="text-[10px] text-[#059669]">{roleInfo.label}</p>
                  </div>
                </button>
                {profileOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-slate-200 bg-white p-2 shadow-luxury dark:border-slate-800 dark:bg-slate-900">
                    <Link
                      to="/profile"
                      onClick={() => setProfileOpen(false)}
                      className="block rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      User Profile
                    </Link>
                    <Link
                      to="/role-select"
                      onClick={() => setProfileOpen(false)}
                      className="block rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      Switch Demo Role
                    </Link>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-1 w-full justify-start text-red-600"
                      onClick={() => {
                        logout();
                        navigate('/login');
                      }}
                    >
                      <LogOut className="h-3.5 w-3.5" /> Sign Out (Demo)
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 p-4 sm:p-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Breadcrumbs items={breadcrumbs} />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Welcome back, <strong className="text-slate-800 dark:text-white">{currentUser?.name ?? 'Guest'}</strong>
            </p>
          </div>
          <SimulatedBanner />
          <Outlet />
        </main>
      </div>
    </div>
  );
};
