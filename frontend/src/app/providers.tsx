import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AppErrorBoundary } from '@/components/common';

export const AppProviders: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AppErrorBoundary>
    <BrowserRouter>
      {children}
      <Toaster richColors position="top-right" />
    </BrowserRouter>
  </AppErrorBoundary>
);
