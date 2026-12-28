import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { Toaster } from 'sonner';
import { EMICalculator, RentalYieldCalculator } from '@/components/financial';
import { ROLE_META } from '@/constants';
import { AppRoutes } from '@/routes/AppRoutes';
import { useAuthStore } from '@/store/authStore';
import type { UserRole } from '@/types';

function renderAtRoute(route: string, role: UserRole = 'BUYER') {
  useAuthStore.getState().loginAsRole(role);
  return render(
    <MemoryRouter initialEntries={[route]}>
      <AppRoutes />
      <Toaster />
    </MemoryRouter>,
  );
}

describe('EstateHub Routes & Components', () => {
  it('renders public home page with branding and search', async () => {
    renderAtRoute('/');
    const matches = await screen.findAllByText(
      /Discover Verified Luxury Homes/i,
      {},
      { timeout: 8000 },
    );
    expect(matches.length).toBeGreaterThan(0);
  }, 10000);

  it('renders property marketplace and filters', async () => {
    renderAtRoute('/buy');
    const matches = await screen.findAllByText(/Buy Properties/i, {}, { timeout: 8000 });
    expect(matches.length).toBeGreaterThan(0);
  }, 10000);

  it('renders all 12 role dashboards cleanly', async () => {
    const roles = Object.keys(ROLE_META) as UserRole[];
    for (const role of roles) {
      const { unmount } = renderAtRoute(ROLE_META[role].route, role);
      await waitFor(
        () => {
          expect(screen.getAllByText(new RegExp(ROLE_META[role].label, 'i')).length).toBeGreaterThan(0);
        },
        { timeout: 8000 },
      );
      unmount();
    }
  }, 30000);

  it('renders EMI and Rental Yield calculators', () => {
    render(
      <div>
        <EMICalculator defaultPrice={10000000} />
        <RentalYieldCalculator defaultPrice={10000000} defaultRent={40000} />
      </div>,
    );
    expect(screen.getByText(/Home Loan EMI Calculator/i)).toBeInTheDocument();
    expect(screen.getByText(/Rental Yield & ROI Calculator/i)).toBeInTheDocument();
  });
});
