import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  Bath,
  BedDouble,
  Building2,
  CheckCircle2,
  Heart,
  MapPin,
  Maximize2,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import { toast } from 'sonner';
import { SafeImage } from '@/components/common';
import { Badge, Button, Card, Input, Select, StatusBadge } from '@/components/ui';
import {
  CATEGORY_LABELS,
  SUPPORTED_CITIES,
  type PropertyFilterState,
} from '@/constants';
import { usePreferenceStore } from '@/store/preferenceStore';
import type { BuilderProject, DemoUser, ListingIntent, Property, PropertyCategory } from '@/types';
import { formatArea, formatINR } from '@/utils';

export const PropertyCard: React.FC<{ property: Property; compact?: boolean }> = ({
  property,
  compact = false,
}) => {
  const { savedPropertyIds, comparePropertyIds, toggleSavedProperty, toggleCompareProperty } =
    usePreferenceStore();
  const isSaved = savedPropertyIds.includes(property.id);
  const isCompared = comparePropertyIds.includes(property.id);

  const handleSave = (e: React.MouseEvent) => {
    e.preventDefault();
    const added = toggleSavedProperty(property.id);
    toast.success(added ? 'Property saved to favourites' : 'Removed from saved properties');
  };

  const handleCompare = (e: React.MouseEvent) => {
    e.preventDefault();
    const res = toggleCompareProperty(property.id);
    if (res.limitReached) {
      toast.error('You can compare up to 4 properties at a time.');
    } else {
      toast.success(res.added ? 'Added to comparison list' : 'Removed from comparison list');
    }
  };

  return (
    <Card className="group flex flex-col overflow-hidden p-0 transition-all duration-300 hover:-translate-y-1 hover:shadow-luxury">
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-900">
        <Link to={`/properties/${property.id}`} className="block h-full w-full">
          <SafeImage
            src={property.images[0]}
            alt={property.title}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        </Link>
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <Badge variant={property.intent === 'RENT' ? 'info' : 'gold'}>
            {property.intent}
          </Badge>
          {property.isFeatured && (
            <Badge variant="gold">
              <Sparkles className="h-3 w-3" /> Featured
            </Badge>
          )}
          {property.verificationStatus === 'VERIFIED' && (
            <Badge variant="success">
              <ShieldCheck className="h-3 w-3" /> Demo Verified
            </Badge>
          )}
        </div>
        <div className="absolute top-3 right-3 flex gap-1.5">
          <button
            type="button"
            onClick={handleSave}
            aria-label={isSaved ? 'Remove from saved properties' : 'Save property'}
            className={`rounded-full p-2 backdrop-blur-md transition ${
              isSaved
                ? 'bg-rose-500 text-white'
                : 'bg-slate-900/60 text-white hover:bg-slate-900/80'
            }`}
          >
            <Heart className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={handleCompare}
            aria-label="Compare property"
            className={`rounded-full p-2 backdrop-blur-md transition ${
              isCompared
                ? 'bg-[#D4AF37] text-[#0F172A]'
                : 'bg-slate-900/60 text-white hover:bg-slate-900/80'
            }`}
          >
            <ArrowLeftRight className="h-4 w-4" />
          </button>
        </div>
        <div className="absolute right-3 bottom-3 rounded-xl bg-slate-950/80 px-3 py-1.5 text-sm font-bold text-white backdrop-blur-md">
          {formatINR(property.price, property.intent)}
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <div className="mb-1 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-[#059669]">{CATEGORY_LABELS[property.category]}</span>
            <span>{property.constructionStatus.replace(/_/g, ' ')}</span>
          </div>
          <Link
            to={`/properties/${property.id}`}
            className="line-clamp-1 font-display text-base font-bold text-slate-900 hover:text-[#059669] dark:text-white"
          >
            {property.title}
          </Link>
          <p className="mt-1 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#D4AF37]" />
            <span className="truncate">
              {property.locality}, {property.city}
            </span>
          </p>
        </div>

        {!compact && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
            <div className="flex items-center gap-3">
              {property.bedrooms > 0 && (
                <span className="inline-flex items-center gap-1">
                  <BedDouble className="h-3.5 w-3.5 text-slate-400" />
                  {property.bedrooms} Beds
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Bath className="h-3.5 w-3.5 text-slate-400" />
                {property.bathrooms} Baths
              </span>
              <span className="inline-flex items-center gap-1">
                <Maximize2 className="h-3.5 w-3.5 text-slate-400" />
                {formatArea(property.builtUpArea, property.areaUnit)}
              </span>
            </div>
            <Link
              to={`/properties/${property.id}`}
              className="font-semibold text-[#059669] hover:underline"
            >
              Details &rarr;
            </Link>
          </div>
        )}
      </div>
    </Card>
  );
};

export const PropertyFiltersBar: React.FC<{
  filters: PropertyFilterState;
  onChange: (next: PropertyFilterState) => void;
  onReset: () => void;
}> = ({ filters, onChange, onReset }) => (
  <Card className="space-y-3">
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <Input
        placeholder="Search title, locality, RERA..."
        value={filters.search}
        onChange={(e) => onChange({ ...filters, search: e.target.value })}
      />
      <Select
        aria-label="Filter by city"
        value={filters.city}
        onChange={(e) => onChange({ ...filters, city: e.target.value })}
      >
        <option value="ALL">All 10 Cities</option>
        {SUPPORTED_CITIES.map((c) => (
          <option key={c.city} value={c.city}>
            {c.city}
          </option>
        ))}
      </Select>
      <Select
        aria-label="Filter by intent"
        value={filters.intent}
        onChange={(e) => onChange({ ...filters, intent: e.target.value as ListingIntent | 'ALL' })}
      >
        <option value="ALL">Buy / Rent / Commercial</option>
        <option value="BUY">Buy</option>
        <option value="RENT">Rent</option>
        <option value="COMMERCIAL">Commercial</option>
      </Select>
      <Select
        aria-label="Filter by category"
        value={filters.category}
        onChange={(e) =>
          onChange({ ...filters, category: e.target.value as PropertyCategory | 'ALL' })
        }
      >
        <option value="ALL">All Property Types</option>
        {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
          <option key={k} value={k}>
            {label}
          </option>
        ))}
      </Select>
      <Select
        aria-label="Sort properties"
        value={filters.sortBy}
        onChange={(e) =>
          onChange({ ...filters, sortBy: e.target.value as PropertyFilterState['sortBy'] })
        }
      >
        <option value="featured">Sort: Featured First</option>
        <option value="price_asc">Price: Low to High</option>
        <option value="price_desc">Price: High to Low</option>
        <option value="newest">Newest Listed</option>
      </Select>
    </div>

    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
      <Input
        type="number"
        placeholder="Min Price (INR)"
        value={filters.minPrice}
        onChange={(e) => onChange({ ...filters, minPrice: e.target.value })}
      />
      <Input
        type="number"
        placeholder="Max Price (INR)"
        value={filters.maxPrice}
        onChange={(e) => onChange({ ...filters, maxPrice: e.target.value })}
      />
      <Select
        aria-label="Filter by bedrooms"
        value={filters.bedrooms}
        onChange={(e) => onChange({ ...filters, bedrooms: e.target.value })}
      >
        <option value="ALL">Any BHK</option>
        <option value="2">2+ BHK</option>
        <option value="3">3+ BHK</option>
        <option value="4">4+ BHK</option>
      </Select>
      <Select
        aria-label="Filter by furnishing"
        value={filters.furnishing}
        onChange={(e) => onChange({ ...filters, furnishing: e.target.value })}
      >
        <option value="ALL">Any Furnishing</option>
        <option value="FURNISHED">Furnished</option>
        <option value="SEMI_FURNISHED">Semi-Furnished</option>
        <option value="UNFURNISHED">Unfurnished</option>
      </Select>
      <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300">
        <input
          type="checkbox"
          checked={filters.verifiedOnly}
          onChange={(e) => onChange({ ...filters, verifiedOnly: e.target.checked })}
          className="h-4 w-4 accent-[#059669]"
        />
        Demo Verified Only
      </label>
      <Button variant="outline" size="sm" onClick={onReset}>
        Clear Filters
      </Button>
    </div>
  </Card>
);

