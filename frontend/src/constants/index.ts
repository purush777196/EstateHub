import type { CityCoordinate, PropertyCategory, UserRole } from '@/types';

export const ROLE_META: Record<
  UserRole,
  { label: string; route: string; description: string; badgeColor: string; teamMember: string }
> = {
  BUYER: {
    label: 'Property Buyer',
    route: '/buyer',
    description: 'Discover properties, compare homes, schedule visits, and track offers.',
    badgeColor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
    teamMember: 'Member 1 (PR 001–010)',
  },
  SELLER: {
    label: 'Property Seller',
    route: '/seller',
    description: 'Create listings, manage pricing & media, respond to buyer offers.',
    badgeColor: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
    teamMember: 'Member 1 (PR 011–020)',
  },
  TENANT: {
    label: 'Tenant',
    route: '/tenant',
    description: 'Find rentals, manage leases, pay rent, and log maintenance requests.',
    badgeColor: 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300',
    teamMember: 'Member 1 (PR 021–030)',
  },
  PROPERTY_OWNER: {
    label: 'Property Owner',
    route: '/owner',
    description: 'Manage rental portfolio, tenants, rent collection, and maintenance.',
    badgeColor: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300',
    teamMember: 'Member 2 (PR 031–040)',
  },
  AGENT: {
    label: 'Real Estate Agent',
    route: '/agent',
    description: 'Manage CRM leads, client portfolios, site visits, deals, and commissions.',
    badgeColor: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
    teamMember: 'Member 2 (PR 041–050)',
  },
  BUILDER: {
    label: 'Builder & Developer',
    route: '/builder',
    description: 'Oversee construction projects, tower unit inventory, milestones, and bookings.',
    badgeColor: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
    teamMember: 'Member 2 (PR 051–060)',
  },
  VERIFICATION_OFFICER: {
    label: 'Verification Officer',
    route: '/verification',
    description: 'Review simulated property documents, RERA info, and site inspections.',
    badgeColor: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300',
    teamMember: 'Member 3 (PR 061–070)',
  },
  FINANCE_MANAGER: {
    label: 'Finance Manager',
    route: '/finance',
    description: 'Track INR transactions, invoices, commissions, refunds, and reconciliation.',
    badgeColor: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300',
    teamMember: 'Member 3 (PR 071–080)',
  },
  LEGAL_OFFICER: {
    label: 'Legal Officer',
    route: '/legal',
    description: 'Review simulated sale & rental agreements, compliance, and disputes.',
    badgeColor: 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300',
    teamMember: 'Member 3 (PR 081–090)',
  },
  MARKETING_MANAGER: {
    label: 'Marketing Manager',
    route: '/marketing',
    description: 'Run property campaigns, featured listings, banners, and lead analytics.',
    badgeColor: 'bg-pink-100 text-pink-800 dark:bg-pink-900/40 dark:text-pink-300',
    teamMember: 'Member 4 (PR 091–100)',
  },
  ANALYTICS_MANAGER: {
    label: 'Analytics & AI Manager',
    route: '/analytics',
    description: 'Explore price trends, deterministic AI valuation, ROI & demand forecasts.',
    badgeColor: 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-300',
    teamMember: 'Member 4 (PR 101–110)',
  },
  SUPER_ADMIN: {
    label: 'Super Administrator',
    route: '/admin',
    description: 'Moderate users, properties, roles, complaints, content, and audit logs.',
    badgeColor: 'bg-slate-900 text-amber-300 dark:bg-amber-500/20 dark:text-amber-300',
    teamMember: 'Member 4 (PR 111–120)',
  },
};

export const SUPPORTED_CITIES: CityCoordinate[] = [
  { city: 'Vijayawada', state: 'Andhra Pradesh', lat: 16.5062, lng: 80.648 },
  { city: 'Guntur', state: 'Andhra Pradesh', lat: 16.3067, lng: 80.4365 },
  { city: 'Amaravati', state: 'Andhra Pradesh', lat: 16.5131, lng: 80.5165 },
  { city: 'Visakhapatnam', state: 'Andhra Pradesh', lat: 17.6868, lng: 83.2185 },
  { city: 'Hyderabad', state: 'Telangana', lat: 17.385, lng: 78.4867 },
  { city: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lng: 77.5946 },
  { city: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707 },
  { city: 'Mumbai', state: 'Maharashtra', lat: 19.076, lng: 72.8777 },
  { city: 'Pune', state: 'Maharashtra', lat: 18.5204, lng: 73.8567 },
  { city: 'Delhi', state: 'Delhi NCR', lat: 28.6139, lng: 77.209 },
];

export const CATEGORY_LABELS: Record<PropertyCategory, string> = {
  APARTMENT: 'Apartments & Flats',
  INDEPENDENT_HOUSE: 'Independent Houses',
  VILLA: 'Luxury Villas',
  RESIDENTIAL_PLOT: 'Residential Plots',
  AGRICULTURAL_LAND: 'Agricultural Land',
  OFFICE_SPACE: 'Office Spaces',
  WAREHOUSE: 'Warehouses',
};

export const ALL_AMENITIES = [
  'Swimming Pool',
  'Clubhouse',
  '24x7 Security',
  'Covered Parking',
  'Power Backup',
  'Gymnasium',
  'EV Charging',
  'Landscaped Garden',
  'Children Play Area',
  'Smart Home Automation',
  'CCTV Surveillance',
  'Rainwater Harvesting',
  'Concierge Desk',
  'High-Speed Elevators',
];

export interface PropertyFilterState {
  search: string;
  city: string;
  intent: import('@/types').ListingIntent | 'ALL';
  category: PropertyCategory | 'ALL';
  minPrice: string;
  maxPrice: string;
  bedrooms: string;
  furnishing: string;
  constructionStatus: string;
  verifiedOnly: boolean;
  sortBy: 'featured' | 'price_asc' | 'price_desc' | 'newest';
}

export const DEFAULT_PROPERTY_FILTERS: PropertyFilterState = {
  search: '',
  city: 'ALL',
  intent: 'ALL',
  category: 'ALL',
  minPrice: '',
  maxPrice: '',
  bedrooms: 'ALL',
  furnishing: 'ALL',
  constructionStatus: 'ALL',
  verifiedOnly: false,
  sortBy: 'featured',
};
