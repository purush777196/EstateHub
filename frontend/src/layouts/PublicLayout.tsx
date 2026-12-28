import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  ChevronDown,
  Heart,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react';
import { BrandLogo } from '@/components/common';
import { Button, LanguageSelector, ThemeToggle } from '@/components/ui';
import { ROLE_META } from '@/constants';
import { useTranslation } from '@/hooks';
import { useAuthStore } from '@/store/authStore';
import { usePreferenceStore } from '@/store/preferenceStore';
import type { UserRole } from '@/types';

export const PublicLayout: React.FC = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const t = useTranslation();
  const navigate = useNavigate();
  const { currentUser, isAuthenticated, loginAsRole, logout } = useAuthStore();
  const { savedPropertyIds, comparePropertyIds } = usePreferenceStore();

  const navItems = [
    { label: t.nav.buy, to: '/buy' },
    { label: t.nav.rent, to: '/rent' },
    { label: t.nav.commercial, to: '/commercial' },
    { label: t.nav.projects, to: '/projects' },
    { label: t.nav.sell, to: '/sell' },
    { label: t.nav.agents, to: '/agents' },
    { label: t.nav.builders, to: '/builders' },
    { label: t.nav.map, to: '/map' },
  ];

  const handleQuickRoleSwitch = (role: UserRole) => {
    loginAsRole(role);
    setRoleMenuOpen(false);
    navigate(ROLE_META[role].route);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] dark:bg-slate-950">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <BrandLogo />

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary Navigation">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-emerald-50 text-[#059669] dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to="/compare"
              className="relative hidden rounded-xl border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 sm:inline-flex dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              aria-label="Compare properties"
            >
              <ArrowLeftRight className="h-4 w-4" />
              {comparePropertyIds.length > 0 && (
                <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#D4AF37] text-[10px] font-bold text-[#0F172A]">
                  {comparePropertyIds.length}
                </span>
              )}
            </Link>

            <Link
              to="/buyer/saved"
              className="relative hidden rounded-xl border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 sm:inline-flex dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              aria-label="Saved properties"
            >
              <Heart className="h-4 w-4" />
              {savedPropertyIds.length > 0 && (
                <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#059669] text-[10px] font-bold text-white">
                  {savedPropertyIds.length}
                </span>
              )}
            </Link>

            <LanguageSelector />
            <ThemeToggle />

            {/* Quick 12-Dashboard Preview Switcher */}
            <div className="relative">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRoleMenuOpen((v) => !v)}
                className="hidden md:inline-flex"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" />
                <span>{currentUser ? ROLE_META[currentUser.role].label : 'Demo Dashboards'}</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </Button>
              {roleMenuOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-2 shadow-luxury dark:border-slate-800 dark:bg-slate-900">
                  <p className="px-2.5 py-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    Simulated 12-Role Switcher
                  </p>
                  <div className="max-h-80 space-y-0.5 overflow-y-auto">
                    {(Object.keys(ROLE_META) as UserRole[]).map((role) => (
                      <button
                        key={role}
                        type="button"
                        onClick={() => handleQuickRoleSwitch(role)}
                        className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <span>{ROLE_META[role].label}</span>
                        <span className="text-[10px] text-slate-400">{ROLE_META[role].route}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {isAuthenticated && currentUser ? (
              <div className="hidden items-center gap-2 sm:flex">
                <Link to={ROLE_META[currentUser.role].route}>
                  <Button variant="secondary" size="sm">
                    Dashboard
                  </Button>
                </Link>
                <Button variant="ghost" size="sm" onClick={logout}>
                  Logout
                </Button>
              </div>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Link to="/login">
                  <Button variant="outline" size="sm">
                    {t.nav.login}
                  </Button>
                </Link>
                <Link to="/register">
                  <Button variant="primary" size="sm">
                    {t.nav.register}
                  </Button>
                </Link>
              </div>
            )}

            <button
              type="button"
              className="rounded-xl border border-slate-200 p-2 lg:hidden dark:border-slate-700"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle mobile menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-4 lg:hidden dark:border-slate-800 dark:bg-slate-950">
            <div className="grid grid-cols-2 gap-2">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl border border-slate-100 px-3 py-2 text-sm font-medium text-slate-700 dark:border-slate-800 dark:text-slate-200"
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <Link to="/login" onClick={() => setMobileOpen(false)}>
                <Button variant="outline" size="sm">
                  Login / Switch Role
                </Button>
              </Link>
              <Link to="/register" onClick={() => setMobileOpen(false)}>
                <Button variant="secondary" size="sm">
                  Register
                </Button>
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-[#0F172A] text-slate-300 dark:border-slate-800">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          <div className="space-y-3">
            <BrandLogo darkText={false} />
            <p className="text-xs leading-relaxed text-slate-400">
              Smart Real Estate Marketplace & Property Management Platform connecting buyers, sellers,
              tenants, owners, agents, builders, and enterprise teams across India.
            </p>
            <p className="text-[11px] text-amber-300/90">
              Simulated Frontend Demo — No real transactions or government checks.
            </p>
          </div>
          <div>
            <h4 className="mb-3 text-sm font-bold text-white">Marketplace</h4>
            <ul className="space-y-2 text-xs">
              <li><Link to="/buy" className="hover:text-emerald-400">Buy Properties</Link></li>
              <li><Link to="/rent" className="hover:text-emerald-400">Rent Homes</Link></li>
              <li><Link to="/commercial" className="hover:text-emerald-400">Commercial & Warehouses</Link></li>
              <li><Link to="/projects" className="hover:text-emerald-400">New Projects</Link></li>
              <li><Link to="/map" className="hover:text-emerald-400">Interactive Map Search</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="mb-3 text-sm font-bold text-white">Platform & Resources</h4>
            <ul className="space-y-2 text-xs">
              <li><Link to="/agents" className="hover:text-emerald-400">Agent Directory</Link></li>
              <li><Link to="/builders" className="hover:text-emerald-400">Builder Directory</Link></li>
              <li><Link to="/blog" className="hover:text-emerald-400">Market Insights Blog</Link></li>
              <li><Link to="/help" className="hover:text-emerald-400">Help Center & FAQ</Link></li>
              <li><Link to="/about" className="hover:text-emerald-400">About EstateHub</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="mb-3 text-sm font-bold text-white">Legal & Support</h4>
            <ul className="space-y-2 text-xs">
              <li><Link to="/contact" className="hover:text-emerald-400">Contact Us</Link></li>
              <li><Link to="/privacy" className="hover:text-emerald-400">Privacy Policy</Link></li>
              <li><Link to="/terms" className="hover:text-emerald-400">Terms & Conditions</Link></li>
              <li><Link to="/role-select" className="hover:text-emerald-400">12-Dashboard Preview</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-800 px-4 py-4 text-center text-xs text-slate-500">
          &copy; {new Date().getFullYear()} EstateHub. Discover. Invest. Live Better.
        </div>
      </footer>
    </div>
  );
};
