import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import SellerOffers from '@/features/seller/pages/SellerOffers';
import SellerVisitRequests from '@/features/seller/pages/SellerVisitRequests';
import { decideOffer, decideVisit } from '@/features/seller/pages/sellerNegotiation';
import { offersService } from '@/features/buyer/services/offers.service';
import { visitsService } from '@/features/buyer/services/visits.service';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';

const login = useAuthStore.getState().loginAsRole;
const store = usePropertyStore.getState;

beforeEach(() => {
  const buyer = login('BUYER');
  const seller = login('SELLER');
  const property = { ...store().properties[0], ownerId: seller.id, ownerName: seller.name };
  const fields = { propertyId: property.id, propertyTitle: property.title, buyerId: buyer.id, buyerName: buyer.name };
  usePropertyStore.setState({
    properties: [property],
    offers: [{ ...store().offers[0], ...fields, id: 'offer-test', sellerId: seller.id, status: 'SUBMITTED' }],
    visits: [{ ...store().visits[0], ...fields, id: 'visit-test', hostId: seller.id, status: 'CONFIRMED',
      scheduledDate: '2099-06-04', timeSlot: '10:30 AM', notes: 'Original' }],
  });
});

afterEach(() => {
  cleanup();
  useAuthStore.setState(useAuthStore.getInitialState());
  usePropertyStore.setState(usePropertyStore.getInitialState());
});

it('shares counter messages, buyer revisions and the final price across dashboards', async () => {
  const view = render(<SellerOffers />);
  fireEvent.click(await screen.findByText('Counteroffer'));
  fireEvent.click(screen.getByText('Send counteroffer'));
  expect(screen.getByRole('alert')).toHaveTextContent('positive amount');
  fireEvent.change(screen.getByLabelText(/Counteroffer amount/), { target: { value: '5000000' } });
  fireEvent.change(screen.getByLabelText('Message to buyer'), { target: { value: 'Includes parking' } });
  fireEvent.click(screen.getByText('Send counteroffer'));
  await screen.findByText('Awaiting buyer response');
  view.unmount();
  login('BUYER');
  const response = await offersService.getOfferById('offer-test', true);
  expect(response.data?.timeline.slice(-1)[0]).toMatchObject({ amount: 5000000, note: 'Includes parking' });
  await offersService.respondToCounteroffer('offer-test', {
    action: 'COUNTER', counterAmount: 4950000, message: 'Final offer',
  }, true);
  login('SELLER');
  await decideOffer('offer-test', 'ACCEPT');
  login('BUYER');
  const final = (await offersService.getOfferById('offer-test', true)).data!;
  expect(final.status).toBe('ACCEPTED');
  expect(final.offerAmount).toBe(4950000);
  expect(final.timeline.slice(-2)[0]?.note).toBe('Final offer');
  expect(final.timeline.slice(-1)[0]?.action).toContain('ACCEPTED');
});

it('holds the original calendar slot until a rejected move restores it', async () => {
  login('BUYER');
  await visitsService.rescheduleVisit('visit-test', { scheduledDate: '2099-06-08', timeSlot: '04:00 PM', notes: 'Proposed' }, true);
  login('SELLER');
  const view = render(<SellerVisitRequests />);
  const reject = await screen.findByText('Reject reschedule');
  expect(screen.getByLabelText('2099-06-04, 1 visits')).toBeInTheDocument();
  expect(screen.getByLabelText('2099-06-08, 0 visits')).toBeInTheDocument();
  fireEvent.click(reject);
  await waitFor(() => expect(screen.getByText(/Original slot retained/)).toBeInTheDocument());
  view.unmount();
  login('BUYER');
  expect((await visitsService.listVisits(true)).data?.items[0]).toMatchObject({
    scheduledDate: '2099-06-04', timeSlot: '10:30 AM', status: 'CONFIRMED', notes: 'Original',
    sellerDecision: 'RESCHEDULE_REJECTED',
  });
});

it('rejects overlapping confirmations and applies an approved move', async () => {
  const visit = store().visits[0];
  usePropertyStore.setState({ visits: [visit, { ...visit, id: 'second', status: 'REQUESTED' }] });
  await expect(decideVisit('second', 'CONFIRM')).rejects.toThrow(/slot/);
  login('BUYER');
  await visitsService.rescheduleVisit('visit-test', { scheduledDate: '2099-06-08', timeSlot: '04:00 PM' }, true);
  login('SELLER');
  await expect(decideVisit('second', 'CONFIRM')).rejects.toThrow(/slot/);
  await decideVisit('visit-test', 'CONFIRM');
  expect(store().visits[0]).toMatchObject({ status: 'CONFIRMED', scheduledDate: '2099-06-08', timeSlot: '04:00 PM' });
  await expect(decideVisit('second', 'CONFIRM')).resolves.toMatchObject({ status: 'CONFIRMED' });
});
