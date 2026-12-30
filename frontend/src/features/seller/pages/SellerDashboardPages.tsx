import React, { useState } from 'react';
import {
  Building2,
  Edit3,
  Eye,
  Handshake,
  IndianRupee,
  Plus,
  Send,
  Star,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader, SafeImage } from '@/components/common';
import { ChartCard, DataTable, StatCard } from '@/components/dashboard';
import { Badge, Button, Card, ConfirmDialog, Input, Modal, Select, StatusBadge } from '@/components/ui';
import { CATEGORY_LABELS, SUPPORTED_CITIES } from '@/constants';
import { UserProfileSettingsPage } from '@/pages/auth/AuthPages';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { ListingIntent, PropertyCategory } from '@/types';
import { formatINR } from '@/utils';

export const SellerOverviewPage: React.FC = () => {
  const { properties, enquiries, offers } = usePropertyStore();
  const sellerListings = properties.slice(0, 12);
  const activeCount = sellerListings.filter((p) => p.listingStatus === 'PUBLISHED').length;
  const pendingCount = properties.filter((p) => p.listingStatus === 'PENDING_APPROVAL').length;
  const totalViews = sellerListings.reduce((acc, p) => acc + p.viewsCount, 0);

  const chartData = [
    { month: 'Aug', views: 1200, enquiries: 14 },
    { month: 'Sep', views: 1680, enquiries: 22 },
    { month: 'Oct', views: 2150, enquiries: 29 },
    { month: 'Nov', views: 2640, enquiries: 34 },
    { month: 'Dec', views: 3120, enquiries: 41 },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Seller Portfolio & Performance" subtitle="Manage listings, buyer enquiries, offers, and scheduled tours." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Active Listings" value={activeCount} trend="+14%" icon={<Building2 className="h-5 w-5" />} />
        <StatCard title="Pending Verification" value={pendingCount} subtitle="In review queue" icon={<Eye className="h-5 w-5" />} accent="gold" />
        <StatCard title="Total Listing Views" value={totalViews.toLocaleString('en-IN')} subtitle="Last 30 days" icon={<IndianRupee className="h-5 w-5" />} accent="navy" />
        <StatCard title="Active Offers & Leads" value={offers.length + enquiries.length} subtitle="Cross-synced" icon={<Handshake className="h-5 w-5" />} accent="amber" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard
          title="Listing Views Trend"
          type="line"
          data={chartData}
          xKey="month"
          series={[{ key: 'views', label: 'Views', color: '#059669' }]}
        />
        <ChartCard
          title="Monthly Enquiry Volume"
          type="bar"
          data={chartData}
          xKey="month"
          series={[{ key: 'enquiries', label: 'Enquiries', color: '#D4AF37' }]}
        />
      </div>
    </div>
  );
};

