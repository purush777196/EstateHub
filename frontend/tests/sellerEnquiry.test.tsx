import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { BuyerEnquiries } from '@/features/buyer/components/BuyerEnquiries';
import { enquiriesService } from '@/features/buyer/services/enquiries.service';
import SellerEnquiries from '@/features/seller/pages/SellerEnquiries';
import { getEnquiry, updateEnquiry } from '@/features/seller/pages/sellerEnquiry.service';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';

const login = useAuthStore.getState().loginAsRole;

beforeEach(async () => {
  const seller = login('SELLER');
  const property = { ...usePropertyStore.getState().properties[0], ownerId: seller.id, ownerName: seller.name,
    agentId: undefined, agentName: undefined, title: 'Lake View' };
  usePropertyStore.setState({ properties: [property], enquiries: [] });
  login('BUYER');
  await enquiriesService.createEnquiry({
    propertyId: property.id, subject: 'Weekend visit', message: 'Can I visit this weekend?',
  }, true);
  login('SELLER');
});

afterEach(() => {
  cleanup();
  usePropertyStore.setState(usePropertyStore.getInitialState());
  useAuthStore.setState(useAuthStore.getInitialState());
});

it('searches, filters and shows the complete closed conversation in both dashboards', async () => {
  const seller = render(<MemoryRouter><SellerEnquiries /></MemoryRouter>);
  expect(await screen.findByText('1 unanswered')).toBeInTheDocument();
  const search = screen.getByLabelText('Search enquiries');
  fireEvent.change(search, { target: { value: 'missing' } });
  expect(screen.getByText('No matching enquiries.')).toBeInTheDocument();
  fireEvent.change(search, { target: { value: 'lake' } });
  const filter = screen.getByLabelText('Filter enquiries by status');
  fireEvent.change(filter, { target: { value: 'CLOSED' } });
  expect(screen.getByText('No matching enquiries.')).toBeInTheDocument();
  fireEvent.change(filter, { target: { value: 'ALL' } });
  fireEvent.click(screen.getByText('View details'));
  const input = await screen.findByLabelText('Reply to buyer');
  fireEvent.click(screen.getByText('Send reply'));
  expect(screen.getByRole('alert')).toHaveTextContent('Enter a reply');
  for (const message of ['Saturday works.', 'Please arrive at noon.']) {
    fireEvent.change(input, { target: { value: message } });
    fireEvent.click(screen.getByText('Send reply'));
    expect(await screen.findByText(message)).toBeInTheDocument();
  }
  expect(screen.getByText('0 unanswered')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Close enquiry'));
  fireEvent.click(screen.getByText('Confirm close'));
  expect(await screen.findByText(/Enquiry closed/)).toBeInTheDocument();
  expect(screen.queryByText('Send reply')).not.toBeInTheDocument();
  const id = usePropertyStore.getState().enquiries[0].id;
  await expect(updateEnquiry(id, { kind: 'reply', message: 'Late' })).rejects.toThrow(/closed/);
  seller.unmount();
  login('BUYER');
  render(<MemoryRouter><BuyerEnquiries /></MemoryRouter>);
  fireEvent.click(await screen.findByText('View Details'));
  expect(await screen.findByText('Saturday works.')).toBeInTheDocument();
  expect(screen.getByText('Please arrive at noon.')).toBeInTheDocument();
  expect((await enquiriesService.getEnquiryById(id, true)).data?.responses.map(r => r.message))
    .toEqual(['Saturday works.', 'Please arrive at noon.']);
});

it('does not let another seller read or reply to an enquiry', async () => {
  const { id } = usePropertyStore.getState().enquiries[0];
  useAuthStore.setState(state => ({ currentUser: { ...state.currentUser!, id: 'another-seller' } }));
  await expect(getEnquiry(id)).rejects.toThrow(/not found/);
  await expect(updateEnquiry(id, { kind: 'reply', message: 'Hello' })).rejects.toThrow(/not found/);
});
