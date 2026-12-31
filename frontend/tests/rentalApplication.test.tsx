import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO_PROPERTIES } from '@/data/properties';
import { RentalApplicationForm } from '@/features/tenant/components/RentalApplicationForm';
import { rentalApplicationService } from '@/features/tenant/services/rentalApplication.service';
import { PropertyDetailsPage } from '@/pages/public/PropertyDetailsPage';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';

const PUBLISHED_RENTAL = DEMO_PROPERTIES.find(
  (p) => p.intent === 'RENT' && p.listingStatus === 'PUBLISHED',
)!;
const FUTURE_MOVE_IN = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);

describe('PR 024 – Rental Application Submission', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.getState().loginAsRole('TENANT');
    usePropertyStore.setState({ rentalApplications: [] });
  });

  it('renders Apply for Rent button on rental PropertyDetailsPage, pre-fills profile, confirms, and prevents duplicates', async () => {
    render(
      <MemoryRouter initialEntries={[`/properties/${PUBLISHED_RENTAL.id}`]}>
        <Routes>
          <Route path="/properties/:id" element={<PropertyDetailsPage />} />
        </Routes>
        <Toaster />
      </MemoryRouter>,
    );

    const applyButton = screen.getByRole('button', { name: /Apply for Rent/i });
    fireEvent.click(applyButton);

    // Pre-filled from tenant profile
    const expectedTenantName = useAuthStore.getState().currentUser?.name ?? 'Vikram Iyer';
    await waitFor(() => {
      expect(screen.getByLabelText(/Applicant Full Name/i)).toHaveValue(expectedTenantName);
    });

    // Reject past move-in date
    fireEvent.change(screen.getByLabelText(/Preferred Move-In Date/i), {
      target: { value: '2020-01-01' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Submit Application/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot be in the past/i);

    // Fix date, add owner message, open confirmation dialog, then confirm submission
    fireEvent.change(screen.getByLabelText(/Preferred Move-In Date/i), {
      target: { value: FUTURE_MOVE_IN },
    });
    fireEvent.change(screen.getByLabelText(/Message to Property Owner/i), {
      target: { value: 'Quiet working professionals seeking 11-month lease.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Submit Application/i }));

    expect(
      await screen.findByRole('region', { name: /Application confirmation dialog/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Confirm Rental Application/i)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Confirm & Submit Application/i }),
    );

    await waitFor(() => {
      expect(usePropertyStore.getState().rentalApplications).toHaveLength(1);
      expect(usePropertyStore.getState().rentalApplications[0]).toMatchObject({
        propertyId: PUBLISHED_RENTAL.id,
        status: 'SUBMITTED',
        ownerId: PUBLISHED_RENTAL.ownerId,
      });
    });

    // Duplicate active application on same rental property is prevented (409)
    const dupRes = await rentalApplicationService.submitApplication(
      {
        propertyId: PUBLISHED_RENTAL.id,
        applicantName: 'Sneha Nair',
        applicantPhone: '+91 98490 55443',
        employmentInfo: 'Product Designer',
        moveInDate: FUTURE_MOVE_IN,
        leaseDurationMonths: 11,
        occupantsCount: 2,
      },
      true,
    );
    expect(dupRes.success).toBe(false);
    expect(dupRes.statusCode).toBe(409);
  });

  it('allows going back to edit from confirmation dialog in RentalApplicationForm', async () => {
    render(
      <>
        <RentalApplicationForm property={PUBLISHED_RENTAL} />
        <Toaster />
      </>,
    );

    const expectedTenantName = useAuthStore.getState().currentUser?.name ?? 'Vikram Iyer';
    await waitFor(() => {
      expect(screen.getByLabelText(/Applicant Full Name/i)).toHaveValue(expectedTenantName);
    });

    fireEvent.click(screen.getByRole('button', { name: /Submit Application/i }));
    expect(await screen.findByText(/Confirm Rental Application/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Back to Edit/i }));
    expect(screen.getByLabelText(/Applicant Full Name/i)).toBeInTheDocument();
  });

  it('calls POST and GET /api/tenant/applications when mock mode is off', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { id: 'api-rapp-1', status: 'SUBMITTED' },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { items: [], count: 0 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    await rentalApplicationService.submitApplication(
      {
        propertyId: '00000000-0000-0000-0000-000000000601',
        applicantName: 'Sneha Nair',
        applicantPhone: '+91 98490 55443',
        employmentInfo: 'Product Designer',
        moveInDate: FUTURE_MOVE_IN,
        leaseDurationMonths: 11,
        occupantsCount: 2,
      },
      false,
    );
    await rentalApplicationService.listApplications(false);

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/tenant/applications'),
      expect.objectContaining({ method: 'POST' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/tenant/applications'),
      expect.objectContaining({ method: 'GET' }),
    );
  });
});