export const SellerListingsPage: React.FC = () => {
  const currentUser = useAuthStore((s) => s.currentUser);
  const { properties, createProperty, updateProperty, transitionListingStatus, deleteDraftProperty } = usePropertyStore();
  const [createOpen, setCreateOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editLocality, setEditLocality] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [city, setCity] = useState('Vijayawada');
  const [locality, setLocality] = useState('Benz Circle');
  const [category, setCategory] = useState<PropertyCategory>('APARTMENT');
  const [intent, setIntent] = useState<ListingIntent>('BUY');
  const [price, setPrice] = useState('7200000');
  const [saveAsDraft, setSaveAsDraft] = useState(true);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || Number(price) <= 0) {
      toast.error('Enter a valid property title and price.');
      return;
    }
    const cityObj = SUPPORTED_CITIES.find((c) => c.city === city) ?? SUPPORTED_CITIES[0];
    const res = createProperty(
      {
        title: title.trim(),
        description: `Seller created demo listing in ${locality}, ${city}.`,
        intent,
        category,
        price: Number(price),
        negotiable: true,
        city,
        locality,
        address: `${locality}, ${city}, ${cityObj.state}`,
        lat: cityObj.lat,
        lng: cityObj.lng,
        builtUpArea: 1550,
        carpetArea: 1240,
        areaUnit: 'SQ_FT',
        bedrooms: 3,
        bathrooms: 2,
        balconies: 2,
        floorNumber: 4,
        totalFloors: 12,
        parkingSpaces: 1,
        furnishing: 'SEMI_FURNISHED',
        constructionStatus: 'READY_TO_MOVE',
        propertyAgeYears: 1,
        facing: 'East',
        amenities: ['24x7 Security', 'Covered Parking', 'Power Backup'],
        nearbyAmenities: [{ name: `${locality} Market`, distance: '0.8 km', type: 'Shopping' }],
        images: ['/images/property-fallback.svg'],
        floorPlanUrl: '/images/floorplan-fallback.svg',
        ownerId: currentUser?.id ?? 'seller-001',
        ownerName: currentUser?.name ?? 'Demo Seller',
        reraNumber: `RERA-${city.slice(0, 3).toUpperCase()}-2026-SLR`,
        verificationStatus: 'PENDING',
        listingStatus: saveAsDraft ? 'DRAFT' : 'PENDING_APPROVAL',
        isFeatured: false,
        isLuxury: Number(price) >= 15000000,
        isTrending: false,
      },
      !saveAsDraft,
    );
    if (res.ok) {
      toast.success(res.message);
      setCreateOpen(false);
      setTitle('');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Property Listing Management"
        subtitle="Lifecycle: DRAFT -> PENDING_APPROVAL -> APPROVED -> PUBLISHED"
        actions={
          <Button variant="secondary" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Create Listing
          </Button>
        }
      />

      <DataTable
        data={properties as unknown as Record<string, unknown>[]}
        exportFilename="seller-listings"
        columns={[
          { key: 'title', header: 'Property Title', sortable: true },
          { key: 'city', header: 'City', sortable: true },
          { key: 'price', header: 'Price', render: (r) => formatINR(Number(r.price), r.intent as ListingIntent) },
          { key: 'listingStatus', header: 'Status', render: (r) => <StatusBadge status={String(r.listingStatus)} /> },
          { key: 'verificationStatus', header: 'Verification', render: (r) => <StatusBadge status={String(r.verificationStatus)} /> },
          {
            key: 'actions',
            header: 'Workflow Actions',
            render: (r) => {
              const status = String(r.listingStatus);
              const id = String(r.id);
              return (
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditId(id);
                      setEditTitle(String(r.title));
                      setEditPrice(String(r.price));
                      setEditLocality(String(r.locality));
                    }}
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </Button>
                  {status === 'DRAFT' && (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const res = transitionListingStatus(
                            id,
                            'PENDING_APPROVAL',
                            currentUser?.name ?? 'Seller',
                            'SELLER',
                          );
                          if (res.ok) toast.success(res.message);
                          else toast.error(res.message);
                        }}
                      >
                        Submit
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => setDeleteId(id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                  {status === 'APPROVED' && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        const res = transitionListingStatus(
                          id,
                          'PUBLISHED',
                          currentUser?.name ?? 'Seller',
                          'SELLER',
                        );
                        if (res.ok) toast.success(res.message);
                        else toast.error(res.message);
                      }}
                    >
                      Publish
                    </Button>
                  )}
                  {status === 'PUBLISHED' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const res = transitionListingStatus(
                          id,
                          'ARCHIVED',
                          currentUser?.name ?? 'Seller',
                          'SELLER',
                        );
                        if (res.ok) toast.success(res.message);
                        else toast.error(res.message);
                      }}
                    >
                      Archive
                    </Button>
                  )}
                </div>
              );
            },
          },
        ]}
      />

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create New Property Listing">
        <form onSubmit={handleCreate} className="space-y-3">
          <Input placeholder="Property Title *" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Select value={intent} onChange={(e) => setIntent(e.target.value as ListingIntent)}>
              <option value="BUY">BUY</option>
              <option value="RENT">RENT</option>
              <option value="COMMERCIAL">COMMERCIAL</option>
            </Select>
            <Select value={category} onChange={(e) => setCategory(e.target.value as PropertyCategory)}>
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Select value={city} onChange={(e) => setCity(e.target.value)}>
              {SUPPORTED_CITIES.map((c) => (
                <option key={c.city} value={c.city}>{c.city}</option>
              ))}
            </Select>
            <Input value={locality} onChange={(e) => setLocality(e.target.value)} placeholder="Locality" />
          </div>
          <Input type="number" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Price (INR)" />
          <label className="flex items-center gap-2 text-xs font-medium">
            <input type="checkbox" checked={saveAsDraft} onChange={(e) => setSaveAsDraft(e.target.checked)} />
            Save as Draft first (uncheck to submit immediately for Verification)
          </label>
          <Button type="submit" variant="secondary" className="w-full">
            Save Listing
          </Button>
        </form>
      </Modal>

      <Modal open={Boolean(editId)} onClose={() => setEditId(null)} title="Edit Property Listing">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!editId || !editTitle.trim() || Number(editPrice) <= 0) {
              toast.error('Please enter valid property details.');
              return;
            }
            const res = updateProperty(editId, {
              title: editTitle.trim(),
              price: Number(editPrice),
              locality: editLocality.trim(),
            });
            if (res.ok) {
              toast.success('Listing updated successfully.');
              setEditId(null);
            }
          }}
          className="space-y-3"
        >
          <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} placeholder="Title *" />
          <Input value={editLocality} onChange={(e) => setEditLocality(e.target.value)} placeholder="Locality *" />
          <Input type="number" value={editPrice} onChange={(e) => setEditPrice(e.target.value)} placeholder="Price (INR) *" />
          <Button type="submit" variant="secondary" className="w-full">Save Listing Edits</Button>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete Draft Listing?"
        description="This action permanently deletes the eligible draft property from demo state."
        confirmLabel="Delete Draft"
        danger
        onCancel={() => setDeleteId(null)}
        onConfirm={() => {
          if (deleteId) {
            const res = deleteDraftProperty(deleteId);
            if (res.ok) toast.success(res.message);
            else toast.error(res.message);
          }
          setDeleteId(null);
        }}
      />
    </div>
  );
};