export const AgentCard: React.FC<{ agent: DemoUser }> = ({ agent }) => (
  <Card className="flex flex-col justify-between gap-4 transition hover:shadow-luxury">
    <div className="flex items-center gap-3">
      <img src={agent.avatar} alt={agent.name} className="h-14 w-14 rounded-full object-cover" />
      <div className="min-w-0">
        <h3 className="truncate font-display text-base font-bold text-slate-900 dark:text-white">
          {agent.name}
        </h3>
        <p className="truncate text-xs text-[#059669]">{agent.company}</p>
        <p className="text-xs text-slate-500">
          {agent.city} &bull; {agent.experienceYears} yrs exp
        </p>
      </div>
    </div>
    <p className="line-clamp-2 text-xs text-slate-600 dark:text-slate-300">{agent.bio}</p>
    <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
      <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
        <Star className="h-3.5 w-3.5 fill-current" /> {agent.rating}
      </span>
      <Link to={`/agents/${agent.id}`} className="font-semibold text-[#059669] hover:underline">
        View Profile &rarr;
      </Link>
    </div>
  </Card>
);

export const BuilderCard: React.FC<{ builder: DemoUser }> = ({ builder }) => (
  <Card className="flex flex-col justify-between gap-4 transition hover:shadow-luxury">
    <div className="flex items-center gap-3">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0F172A] text-[#D4AF37]">
        <Building2 className="h-6 w-6" />
      </div>
      <div className="min-w-0">
        <h3 className="truncate font-display text-base font-bold text-slate-900 dark:text-white">
          {builder.name}
        </h3>
        <p className="text-xs text-slate-500">
          {builder.city} &bull; {builder.reraId}
        </p>
      </div>
    </div>
    <p className="line-clamp-2 text-xs text-slate-600 dark:text-slate-300">{builder.bio}</p>
    <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
      <Badge variant="success">
        <CheckCircle2 className="h-3 w-3" /> RERA Registered (Demo)
      </Badge>
      <Link to={`/builders/${builder.id}`} className="font-semibold text-[#059669] hover:underline">
        Projects &rarr;
      </Link>
    </div>
  </Card>
);

export const ProjectCard: React.FC<{ project: BuilderProject }> = ({ project }) => (
  <Card className="overflow-hidden p-0 transition hover:shadow-luxury">
    <div className="relative aspect-[16/10] bg-slate-900">
      <SafeImage
        src={project.images[0]}
        alt={project.name}
        className="h-full w-full object-cover"
      />
      <div className="absolute top-3 left-3">
        <StatusBadge status={project.status} />
      </div>
      <div className="absolute right-3 bottom-3 rounded-lg bg-slate-950/80 px-2.5 py-1 text-xs font-bold text-white">
        From {formatINR(project.startingPrice)}
      </div>
    </div>
    <div className="space-y-2 p-4">
      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
        {project.name}
      </h3>
      <p className="text-xs text-slate-500">
        By {project.builderName} &bull; {project.locality}, {project.city}
      </p>
      <div className="flex items-center justify-between pt-2 text-xs">
        <span className="font-semibold text-[#059669]">
          {project.availableUnits} / {project.totalUnits} units available
        </span>
        <Link to={`/projects/${project.id}`} className="font-semibold text-[#0F172A] hover:underline dark:text-amber-300">
          Explore &rarr;
        </Link>
      </div>
    </div>
  </Card>
);
