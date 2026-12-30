import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BuyerVisits } from '@/features/buyer/components/BuyerVisits';
import { visitsService } from '@/features/buyer/services/visits.service';
import { PropertyDetailsPage } from '@/pages/public/PropertyDetailsPage';
import { usePropertyStore } from '@/store/propertyStore';

const FUTURE_DATE = new Date(Date.now() + 8 * 86_400_000).toISOString().slice(0, 10);
const FUTURE_DATE_2 = new Date(Date.now() + 12 * 86_400_000).toISOString().slice(0, 10);

describe('PR 008 – Property Visit Scheduling', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('prevents past-date visit bookings and schedules a visit from PropertyDetailsPage', async () => {
    render(
      <MemoryRouter initialEntries={['/properties/prop-001']}>
        <Routes>
          <Route path="/properties/:id" element={<PropertyDetailsPage />} />
        </Routes>
        <Toaster />
      </MemoryRouter>,
    );

    const dateInput = screen.getByLabelText(/Visit Date/i);
    fireEvent.change(dateInput, { target: { value: '2020-01-01' } });
    fireEvent.click(screen.getByRole('button', { name: /Schedule Visit/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot be in the past/i);

    fireEvent.change(dateInput, { target: { value: FUTURE_DATE } });
    fireEvent.change(screen.getByLabelText(/Available Time Slot/i), {
      target: { value: '02:30 PM' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Schedule Visit/i }));

    expect(await screen.findByText(/Awaiting seller or agent confirmation/i)).toBeInTheDocument();

    // Overlapping slot for the same date & time is rejected with 409
    const overlap = await visitsService.scheduleVisit(
      {
        propertyId: 'prop-001',
        scheduledDate: FUTURE_DATE,
        timeSlot: '02:30 PM',
        visitType: 'IN_PERSON',
      },
      true,
    );
    expect(overlap.success).toBe(false);
    expect(overlap.statusCode).toBe(409);
  });

  it('lists upcoming and completed visits, reschedules, and cancels eligible visits in BuyerVisits', async () => {
    usePropertyStore.setState({
      visits: [
        {
          id: 'vis-upcoming-1',
          propertyId: 'prop-001',
          propertyTitle: '2 BHK Emerald Crest Sky Residences',
          propertyCity: 'Vijayawada',
          buyerId: 'buyer-001',
          buyerName: 'Aarav Reddy',
          hostId: 'seller-001',
          hostName: 'Kiran Seller',
          scheduledDate: FUTURE_DATE,
          timeSlot: '10:30 AM',
          visitType: 'IN_PERSON',
          status: 'CONFIRMED',
          createdAt: '2026-12-30',
        },
        {
          id: 'vis-completed-1',
          propertyId: 'prop-002',
          propertyTitle: '3 BHK Sovereign Residence',
          propertyCity: 'Guntur',
          buyerId: 'buyer-001',
          buyerName: 'Aarav Reddy',
          hostId: 'seller-002',
          hostName: 'Ramesh Owner',
          scheduledDate: '2026-12-20',
          timeSlot: '11:00 AM',
          visitType: 'VIRTUAL',
          status: 'COMPLETED',
          createdAt: '2026-12-15',
        },
      ],
    });

    render(
      <MemoryRouter>
        <BuyerVisits />
        <Toaster />
      </MemoryRouter>,
    );

    expect(await screen.findByTestId('upcoming-visits-count')).toHaveTextContent('1 Upcoming');
    expect(screen.getByTestId('completed-visits-count')).toHaveTextContent('1 History');

    // Switch to Completed & History tab
    fireEvent.click(screen.getByRole('tab', { name: /Completed & History/i }));
    expect(screen.getByText('3 BHK Sovereign Residence')).toBeInTheDocument();
    expect(screen.queryByText('2 BHK Emerald Crest Sky Residences')).not.toBeInTheDocument();

    // Switch back to Upcoming and reschedule
    fireEvent.click(screen.getByRole('tab', { name: /Upcoming \(1\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Reschedule/i }));

    fireEvent.change(screen.getByLabelText(/New Visit Date/i), {
      target: { value: FUTURE_DATE_2 },
    });
    fireEvent.change(screen.getByLabelText(/New Time Slot/i), {
      target: { value: '04:00 PM' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Reschedule Request/i }));

    await waitFor(() => {
      expect(screen.getByText('RESCHEDULED')).toBeInTheDocument();
    });

    // Cancel eligible visit
    fireEvent.click(screen.getByRole('button', { name: /Cancel Visit/i }));

    await waitFor(() => {
      expect(screen.getByTestId('upcoming-visits-count')).toHaveTextContent('0 Upcoming');
      expect(screen.getByTestId('completed-visits-count')).toHaveTextContent('2 History');
    });
  });

  it('calls POST, GET, PATCH reschedule, and PATCH cancel /api/buyer/visits when mock mode is off', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { id: 'api-vis-1', status: 'REQUESTED' },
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
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { id: 'api-vis-1', status: 'RESCHEDULED' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { id: 'api-vis-1', status: 'CANCELLED' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    await visitsService.scheduleVisit(
      {
        propertyId: '00000000-0000-0000-0000-000000000101',
        scheduledDate: FUTURE_DATE,
        timeSlot: '11:00 AM',
        visitType: 'IN_PERSON',
      },
      false,
    );
    await visitsService.listVisits(false);
    await visitsService.rescheduleVisit(
      'api-vis-1',
      { scheduledDate: FUTURE_DATE_2, timeSlot: '04:00 PM' },
      false,
    );
    await visitsService.cancelVisit('api-vis-1', 'Schedule conflict', false);

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/buyer/visits'),
      expect.objectContaining({ method: 'POST' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/buyer/visits'),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('/buyer/visits/api-vis-1/reschedule'),
      expect.objectContaining({ method: 'PATCH' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      4,
      expect.stringContaining('/buyer/visits/api-vis-1/cancel'),
      expect.objectContaining({ method: 'PATCH' }),
    );
  });
});