export const SellerMediaPricingPage: React.FC = () => {
  const { properties, updateProperty } = usePropertyStore();
  const [selectedId, setSelectedId] = useState(properties[0]?.id ?? '');
  const prop = properties.find((p) => p.id === selectedId) ?? properties[0];
  const [newPrice, setNewPrice] = useState(String(prop?.price ?? 0));
  const [discountPct, setDiscountPct] = useState('5');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [tourUrl, setTourUrl] = useState(prop?.virtualTourUrl ?? '');

  if (!prop) return null;

  return (
    <div className="space-y-6">
      <PageHeader title="Property Media & Pricing Management" subtitle="Manage cover image, gallery order, discounts, price history, and virtual tour URL." />
      <Card className="space-y-4">
        <Select
          value={prop.id}
          onChange={(e) => {
            const next = properties.find((p) => p.id === e.target.value);
            setSelectedId(e.target.value);
            if (next) {
              setNewPrice(String(next.price));
              setTourUrl(next.virtualTourUrl ?? '');
            }
          }}
        >
          {properties.slice(0, 15).map((p) => (
            <option key={p.id} value={p.id}>{p.title}</option>
          ))}
        </Select>

        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-3">
            <h3 className="text-sm font-bold">Gallery Cover Selection &amp; Floor Plan</h3>
            <div className="grid grid-cols-3 gap-2">
              {prop.images.map((img, i) => (
                <div key={img + i} className="space-y-1">
                  <SafeImage src={img} alt="Media" className="h-24 w-full rounded-xl object-cover" />
                  <Button
                    size="sm"
                    variant={i === 0 ? 'secondary' : 'outline'}
                    className="w-full px-1 py-1 text-[10px]"
                    onClick={() => {
                      const reordered = [img, ...prop.images.filter((_, idx) => idx !== i)];
                      updateProperty(prop.id, { images: reordered });
                      toast.success('Updated cover image.');
                    }}
                  >
                    <Star className="h-3 w-3" /> {i === 0 ? 'Cover' : 'Set Cover'}
                  </Button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                placeholder="Add image URL..."
                value={newImageUrl}
                onChange={(e) => setNewImageUrl(e.target.value)}
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  if (!newImageUrl.trim()) return;
                  updateProperty(prop.id, { images: [...prop.images, newImageUrl.trim()] });
                  setNewImageUrl('');
                  toast.success('Image added to listing gallery.');
                }}
              >
                Add
              </Button>
            </div>
            <img src={prop.floorPlanUrl} alt="Floor plan" className="h-44 w-full rounded-xl border object-contain" />
          </div>

          <div className="space-y-4">
            <h3 className="text-sm font-bold">Pricing, Discount &amp; Virtual Tour</h3>
            <Input type="number" value={newPrice} onChange={(e) => setNewPrice(e.target.value)} />
            <div className="flex items-center gap-2">
              <Input
                type="number"
                min={0}
                max={40}
                value={discountPct}
                onChange={(e) => setDiscountPct(e.target.value)}
                className="w-24"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const discounted = Math.round(prop.price * (1 - (Number(discountPct) || 0) / 100));
                  setNewPrice(String(discounted));
                  updateProperty(prop.id, { price: discounted });
                  toast.success(`Applied ${discountPct}% discount to asking price.`);
                }}
              >
                Apply % Discount
              </Button>
              <Badge variant="gold">Save to log history</Badge>
            </div>
            <Input value={tourUrl} onChange={(e) => setTourUrl(e.target.value)} placeholder="Virtual tour URL" />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  const res = updateProperty(prop.id, { price: Number(newPrice), virtualTourUrl: tourUrl });
                  if (res.ok) toast.success('Price & media metadata updated.');
                }}
              >
                Save Pricing &amp; Tour
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  updateProperty(prop.id, { negotiable: !prop.negotiable });
                  toast.success(`Negotiable set to ${!prop.negotiable}`);
                }}
              >
                Negotiable: {prop.negotiable ? 'Yes' : 'No'}
              </Button>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/50">
              <p className="mb-1 font-bold">Price History</p>
              {prop.priceHistory.map((h, i) => (
                <p key={i} className="text-slate-500">
                  {h.date}: <strong className="text-slate-900 dark:text-white">{formatINR(h.price)}</strong>
                </p>
              ))}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
};

