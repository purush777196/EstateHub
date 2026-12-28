import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeftRight, CheckCircle2, PlusCircle, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Breadcrumbs, PageHeader, SafeImage } from '@/components/common';
import { PropertyMap } from '@/components/property/PropertyMap';
import { Badge, Button, Card, EmptyState, Input, Select, Textarea } from '@/components/ui';
import { CATEGORY_LABELS, SUPPORTED_CITIES } from '@/constants';
import { useAuthStore } from '@/store/authStore';
import { usePreferenceStore } from '@/store/preferenceStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { ListingIntent, PropertyCategory } from '@/types';
import { formatArea, formatINR } from '@/utils';

export const PropertyComparePage: React.FC = () => {
  const { properties } = usePropertyStore();
  const { comparePropertyIds, removeCompareProperty, clearCompare } = usePreferenceStore();

  const items = properties.filter((p) => comparePropertyIds.includes(p.id));

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ label: 'Compare Properties' }]} />
      <PageHeader
        title="Side-by-Side Property Comparison"
        subtitle="Compare up to 4 properties on price, dimensions, amenities, and verification status."
        actions={
          items.length > 0 && (
            <Button variant="outline" size="sm" onClick={clearCompare}>
              <Trash2 className="h-4 w-4" /> Clear Comparison
            </Button>
          )
        }
      />

      {items.length === 0 ? (
        <EmptyState
          title="No properties selected for comparison"
          description="Click the compare icon on any property card in the marketplace to inspect specifications side by side."
          action={
            <Link to="/buy">
              <Button variant="secondary">
                <ArrowLeftRight className="h-4 w-4" /> Browse Properties
              </Button>
            </Link>
          }
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="w-44 p-4 text-xs font-bold text-slate-500 uppercase">Specification</th>
                {items.map((prop) => (
                  <th key={prop.id} className="p-4 align-top">
                    <SafeImage
                      src={prop.images[0]}
                      alt={prop.title}
                      className="mb-2 h-32 w-full rounded-xl object-cover"
                    />
                    <Link
                      to={`/properties/${prop.id}`}
                      className="line-clamp-1 font-display text-sm font-bold text-slate-900 hover:text-[#059669] dark:text-white"
                    >
                      {prop.title}
                    </Link>
                    <button
                      type="button"
                      onClick={() => removeCompareProperty(prop.id)}
                      className="mt-1 text-xs text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {[
                { label: 'Price / Rent', render: (p: (typeof items)[0]) => <strong className="text-[#059669]">{formatINR(p.price, p.intent)}</strong> },
                { label: 'City & Locality', render: (p: (typeof items)[0]) => `${p.locality}, ${p.city}` },
                { label: 'Category', render: (p: (typeof items)[0]) => CATEGORY_LABELS[p.category] },
                { label: 'Built-Up Area', render: (p: (typeof items)[0]) => formatArea(p.builtUpArea, p.areaUnit) },
                { label: 'Carpet Area', render: (p: (typeof items)[0]) => formatArea(p.carpetArea, p.areaUnit) },
                { label: 'Bedrooms / Baths', render: (p: (typeof items)[0]) => `${p.bedrooms} Beds / ${p.bathrooms} Baths` },
                { label: 'Furnishing', render: (p: (typeof items)[0]) => p.furnishing.replace(/_/g, ' ') },
                { label: 'Construction Status', render: (p: (typeof items)[0]) => p.constructionStatus.replace(/_/g, ' ') },
                { label: 'Demo Verification', render: (p: (typeof items)[0]) => <Badge variant="success">{p.verificationStatus}</Badge> },
                { label: 'Amenities', render: (p: (typeof items)[0]) => p.amenities.slice(0, 4).join(', ') },
              ].map((row) => (
                <tr key={row.label}>
                  <td className="p-4 text-xs font-semibold text-slate-500">{row.label}</td>
                  {items.map((p) => (
                    <td key={p.id + row.label} className="p-4 text-xs text-slate-700 dark:text-slate-300">
                      {row.render(p)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
};

export const MapSearchPage: React.FC = () => {
  const properties = usePropertyStore((s) => s.properties).filter(
    (p) => p.listingStatus === 'PUBLISHED',
  );
  const [city, setCity] = useState('ALL');
  const filtered = city === 'ALL' ? properties : properties.filter((p) => p.city === city);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ label: 'Interactive Map Search' }]} />
      <PageHeader
        title="Interactive Property Map Search"
        subtitle="Explore verified demo properties geographically across 10 Indian cities."
        actions={
          <Select value={city} onChange={(e) => setCity(e.target.value)} className="w-48">
            <option value="ALL">All 10 Cities ({properties.length})</option>
            {SUPPORTED_CITIES.map((c) => (
              <option key={c.city} value={c.city}>
                {c.city}
              </option>
            ))}
          </Select>
        }
      />
      <PropertyMap properties={filtered} heightClass="h-[580px]" zoom={city === 'ALL' ? 5 : 11} />
    </div>
  );
};

export const SellPropertyPage: React.FC = () => {
  const navigate = useNavigate();
  const { createProperty } = usePropertyStore();
  const { currentUser, loginAsRole } = useAuthStore();
  const [title, setTitle] = useState('');
  const [intent, setIntent] = useState<ListingIntent>('BUY');
  const [category, setCategory] = useState<PropertyCategory>('APARTMENT');
  const [city, setCity] = useState('Vijayawada');
  const [locality, setLocality] = useState('Benz Circle');
  const [price, setPrice] = useState('8500000');
  const [area, setArea] = useState('1650');
  const [bedrooms, setBedrooms] = useState('3');
  const [description, setDescription] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || Number(price) <= 0) {
      toast.error('Please enter a property title and valid INR price.');
      return;
    }
    const cityObj = SUPPORTED_CITIES.find((c) => c.city === city) ?? SUPPORTED_CITIES[0];
    const seller = currentUser?.role === 'SELLER' ? currentUser : loginAsRole('SELLER');
    const res = createProperty(
      {
        title: title.trim(),
        description:
          description.trim() ||
          `Well-maintained ${CATEGORY_LABELS[category].toLowerCase()} in ${locality}, ${city}.`,
        intent,
        category,
        price: Number(price),
        negotiable: true,
        city,
        locality,
        address: `${locality}, ${city}, ${cityObj.state}`,
        lat: cityObj.lat,
        lng: cityObj.lng,
        builtUpArea: Number(area) || 1500,
        carpetArea: Math.round((Number(area) || 1500) * 0.8),
        areaUnit: category === 'RESIDENTIAL_PLOT' ? 'SQ_YARDS' : category === 'AGRICULTURAL_LAND' ? 'ACRES' : 'SQ_FT',
        bedrooms: Number(bedrooms) || 0,
        bathrooms: Math.max(1, Number(bedrooms) || 1),
        balconies: 2,
        floorNumber: 3,
        totalFloors: 10,
        parkingSpaces: 1,
        furnishing: 'SEMI_FURNISHED',
        constructionStatus: 'READY_TO_MOVE',
        propertyAgeYears: 1,
        facing: 'East',
        amenities: ['24x7 Security', 'Covered Parking', 'Power Backup'],
        nearbyAmenities: [{ name: `${locality} Center`, distance: '1.0 km', type: 'Transit' }],
        images: ['/images/property-fallback.svg'],
        floorPlanUrl: '/images/floorplan-fallback.svg',
        ownerId: seller.id,
        ownerName: seller.name,
        reraNumber: `RERA-${city.slice(0, 3).toUpperCase()}-2026-NEW`,
        verificationStatus: 'PENDING',
        listingStatus: 'PENDING_APPROVAL',
        isFeatured: false,
        isLuxury: Number(price) >= 15000000,
        isTrending: false,
      },
      true,
    );
    if (res.ok) {
      toast.success(res.message);
      navigate('/seller/listings');
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ label: 'Sell or List Property' }]} />
      <PageHeader
        title="List Your Property on EstateHub"
        subtitle="Submit a demo listing straight into the Seller & Verification Officer workflow."
      />
      <Card>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs font-semibold sm:col-span-2">
              Property Title *
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., 3 BHK Sky Villa in Benz Circle"
                className="mt-1"
              />
            </label>
            <label className="text-xs font-semibold">
              Listing Intent
              <Select value={intent} onChange={(e) => setIntent(e.target.value as ListingIntent)} className="mt-1">
                <option value="BUY">For Sale (BUY)</option>
                <option value="RENT">For Rent (RENT)</option>
                <option value="COMMERCIAL">Commercial</option>
              </Select>
            </label>
            <label className="text-xs font-semibold">
              Property Category
              <Select
                value={category}
                onChange={(e) => setCategory(e.target.value as PropertyCategory)}
                className="mt-1"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </label>
            <label className="text-xs font-semibold">
              City
              <Select value={city} onChange={(e) => setCity(e.target.value)} className="mt-1">
                {SUPPORTED_CITIES.map((c) => (
                  <option key={c.city} value={c.city}>
                    {c.city}
                  </option>
                ))}
              </Select>
            </label>
            <label className="text-xs font-semibold">
              Locality
              <Input value={locality} onChange={(e) => setLocality(e.target.value)} className="mt-1" />
            </label>
            <label className="text-xs font-semibold">
              Expected Price / Monthly Rent (INR) *
              <Input type="number" value={price} onChange={(e) => setPrice(e.target.value)} className="mt-1" />
            </label>
            <label className="text-xs font-semibold">
              Built-up Area (sq.ft / sq.yds / acres)
              <Input type="number" value={area} onChange={(e) => setArea(e.target.value)} className="mt-1" />
            </label>
            <label className="text-xs font-semibold">
              Bedrooms
              <Input type="number" value={bedrooms} onChange={(e) => setBedrooms(e.target.value)} className="mt-1" />
            </label>
            <label className="text-xs font-semibold sm:col-span-2">
              Property Description
              <Textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Highlight orientation, nearby landmarks, and amenities..."
                className="mt-1"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <CheckCircle2 className="h-4 w-4 text-[#059669]" /> Submits to Verification Queue (Simulated)
            </span>
            <Button type="submit" variant="secondary">
              <PlusCircle className="h-4 w-4" /> Submit Listing for Verification
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};
