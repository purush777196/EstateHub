import React from 'react';
import { Outlet } from 'react-router-dom';
import { BrandLogo } from '@/components/common';
import { LanguageSelector, SimulatedBanner, ThemeToggle } from '@/components/ui';

export const AuthLayout: React.FC = () => (
  <div className="flex min-h-screen flex-col bg-gradient-to-br from-[#0F172A] via-slate-900 to-emerald-950 text-white">
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
      <BrandLogo darkText={false} />
      <div className="flex items-center gap-2">
        <LanguageSelector />
        <ThemeToggle />
      </div>
    </header>
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-4 py-8">
      <div className="mb-5 w-full max-w-2xl">
        <SimulatedBanner label="Simulated Authentication — Select any demo role or enter a demo account without real credentials." />
      </div>
      <Outlet />
    </main>
  </div>
);