export const SellerEnquiriesPage: React.FC = () => {
  const { enquiries, respondToEnquiry } = usePropertyStore();
  const [replyText, setReplyText] = useState<Record<string, string>>({});

  return (
    <div className="space-y-6">
      <PageHeader title="Buyer Enquiries" subtitle="Respond directly to prospective buyers; Buyer Dashboard updates immediately." />
      <DataTable
        data={enquiries as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'buyerName', header: 'Buyer', sortable: true },
          { key: 'propertyTitle', header: 'Property', sortable: true },
          { key: 'message', header: 'Enquiry' },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'reply',
            header: 'Send Response',
            render: (r) => {
              const id = String(r.id);
              return (
                <div className="flex gap-1.5">
                  <Input
                    placeholder="Type reply..."
                    value={replyText[id] ?? ''}
                    onChange={(e) => setReplyText((s) => ({ ...s, [id]: e.target.value }))}
                    className="h-8 min-w-[160px] text-xs"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const msg = replyText[id]?.trim() || 'Thank you for your interest. Let us schedule a tour.';
                      const res = respondToEnquiry(id, msg);
                      if (res.ok) toast.success(res.message);
                    }}
                  >
                    <Send className="h-3.5 w-3.5" />
                  </Button>
                </div>
              );
            },
          },
        ]}
      />
    </div>
  );
};

