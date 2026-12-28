import React from 'react';
import { AppProviders } from '@/app/providers';
import { AppRoutes } from '@/routes/AppRoutes';

export const App: React.FC = () => (
  <AppProviders>
    <AppRoutes />
  </AppProviders>
);

export default App;
