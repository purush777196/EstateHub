import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BuyerEnquiries } from '@/features/buyer/components/BuyerEnquiries';
import { enquiriesService } from '@/features/buyer/services/enquiries.service';
import { PropertyDetailsPage } from '@/pages/public/PropertyDetailsPage';

describe('PR 007 – Property Enquiry Management', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('validates and sends a property enquiry with subject and message from PropertyDetailsPage', async () => {
    render(
      <MemoryRouter initialEntries={['/properties/prop-001']}>
        <Routes>
          <Route path="/properties/:id" element={<PropertyDetailsPage />} />
        </Routes>
        <Toaster />
      </MemoryRouter>,
    );

    const submitButton = screen.getByRole('button', { name: /Send Enquiry/i });
    fireEvent.click(submitButton);

    expect(await screen.findByRole('alert')).toHaveTextContent(/Subject must be at least 3/i);

    fireEvent.change(screen.getByLabelText(/Enquiry Subject/i), {
      target: { value: 'Weekend Visit & Brochure' },
    });
    fireEvent.change(screen.getByLabelText(/Enquiry Message/i), {
      target: { value: 'Please share RERA details and confirm Saturday 11 AM availability.' },
    });
    fireEvent.click(submitButton);

    expect(await screen.findByText(/Enquiry routed to/i)).toBeInTheDocument();
  });

  it('lists buyer enquiries with Pending/Responded/Closed badges, search/status filters, and detail modal', async () => {
    render(
      <MemoryRouter>
        <BuyerEnquiries />
        <Toaster />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/My Enquiries \(/i)).toBeInTheDocument();
    expect(screen.getAllByText('Pending').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Responded').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Closed').length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText(/Filter enquiries by status/i), {
      target: { value: 'RESPONDED' },
    });

    await waitFor(() => {
      const pendingBadges = screen
        .queryAllByText('Pending')
        .filter((el) => el.tagName !== 'OPTION');
      expect(pendingBadges).toHaveLength(0);
      expect(screen.getAllByText('Responded').length).toBeGreaterThan(1);
    });

    const viewButtons = screen.getAllByRole('button', { name: /View Details/i });
    fireEvent.click(viewButtons[0]);

    expect(await screen.findByText(/Response History/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Search enquiries/i), {
      target: { value: 'NoSuchEnquiry999' },
    });

    expect(await screen.findByText(/No matching enquiries/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Clear Filters/i }));

    await waitFor(() => {
      expect(screen.queryByText(/No matching enquiries/i)).not.toBeInTheDocument();
    });
  });

  it('calls POST, GET, and GET /:id /api/buyer/enquiries endpoints when mock mode is off', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              id: 'api-enq-1',
              propertyId: '00000000-0000-0000-0000-000000000101',
              propertyTitle: 'Emerald Sky Residence',
              buyerId: 'buyer-1',
              buyerName: 'Aarav',
              buyerEmail: 'aarav@estatehub.demo',
              recipientId: 'agent-1',
              recipientName: 'Vikram Agent',
              recipientRole: 'AGENT',
              subject: 'Floor Plan Request',
              message: 'Please send the 3 BHK floor plan layout.',
              status: 'PENDING',
              responses: [],
              createdAt: '2026-12-30T10:00:00.000Z',
              updatedAt: '2026-12-30T10:00:00.000Z',
            },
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
            data: {
              id: 'api-enq-1',
              propertyId: '00000000-0000-0000-0000-000000000101',
              propertyTitle: 'Emerald Sky Residence',
              buyerId: 'buyer-1',
              buyerName: 'Aarav',
              buyerEmail: 'aarav@estatehub.demo',
              recipientId: 'agent-1',
              recipientName: 'Vikram Agent',
              recipientRole: 'AGENT',
              subject: 'Floor Plan Request',
              message: 'Please send the 3 BHK floor plan layout.',
              status: 'RESPONDED',
              responses: [
                {
                  id: 'rep-1',
                  senderId: 'agent-1',
                  senderName: 'Vikram Agent',
                  senderRole: 'AGENT',
                  message: 'Attached brochure and floor plan.',
                  createdAt: '2026-12-30T11:00:00.000Z',
                },
              ],
              createdAt: '2026-12-30T10:00:00.000Z',
              updatedAt: '2026-12-30T11:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const createRes = await enquiriesService.createEnquiry(
      {
        propertyId: '00000000-0000-0000-0000-000000000101',
        subject: 'Floor Plan Request',
        message: 'Please send the 3 BHK floor plan layout.',
      },
      false,
    );
    expect(createRes.success).toBe(true);
    expect(createRes.data?.recipientRole).toBe('AGENT');

    const listRes = await enquiriesService.listEnquiries(
      { q: 'Floor', status: 'PENDING' },
      false,
    );
    expect(listRes.success).toBe(true);

    const detailRes = await enquiriesService.getEnquiryById('api-enq-1', false);
    expect(detailRes.success).toBe(true);
    expect(detailRes.data?.responses).toHaveLength(1);

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/buyer/enquiries'),
      expect.objectContaining({ method: 'POST' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/buyer/enquiries?q=Floor&status=PENDING'),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('/buyer/enquiries/api-enq-1'),
      expect.objectContaining({ method: 'GET' }),
    );
  });
});