export const SellerOffersPage: React.FC = () => {
  const currentUser = useAuthStore((s) => s.currentUser);
  const { offers, updateOfferStatus } = usePropertyStore();
  const [counterInputs, setCounterInputs] = useState<Record<string, string>>({});

  return (
    <div className="space-y-6">
      <PageHeader title="Received Purchase Offers" subtitle="Accept, reject, or send a counteroffer to buyers." />
      <DataTable
        data={offers as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'buyerName', header: 'Buyer', sortable: true },
          { key: 'propertyTitle', header: 'Property' },
          { key: 'offerAmount', header: 'Offer', render: (r) => formatINR(Number(r.offerAmount)) },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'actions',
            header: 'Seller Decision',
            render: (r) => {
              const id = String(r.id);
              return (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const res = updateOfferStatus(id, 'ACCEPTED', currentUser?.name ?? 'Seller');
                      if (res.ok) toast.success(res.message);
                      else toast.error(res.message);
                    }}
                  >
                    Accept
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      const res = updateOfferStatus(id, 'REJECTED', currentUser?.name ?? 'Seller');
                      if (res.ok) toast.success(res.message);
                      else toast.error(res.message);
                    }}
                  >
                    Reject
                  </Button>
                  <Input
                    type="number"
                    placeholder="Counter INR"
                    value={counterInputs[id] ?? ''}
                    onChange={(e) => setCounterInputs((s) => ({ ...s, [id]: e.target.value }))}
                    className="h-8 w-28 text-xs"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const counterVal = Number(counterInputs[id] || Number(r.askingPrice) * 0.96);
                      const res = updateOfferStatus(id, 'COUNTERED', currentUser?.name ?? 'Seller', counterVal);
                      if (res.ok) toast.success(res.message);
                      else toast.error(res.message);
                    }}
                  >
                    Counter
                  </Button>
                </div>
              );
            },
          },
        ]}
      />
    </div>
  );
};

export const SellerAppointmentsPage: React.FC = () => {
  const { visits, transitionVisitStatus } = usePropertyStore();
  return (
    <div className="space-y-6">
      <PageHeader title="Visit Appointments" subtitle="Confirm, reschedule, or complete incoming buyer visits." />
      <DataTable
        data={visits as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'buyerName', header: 'Buyer' },
          { key: 'propertyTitle', header: 'Property' },
          { key: 'scheduledDate', header: 'Date' },
          { key: 'timeSlot', header: 'Slot' },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'actions',
            header: 'Actions',
            render: (r) => (
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const res = transitionVisitStatus(String(r.id), 'CONFIRMED');
                    if (res.ok) toast.success(res.message);
                    else toast.error(res.message);
                  }}
                >
                  Confirm
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const res = transitionVisitStatus(String(r.id), 'COMPLETED');
                    if (res.ok) toast.success(res.message);
                    else toast.error(res.message);
                  }}
                >
                  Complete
                </Button>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
};

export const SellerSalesAnalyticsPage: React.FC<{ mode: 'sales' | 'analytics' }> = ({ mode }) => {
  const { offers, properties } = usePropertyStore();
  const accepted = offers.filter((o) => o.status === 'ACCEPTED');
  return (
    <div className="space-y-6">
      <PageHeader
        title={mode === 'sales' ? 'Sales Management' : 'Listing Performance Analytics'}
        subtitle={mode === 'sales' ? 'Active & completed demo property sales.' : 'Conversion funnel and revenue summary.'}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-xs text-slate-500">Closed / Accepted Sales</p>
          <p className="mt-1 text-2xl font-bold text-[#059669]">{accepted.length}</p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500">Total Sales Volume (Demo)</p>
          <p className="mt-1 text-2xl font-bold">
            {formatINR(accepted.reduce((a, b) => a + b.offerAmount, 0))}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500">Avg Views per Listing</p>
          <p className="mt-1 text-2xl font-bold">
            {Math.round(properties.reduce((a, b) => a + b.viewsCount, 0) / properties.length)}
          </p>
        </Card>
      </div>
      <DataTable
        data={accepted as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'propertyTitle', header: 'Property' },
          { key: 'buyerName', header: 'Buyer' },
          { key: 'offerAmount', header: 'Final Price', render: (r) => formatINR(Number(r.offerAmount)) },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
        ]}
      />
    </div>
  );
};

export const SellerSettingsPage: React.FC = () => <UserProfileSettingsPage />;
