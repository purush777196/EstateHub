import { SUPPORTED_CITIES } from '@/constants';
import type { DemoUser, UserRole } from '@/types';

const FIRST_NAMES = [
  'Aarav', 'Ananya', 'Karthik', 'Divya', 'Rohan', 'Sneha', 'Vikram', 'Priya', 'Siddharth', 'Meera',
  'Arjun', 'Kavya', 'Nikhil', 'Pooja', 'Aditya', 'Lakshmi', 'Harsha', 'Nandini', 'Pranav', 'Swathi',
];
const LAST_NAMES = [
  'Reddy', 'Sharma', 'Rao', 'Nair', 'Patel', 'Kulkarni', 'Iyer', 'Verma', 'Choudhary', 'Naidu',
  'Menon', 'Joshi', 'Gupta', 'Deshmukh', 'Bhat', 'Prasad', 'Raju', 'Sinha', 'Kapoor', 'Murthy',
];

const AVATAR_PALETTES = [
  '0F172A', '059669', '1D4ED8', '7C3AED', 'B45309', '0E7490', 'BE123C', '334155',
];

function makeAvatar(name: string, index: number): string {
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const bg = AVATAR_PALETTES[index % AVATAR_PALETTES.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" rx="40" fill="#${bg}"/><text x="40" y="47" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="26" font-weight="700">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function buildRoleBatch(
  role: UserRole,
  count: number,
  prefix: string,
  offset: number,
  extra?: (i: number, name: string, city: string) => Partial<DemoUser>,
): DemoUser[] {
  return Array.from({ length: count }, (_, i) => {
    const fn = FIRST_NAMES[(i + offset) % FIRST_NAMES.length];
    const ln = LAST_NAMES[(i * 3 + offset) % LAST_NAMES.length];
    const name = `${fn} ${ln}`;
    const city = SUPPORTED_CITIES[(i + offset) % SUPPORTED_CITIES.length].city;
    const id = `${prefix}-${String(i + 1).padStart(3, '0')}`;
    return {
      id,
      name,
      email: `${fn.toLowerCase()}.${ln.toLowerCase()}.${i + 1}@estatehub.demo`,
      phone: `+91 98${String(10000000 + ((i + offset) * 73913) % 89999999).padStart(8, '0')}`,
      role,
      city,
      avatar: makeAvatar(name, i + offset),
      status: i === count - 1 && count > 10 ? 'PENDING' : 'ACTIVE',
      verifiedDemo: i % 4 !== 3,
      joinedAt: `2025-${String(((i % 12) + 1)).padStart(2, '0')}-${String(((i % 24) + 1)).padStart(2, '0')}`,
      ...(extra ? extra(i, name, city) : {}),
    };
  });
}

export const DEMO_BUYERS: DemoUser[] = buildRoleBatch('BUYER', 20, 'buyer', 0);
export const DEMO_SELLERS: DemoUser[] = buildRoleBatch('SELLER', 15, 'seller', 3);
export const DEMO_TENANTS: DemoUser[] = buildRoleBatch('TENANT', 15, 'tenant', 6);
export const DEMO_OWNERS: DemoUser[] = buildRoleBatch('PROPERTY_OWNER', 10, 'owner', 9);

const BUILDER_COMPANIES = [
  'Surya Horizon Developers', 'Amaravati Infra & Estates', 'Emerald Crest Realty',
  'Deccan Skyline Builders', 'Coastal Crown Constructions', 'MetroVertex Homes',
  'Golden Lotus Habitats', 'Vanguard Urban Spaces', 'Pinnacle Living Infra', 'Prestige Bay Developers',
];

export const DEMO_AGENTS: DemoUser[] = buildRoleBatch('AGENT', 15, 'agent', 12, (i, _name, city) => ({
  company: i % 2 === 0 ? 'EstateHub Prime Advisory' : `${city} Urban Realty Partners`,
  reraId: `RERA-AGT-${city.slice(0, 3).toUpperCase()}-${2021 + (i % 5)}-${100 + i}`,
  rating: Number((4.3 + (i % 7) * 0.1).toFixed(1)),
  experienceYears: 3 + (i % 12),
  specialization: i % 3 === 0 ? 'Luxury Villas & Penthouses' : i % 3 === 1 ? 'Commercial & IT Parks' : 'Residential Apartments',
  bio: `Dedicated real estate advisor specializing in verified residential and commercial assets across ${city}.`,
}));

export const DEMO_BUILDERS: DemoUser[] = buildRoleBatch('BUILDER', 10, 'builder', 15, (i, _name, city) => ({
  name: BUILDER_COMPANIES[i % BUILDER_COMPANIES.length],
  company: BUILDER_COMPANIES[i % BUILDER_COMPANIES.length],
  reraId: `RERA-BLD-${city.slice(0, 3).toUpperCase()}-2026-${500 + i}`,
  rating: Number((4.4 + (i % 6) * 0.1).toFixed(1)),
  experienceYears: 8 + (i % 15),
  specialization: i % 2 === 0 ? 'High-Rise Gated Communities' : 'Mixed-Use Townships & Villas',
  bio: `Premier urban developer delivering RERA-registered residential townships and commercial hubs in ${city}.`,
}));

export const DEMO_STAFF: DemoUser[] = [
  {
    id: 'verifier-001',
    name: 'Raghavendra Rao',
    email: 'raghavendra.verifier@estatehub.demo',
    phone: '+91 98490 11223',
    role: 'VERIFICATION_OFFICER',
    city: 'Vijayawada',
    avatar: makeAvatar('Raghavendra Rao', 1),
    status: 'ACTIVE',
    verifiedDemo: true,
    joinedAt: '2025-01-12',
    bio: 'Lead Property Verification Officer handling simulated title & RERA checks.',
  },
  {
    id: 'verifier-002',
    name: 'Shalini Deshmukh',
    email: 'shalini.verifier@estatehub.demo',
    phone: '+91 98490 11224',
    role: 'VERIFICATION_OFFICER',
    city: 'Hyderabad',
    avatar: makeAvatar('Shalini Deshmukh', 4),
    status: 'ACTIVE',
    verifiedDemo: true,
    joinedAt: '2025-02-18',
    bio: 'Senior Inspection Specialist for commercial and residential properties.',
  },
  {
    id: 'finance-001',
    name: 'Suresh Kulkarni',
    email: 'suresh.finance@estatehub.demo',
    phone: '+91 98220 44556',
    role: 'FINANCE_MANAGER',
    city: 'Mumbai',
    avatar: makeAvatar('Suresh Kulkarni', 2),
    status: 'ACTIVE',
    verifiedDemo: true,
    joinedAt: '2025-01-08',
    bio: 'Platform Finance Controller overseeing INR billing, commissions, and reconciliation.',
  },
  {
    id: 'legal-001',
    name: 'Adv. Aparna Iyer',
    email: 'aparna.legal@estatehub.demo',
    phone: '+91 98401 77889',
    role: 'LEGAL_OFFICER',
    city: 'Chennai',
    avatar: makeAvatar('Aparna Iyer', 5),
    status: 'ACTIVE',
    verifiedDemo: true,
    joinedAt: '2025-01-15',
    bio: 'Legal Documentation Officer reviewing simulated sale & lease drafts.',
  },
  {
    id: 'marketing-001',
    name: 'Ritika Kapoor',
    email: 'ritika.marketing@estatehub.demo',
    phone: '+91 98111 33445',
    role: 'MARKETING_MANAGER',
    city: 'Bengaluru',
    avatar: makeAvatar('Ritika Kapoor', 6),
    status: 'ACTIVE',
    verifiedDemo: true,
    joinedAt: '2025-02-01',
    bio: 'Growth & Campaign Strategist managing featured inventory and lead funnels.',
  },
  {
    id: 'analytics-001',
    name: 'Dr. Varun Menon',
    email: 'varun.analytics@estatehub.demo',
    phone: '+91 98450 99001',
    role: 'ANALYTICS_MANAGER',
    city: 'Hyderabad',
    avatar: makeAvatar('Varun Menon', 7),
    status: 'ACTIVE',
    verifiedDemo: true,
    joinedAt: '2025-01-20',
    bio: 'Real Estate Intelligence Lead overseeing valuation interfaces and demand models.',
  },
  {
    id: 'admin-001',
    name: 'Purushotham Naidu',
    email: 'admin@estatehub.demo',
    phone: '+91 98480 00001',
    role: 'SUPER_ADMIN',
    city: 'Amaravati',
    avatar: makeAvatar('Purushotham Naidu', 0),
    status: 'ACTIVE',
    verifiedDemo: true,
    joinedAt: '2025-01-01',
    bio: 'Platform Super Administrator managing governance, moderation, and system configuration.',
  },
];

export const ALL_DEMO_USERS: DemoUser[] = [
  ...DEMO_BUYERS,
  ...DEMO_SELLERS,
  ...DEMO_TENANTS,
  ...DEMO_OWNERS,
  ...DEMO_AGENTS,
  ...DEMO_BUILDERS,
  ...DEMO_STAFF,
];

export function getDefaultUserForRole(role: UserRole): DemoUser {
  return ALL_DEMO_USERS.find((u) => u.role === role) ?? DEMO_BUYERS[0];
}
