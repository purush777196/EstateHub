import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeftRight,
  Bath,
  BedDouble,
  Calendar,
  Car,
  CheckCircle2,
  Compass,
  Heart,
  MapPin,
  Maximize2,
  Send,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { Breadcrumbs, SafeImage } from '@/components/common';
import { EMICalculator } from '@/components/financial';
import { PropertyCard } from '@/components/property';
import { PropertyMap } from '@/components/property/PropertyMap';
import { Badge, Button, Card, ErrorState, Input, Modal, Textarea } from '@/components/ui';
import { CATEGORY_LABELS } from '@/constants';
import { viewHistoryService } from '@/features/buyer/services/viewHistory.service';
import { useAuthStore } from '@/store/authStore';
import { usePreferenceStore } from '@/store/preferenceStore';
import { usePropertyStore } from '@/store/propertyStore';
import { formatArea, formatINR } from '@/utils';

export const PropertyDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { properties, createEnquiry, scheduleVisit, submitOffer } = usePropertyStore();
  const currentUser = useAuthStore((s) => s.currentUser);
  const {
    savedPropertyIds,
    comparePropertyIds,
    recentlyViewedIds,
    toggleSavedProperty,
    toggleCompareProperty,
  } = usePreferenceStore();

  const property = properties.find((p) => p.id === id);

  const [activeImage, setActiveImage] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [enquiryMsg, setEnquiryMsg] = useState('');
  const [visitDate, setVisitDate] = useState('2027-01-18');
  const [visitSlot, setVisitSlot] = useState('11:00 AM');
  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [offerAmount, setOfferAmount] = useState(property ? Math.round(property.price * 0.95) : 0);

  const propertyId = property?.id;
  const propertyPrice = property?.price;

  useEffect(() => {
    if (propertyId && propertyPrice !== undefined) {
      void viewHistoryService.recordView(propertyId);
      setOfferAmount(Math.round(propertyPrice * 0.95));
      setActiveImage(0);
    }
  }, [propertyId, propertyPrice]);

  if (!property) {
    return (
      <div className="mx-auto max-w-3xl p-8">
        <ErrorState title="Property Not Found" message="The requested property listing does not exist." />
      </div>
    );
  }

  const isSaved = savedPropertyIds.includes(property.id);
  const isCompared = comparePropertyIds.includes(property.id);
  const similar = properties
    .filter((p) => p.id !== property.id && p.listingStatus === 'PUBLISHED' && (p.city === property.city || p.category === property.category))
    .slice(0, 3);
  const recentlyViewed = properties
    .filter((p) => p.id !== property.id && recentlyViewedIds.includes(p.id))
    .slice(0, 3);

  const handleEnquiry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!enquiryMsg.trim()) {
      toast.error('Please enter your enquiry message.');
      return;
    }
    const res = createEnquiry({
      propertyId: property.id,
      buyerId: currentUser?.id ?? 'buyer-001',
      buyerName: currentUser?.name ?? 'Demo Buyer',
      buyerEmail: currentUser?.email ?? 'buyer@estatehub.demo',
      message: enquiryMsg,
    });
    if (res.ok) {
      toast.success(res.message);
      setEnquiryMsg('');
    }
  };

  const handleVisit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = scheduleVisit({
      propertyId: property.id,
      buyerId: currentUser?.id ?? 'buyer-001',
      buyerName: currentUser?.name ?? 'Demo Buyer',
      scheduledDate: visitDate,
      timeSlot: visitSlot,
      visitType: 'IN_PERSON',
    });
    if (res.ok) toast.success(res.message);
  };

  const handleOffer = (e: React.FormEvent) => {
    e.preventDefault();
    const res = submitOffer({
      propertyId: property.id,
      buyerId: currentUser?.id ?? 'buyer-001',
      buyerName: currentUser?.name ?? 'Demo Buyer',
      offerAmount,
      financingType: 'HOME_LOAN',
      notes: 'Submitted from Property Details page.',
    });
    if (res.ok) {
      toast.success(res.message);
      setOfferModalOpen(false);
    } else {
      toast.error(res.message);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      <Breadcrumbs
        items={[
          { label: property.intent, to: property.intent === 'RENT' ? '/rent' : '/buy' },
          { label: property.city, to: `/buy?city=${property.city}` },
          { label: property.title },
        ]}
      />

      {/* Top Header & Actions */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="gold">{property.intent}</Badge>
            <Badge variant="info">{CATEGORY_LABELS[property.category]}</Badge>
            <Badge variant="success">
              <ShieldCheck className="h-3.5 w-3.5" /> {property.verificationStatus} (Simulated)
            </Badge>
            {property.reraNumber && <Badge>{property.reraNumber}</Badge>}
          </div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl dark:text-white">
            {property.title}
          </h1>
          <p className="flex items-center gap-1.5 text-sm text-slate-500">
            <MapPin className="h-4 w-4 text-[#D4AF37]" /> {property.address}
          </p>
        </div>

        <div className="flex flex-col items-start gap-2 lg:items-end">
          <p className="font-display text-3xl font-extrabold text-[#059669]">
            {formatINR(property.price, property.intent)}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={isSaved ? 'secondary' : 'outline'}
              onClick={() => {
                const added = toggleSavedProperty(property.id);
                toast.success(added ? 'Saved to favourites' : 'Removed from favourites');
              }}
            >
              <Heart className="h-4 w-4" /> {isSaved ? 'Saved' : 'Save'}
            </Button>
            <Button
              size="sm"
              variant={isCompared ? 'accent' : 'outline'}
              onClick={() => {
                const res = toggleCompareProperty(property.id);
                if (res.limitReached) toast.error('Max 4 properties in comparison.');
                else toast.success(res.added ? 'Added to compare' : 'Removed from compare');
              }}
            >
              <ArrowLeftRight className="h-4 w-4" /> Compare
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                navigator.clipboard?.writeText(window.location.href);
                toast.success('Property link copied to clipboard.');
              }}
            >
              <Share2 className="h-4 w-4" /> Share
            </Button>
            {property.intent !== 'RENT' && (
              <Button size="sm" variant="primary" onClick={() => setOfferModalOpen(true)}>
                Submit Demo Offer
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Gallery */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div
          className="relative aspect-[16/10] cursor-pointer overflow-hidden rounded-2xl bg-slate-900 lg:col-span-2"
          onClick={() => setLightboxOpen(true)}
        >
          <SafeImage
            src={property.images[activeImage]}
            alt={property.title}
            className="h-full w-full object-cover"
          />
          <span className="absolute right-3 bottom-3 rounded-xl bg-slate-950/75 px-3 py-1 text-xs font-semibold text-white">
            Click for Full-Screen Preview
          </span>
        </div>
        <div className="grid grid-cols-3 gap-3 lg:grid-cols-1">
          {property.images.map((img, idx) => (
            <button
              key={img + idx}
              type="button"
              onClick={() => setActiveImage(idx)}
              className={`overflow-hidden rounded-xl border-2 transition ${
                activeImage === idx ? 'border-[#059669]' : 'border-transparent opacity-80 hover:opacity-100'
              }`}
            >
              <SafeImage src={img} alt={`${property.title} view ${idx + 1}`} className="h-28 w-full object-cover" />
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-3">
        {/* Left Details Column */}
        <div className="space-y-6 lg:col-span-2">
          {/* Specs */}
          <Card className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="space-y-1">
              <p className="text-xs text-slate-500">Built-Up Area</p>
              <p className="flex items-center gap-1.5 font-bold">
                <Maximize2 className="h-4 w-4 text-[#059669]" />
                {formatArea(property.builtUpArea, property.areaUnit)}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-slate-500">Bedrooms / Baths</p>
              <p className="flex items-center gap-1.5 font-bold">
                <BedDouble className="h-4 w-4 text-[#059669]" /> {property.bedrooms} /{' '}
                <Bath className="h-4 w-4 text-slate-400" /> {property.bathrooms}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-slate-500">Furnishing &amp; Facing</p>
              <p className="flex items-center gap-1.5 font-bold">
                <Compass className="h-4 w-4 text-[#D4AF37]" /> {property.facing}
              </p>
              <p className="text-[11px] text-slate-500">{property.furnishing.replace(/_/g, ' ')}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-slate-500">Parking &amp; Floor</p>
              <p className="flex items-center gap-1.5 font-bold">
                <Car className="h-4 w-4 text-[#059669]" /> {property.parkingSpaces} Covered
              </p>
              <p className="text-[11px] text-slate-500">
                Floor {property.floorNumber} of {property.totalFloors}
              </p>
            </div>
          </Card>

          <Card className="space-y-3">
            <h2 className="font-display text-lg font-bold">Property Description</h2>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {property.description}
            </p>
            <div className="grid gap-3 border-t border-slate-100 pt-3 text-xs sm:grid-cols-3 dark:border-slate-800">
              <div><span className="text-slate-500">Carpet Area:</span> <strong>{formatArea(property.carpetArea, property.areaUnit)}</strong></div>
              <div><span className="text-slate-500">Property Age:</span> <strong>{property.propertyAgeYears} years</strong></div>
              <div><span className="text-slate-500">Negotiable:</span> <strong>{property.negotiable ? 'Yes' : 'Fixed Price'}</strong></div>
            </div>
          </Card>

          {/* Amenities & Nearby */}
          <Card className="space-y-4">
            <h2 className="font-display text-lg font-bold">Amenities &amp; Neighbourhood</h2>
            <div className="flex flex-wrap gap-2">
              {property.amenities.map((am) => (
                <span
                  key={am}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> {am}
                </span>
              ))}
            </div>
            <div className="grid gap-3 pt-2 sm:grid-cols-2">
              {property.nearbyAmenities.map((near) => (
                <div
                  key={near.name}
                  className="flex items-center justify-between rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">{near.name}</p>
                    <p className="text-slate-500">{near.type}</p>
                  </div>
                  <Badge>{near.distance}</Badge>
                </div>
              ))}
            </div>
          </Card>

          {/* Floor Plan & Map */}
          <Card className="space-y-3">
            <h2 className="font-display text-lg font-bold">Floor Plan Preview</h2>
            <img
              src={property.floorPlanUrl}
              alt="Property Floor Plan"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800"
            />
          </Card>

          <Card className="space-y-3">
            <h2 className="font-display text-lg font-bold">Interactive Map Location</h2>
            <PropertyMap properties={[property]} center={[property.lat, property.lng]} zoom={13} heightClass="h-80" />
          </Card>

          {property.intent !== 'RENT' && <EMICalculator defaultPrice={property.price} />}
        </div>

        {/* Right Sticky Contact & Visit Forms */}
        <div className="space-y-6">
          <Card className="space-y-4">
            <h3 className="font-display text-base font-bold">Owner &amp; Agent Contact</h3>
            <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
              <p className="font-bold text-slate-900 dark:text-white">Owner: {property.ownerName}</p>
              {property.agentName && <p className="text-[#059669]">Advisor: {property.agentName}</p>}
            </div>
            <form onSubmit={handleEnquiry} className="space-y-3">
              <Textarea
                rows={3}
                placeholder={`Ask ${property.ownerName} about availability, floor plans or pricing...`}
                value={enquiryMsg}
                onChange={(e) => setEnquiryMsg(e.target.value)}
              />
              <Button type="submit" variant="secondary" className="w-full">
                <Send className="h-4 w-4" /> Send Enquiry
              </Button>
            </form>
          </Card>

          <Card className="space-y-4">
            <div className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-[#D4AF37]" />
              <h3 className="font-display text-base font-bold">Schedule Property Visit</h3>
            </div>
            <form onSubmit={handleVisit} className="space-y-3">
              <Input type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} />
              <Input value={visitSlot} onChange={(e) => setVisitSlot(e.target.value)} placeholder="Time slot" />
              <Button type="submit" variant="primary" className="w-full">
                Request Site Visit
              </Button>
            </form>
          </Card>
        </div>
      </div>

      {/* Similar & Recently Viewed */}
      {similar.length > 0 && (
        <section className="space-y-4 pt-4">
          <h2 className="font-display text-2xl font-bold">Similar Properties</h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {similar.map((p) => (
              <PropertyCard key={p.id} property={p} />
            ))}
          </div>
        </section>
      )}

      {recentlyViewed.length > 0 && (
        <section className="space-y-4 pt-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold">Recently Viewed</h2>
            <Link to="/compare" className="text-sm font-semibold text-[#059669] hover:underline">
              Open Compare Page &rarr;
            </Link>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {recentlyViewed.map((p) => (
              <PropertyCard key={p.id} property={p} compact />
            ))}
          </div>
        </section>
      )}

      {/* Lightbox Modal */}
      <Modal
        open={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        title={property.title}
        maxWidth="max-w-4xl"
      >
        <SafeImage
          src={property.images[activeImage]}
          alt={property.title}
          className="max-h-[70vh] w-full rounded-xl object-contain"
        />
      </Modal>

      {/* Submit Offer Modal */}
      <Modal
        open={offerModalOpen}
        onClose={() => setOfferModalOpen(false)}
        title="Submit Simulated Purchase Offer"
      >
        <form onSubmit={handleOffer} className="space-y-4">
          <p className="text-xs text-slate-500">
            Asking Price: <strong>{formatINR(property.price)}</strong>
          </p>
          <label className="block text-xs font-semibold">
            Your Offer Amount (INR)
            <Input
              type="number"
              value={offerAmount}
              onChange={(e) => setOfferAmount(Number(e.target.value))}
              className="mt-1"
            />
          </label>
          <Button type="submit" variant="secondary" className="w-full">
            Confirm Demo Offer
          </Button>
        </form>
      </Modal>
    </div>
  );
};
