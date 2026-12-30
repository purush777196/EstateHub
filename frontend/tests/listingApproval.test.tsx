import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DEMO_PROPERTIES } from '@/data/properties';
import ListingApproval from '@/features/seller/pages/ListingApproval';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';

const id = 'approval-test';
const store = usePropertyStore.getState;
function Panel() {
  const item = usePropertyStore(state => state.properties[0]);
  return <ListingApproval id={id} status={item.listingStatus} replace={vi.fn()} />;
}

beforeEach(() => {
  const owner = useAuthStore.getState().loginAsRole('SELLER');
  const property = {
    ...DEMO_PROPERTIES[0], id, ownerId: owner.id, listingStatus: 'DRAFT' as const,
    pincode: '411001', state: 'Maharashtra', city: 'Pune', images: ['/home.jpg'],
  };
  usePropertyStore.setState({ properties: [property], verifications: [] });
});
afterEach(() => {
  cleanup();
  usePropertyStore.setState(usePropertyStore.getInitialState());
});

it('blocks placeholder images without creating a review', () => {
  store().updateProperty(id, { images: ['/images/property-fallback.svg'] });
  render(<Panel />);
  fireEvent.click(screen.getByText('Submit for approval'));
  expect(screen.getByRole('alert')).toHaveTextContent('Property image');
  expect(store().verifications).toHaveLength(0);
});

it('tracks rejection, corrections, resubmission and approval without losing the first review', async () => {
  render(<Panel />);
  fireEvent.click(screen.getByText('Submit for approval'));
  expect(store().properties[0].listingStatus).toBe('PENDING_APPROVAL');
  expect(screen.queryByText('Submit for approval')).toBeNull();
  expect(store().transitionListingStatus(id, 'APPROVED', 'Seller', 'SELLER').ok).toBe(false);
  const first = store().verifications[0].id;
  expect(store().decideVerification(first, 'VERIFIED').ok).toBe(false);
  act(() => {
    useAuthStore.getState().loginAsRole('VERIFICATION_OFFICER');
    store().decideVerification(first, 'REJECTED', undefined, 'Correct the address');
    useAuthStore.getState().loginAsRole('SELLER');
  });
  fireEvent.click(screen.getByText('Rejection reason & history'));
  expect(await screen.findByText('Correct the address')).toBeInTheDocument();
  fireEvent.keyDown(window, { key: 'Escape' });
  act(() => { store().updateProperty(id, { address: '15 Main Road' }); });
  fireEvent.click(screen.getByText('Resubmit for approval'));
  expect(store().verifications).toHaveLength(2);
  act(() => {
    useAuthStore.getState().loginAsRole('SUPER_ADMIN');
    store().transitionListingStatus(id, 'APPROVED', 'Admin', 'SUPER_ADMIN');
    useAuthStore.getState().loginAsRole('SELLER');
  });
  fireEvent.click(screen.getByText('Approval history'));
  expect(await screen.findByText('Approved')).toBeInTheDocument();
  expect(screen.getAllByText('Submitted for approval')).toHaveLength(2);
  expect(screen.getByText('Correct the address')).toBeInTheDocument();
});
