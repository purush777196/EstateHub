import { ALL_AMENITIES, SUPPORTED_CITIES } from '@/constants';
import { DEMO_AGENTS, DEMO_BUILDERS, DEMO_OWNERS, DEMO_SELLERS } from '@/data/users';
import type {
  AreaUnit,
  BuilderProject,
  ConstructionStatus,
  FurnishingType,
  ListingIntent,
  ProjectUnit,
  Property,
  PropertyCategory,
  PropertyListingStatus,
  VerificationStatus,
} from '@/types';

const CITY_LOCALITIES: Record<string, string[]> = {
  Vijayawada: ['Benz Circle', 'Gollapudi', 'Poranki', 'Patamata', 'Moghalrajpuram'],
  Guntur: ['Brodipet', 'Lakshmipuram', 'Pattabhipuram', 'Arundelpet', 'Gorantla'],
  Amaravati: ['Tulluru', 'Mandadam', 'Velagapudi', 'Rayapudi', 'Nelapadu'],
  Visakhapatnam: ['MVP Colony', 'Beach Road', 'Madhurawada', 'Seethammadhara', 'Rushikonda'],
  Hyderabad: ['Jubilee Hills', 'Gachibowli', 'Kondapur', 'Banjara Hills', 'Kokapet'],
  Bengaluru: ['Indiranagar', 'Whitefield', 'Koramangala', 'Sadashivanagar', 'HSR Layout'],
  Chennai: ['Adyar', 'Anna Nagar', 'OMR Sholinganallur', 'Velachery', 'Boat Club Road'],
  Mumbai: ['Bandra West', 'Worli', 'Powai', 'Lower Parel', 'Juhu'],
  Pune: ['Koregaon Park', 'Baner', 'Hinjewadi', 'Kalyani Nagar', 'Viman Nagar'],
  Delhi: ['Vasant Vihar', 'Greater Kailash', 'Hauz Khas', 'Dwarka Sector 12', 'Saket'],
};

const PHOTO_POOLS: Record<PropertyCategory, string[]> = {
  APARTMENT: [
    'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1200&q=80',
  ],
  INDEPENDENT_HOUSE: [
    'https://images.unsplash.com/photo-1568605114967-8130f3a36994?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1570129477492-45c003edd2be?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
  ],
  VILLA: [
    'https://images.unsplash.com/photo-1613977257363-707ba9348227?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80',
  ],
  RESIDENTIAL_PLOT: [
    'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1200&q=80',
  ],
  AGRICULTURAL_LAND: [
    'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1560493676-04071c5f467b?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1625246333195-78d9c38ad449?auto=format&fit=crop&w=1200&q=80',
  ],
  OFFICE_SPACE: [
    'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1497366811353-6870744d04b2?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80',
  ],
  WAREHOUSE: [
    'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1553413077-190dd305871c?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1565891741441-64926e441838?auto=format&fit=crop&w=1200&q=80',
  ],
};

const CATEGORIES: PropertyCategory[] = [
  'APARTMENT',
  'INDEPENDENT_HOUSE',
  'VILLA',
  'RESIDENTIAL_PLOT',
  'AGRICULTURAL_LAND',
  'OFFICE_SPACE',
  'WAREHOUSE',
];

const ADJECTIVES = [
  'Emerald Crest', 'Sovereign', 'Skyline', 'Royal Pavilion', 'Golden Lotus',
  'Imperial Bay', 'Verdant', 'Heritage', 'Aurelia', 'Crescent Park',
];

const CATEGORY_TITLES: Record<PropertyCategory, string> = {
  APARTMENT: 'Sky Residences',
  INDEPENDENT_HOUSE: 'Independent Residence',
  VILLA: 'Signature Villa',
  RESIDENTIAL_PLOT: 'Corner Villa Plot',
  AGRICULTURAL_LAND: 'Fertile Green Acreage',
  OFFICE_SPACE: 'Grade-A Corporate Suite',
  WAREHOUSE: 'Logistics & Fulfillment Hub',
};

// Generate 15 Construction Projects first so properties can link to them
export const DEMO_PROJECTS: BuilderProject[] = Array.from({ length: 15 }, (_, i) => {
  const cityInfo = SUPPORTED_CITIES[i % SUPPORTED_CITIES.length];
  const localities = CITY_LOCALITIES[cityInfo.city];
  const locality = localities[i % localities.length];
  const builder = DEMO_BUILDERS[i % DEMO_BUILDERS.length];
  const totalUnits = 48 + (i % 5) * 24;
  const availableUnits = Math.max(8, Math.floor(totalUnits * 0.45));
  const status = i < 10 ? 'ONGOING' : i < 13 ? 'COMPLETED' : 'UPCOMING';

  return {
    id: `proj-${String(i + 1).padStart(3, '0')}`,
    name: `${ADJECTIVES[i % ADJECTIVES.length]} ${i % 2 === 0 ? 'Towers' : 'Enclave'}`,
    builderId: builder.id,
    builderName: builder.name,
    city: cityInfo.city,
    locality,
    status,
    approvalStatus: i === 14 ? 'PENDING_REVIEW' : 'APPROVED',
    reraNumber: `RERA-${cityInfo.city.slice(0, 3).toUpperCase()}-PRJ-${2026}-${101 + i}`,
    totalUnits,
    availableUnits,
    startingPrice: 4800000 + (i % 6) * 2200000,
    completionDate: status === 'COMPLETED' ? '2025-11-30' : `2027-${String((i % 11) + 1).padStart(2, '0')}-28`,
    amenities: ALL_AMENITIES.slice(0, 8 + (i % 5)),
    images: PHOTO_POOLS[i % 3 === 0 ? 'VILLA' : 'APARTMENT'],
    description: `Flagship gated development by ${builder.name} in ${locality}, ${cityInfo.city} featuring smart security, landscaped podiums, and sustainable architecture.`,
    milestones: [
      {
        id: `ms-${i}-1`,
        phase: 'Phase 1',
        title: 'Excavation & Foundation Piling',
        completionPercent: 100,
        expectedDate: '2025-06-15',
        status: 'COMPLETED',
        notes: 'Structural footing cleared simulated quality check.',
      },
      {
        id: `ms-${i}-2`,
        phase: 'Phase 2',
        title: 'Superstructure & Tower Slabs',
        completionPercent: status === 'COMPLETED' ? 100 : 72,
        expectedDate: '2026-09-30',
        status: status === 'COMPLETED' ? 'COMPLETED' : 'IN_PROGRESS',
        notes: 'Core towers progressing on schedule.',
      },
      {
        id: `ms-${i}-3`,
        phase: 'Phase 3',
        title: 'Facade, MEP & Interior Fit-Out',
        completionPercent: status === 'COMPLETED' ? 100 : 25,
        expectedDate: '2027-04-15',
        status: status === 'COMPLETED' ? 'COMPLETED' : 'UPCOMING',
        notes: 'Smart metering and clubhouse interiors scheduled.',
      },
    ],
  };
});

export const DEMO_PROJECT_UNITS: ProjectUnit[] = DEMO_PROJECTS.slice(0, 6).flatMap((proj, pIdx) =>
  Array.from({ length: 12 }, (_, uIdx) => {
    const floor = Math.floor(uIdx / 4) + 1;
    const statuses: ProjectUnit['status'][] = ['AVAILABLE', 'AVAILABLE', 'RESERVED', 'BOOKED', 'SOLD'];
    return {
      id: `unit-${proj.id}-${uIdx + 1}`,
      projectId: proj.id,
      tower: uIdx % 2 === 0 ? 'Tower A' : 'Tower B',
      block: 'Block 1',
      floor,
      unitNumber: `${uIdx % 2 === 0 ? 'A' : 'B'}-${floor}0${(uIdx % 4) + 1}`,
      configuration: uIdx % 3 === 0 ? '3 BHK Luxe' : uIdx % 3 === 1 ? '2 BHK Smart' : '4 BHK Sky Villa',
      areaSqFt: uIdx % 3 === 0 ? 1850 : uIdx % 3 === 1 ? 1320 : 2650,
      price: proj.startingPrice + uIdx * 450000,
      status: statuses[(pIdx + uIdx) % statuses.length],
    };
  }),
);

// Generate exactly 50 Properties across all 10 cities and all categories
export const DEMO_PROPERTIES: Property[] = Array.from({ length: 50 }, (_, i) => {
  const cityInfo = SUPPORTED_CITIES[i % SUPPORTED_CITIES.length];
  const localities = CITY_LOCALITIES[cityInfo.city];
  const locality = localities[(i * 2) % localities.length];

  // Ensure broad coverage across Buy, Rent, Commercial and all 7 categories
  const category = CATEGORIES[i % CATEGORIES.length];
  let intent: ListingIntent = 'BUY';
  if (category === 'OFFICE_SPACE' || category === 'WAREHOUSE') {
    intent = 'COMMERCIAL';
  } else if (i % 3 === 1) {
    intent = 'RENT';
  }

  let areaUnit: AreaUnit = 'SQ_FT';
  let builtUpArea = 1450 + (i % 8) * 320;
  let carpetArea = Math.round(builtUpArea * 0.78);
  if (category === 'RESIDENTIAL_PLOT') {
    areaUnit = 'SQ_YARDS';
    builtUpArea = 200 + (i % 6) * 80;
    carpetArea = builtUpArea;
  } else if (category === 'AGRICULTURAL_LAND') {
    areaUnit = 'ACRES';
    builtUpArea = 2 + (i % 5) * 1.5;
    carpetArea = builtUpArea;
  }

  // Price tiers: affordable, mid-range, luxury
  let price = 4500000 + (i % 10) * 1850000;
  if (intent === 'RENT') {
    price = 18000 + (i % 9) * 8500;
  } else if (category === 'VILLA' || i % 7 === 0) {
    price = 16500000 + (i % 5) * 6500000;
  } else if (category === 'OFFICE_SPACE' || category === 'WAREHOUSE') {
    price = 12000000 + (i % 6) * 4500000;
  } else if (category === 'RESIDENTIAL_PLOT') {
    price = 3200000 + (i % 7) * 950000;
  } else if (category === 'AGRICULTURAL_LAND') {
    price = 2800000 + (i % 6) * 1200000;
  }

  const bedrooms =
    category === 'RESIDENTIAL_PLOT' || category === 'AGRICULTURAL_LAND' || category === 'OFFICE_SPACE' || category === 'WAREHOUSE'
      ? 0
      : 2 + (i % 3);
  const bathrooms = bedrooms > 0 ? bedrooms : category === 'OFFICE_SPACE' ? 2 : 1;

  const furnishings: FurnishingType[] = ['UNFURNISHED', 'SEMI_FURNISHED', 'FURNISHED'];
  const constructionStatuses: ConstructionStatus[] = ['READY_TO_MOVE', 'UNDER_CONSTRUCTION', 'NEW_LAUNCH'];

  const seller = DEMO_SELLERS[i % DEMO_SELLERS.length];
  const owner = DEMO_OWNERS[i % DEMO_OWNERS.length];
  const agent = DEMO_AGENTS[i % DEMO_AGENTS.length];
  const project = i % 4 === 0 ? DEMO_PROJECTS[i % DEMO_PROJECTS.length] : undefined;

  // Keep 44 PUBLISHED, 3 PENDING_APPROVAL, 2 DRAFT, 1 APPROVED for realistic workflow demo
  let listingStatus: PropertyListingStatus = 'PUBLISHED';
  let verificationStatus: VerificationStatus = i % 5 === 0 ? 'UNDER_REVIEW' : 'VERIFIED';
  if (i >= 44 && i < 47) {
    listingStatus = 'PENDING_APPROVAL';
    verificationStatus = 'PENDING';
  } else if (i >= 47 && i < 49) {
    listingStatus = 'DRAFT';
    verificationStatus = 'PENDING';
  } else if (i === 49) {
    listingStatus = 'APPROVED';
    verificationStatus = 'VERIFIED';
  }

  const isLuxury = price >= 15000000 || category === 'VILLA';
  const titlePrefix = bedrooms > 0 ? `${bedrooms} BHK ` : '';
  const title = `${titlePrefix}${ADJECTIVES[i % ADJECTIVES.length]} ${CATEGORY_TITLES[category]} in ${locality}`;

  const latOffset = ((i % 9) - 4) * 0.012;
  const lngOffset = (((i * 3) % 9) - 4) * 0.012;

  return {
    id: `prop-${String(i + 1).padStart(3, '0')}`,
    title,
    slug: `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${i + 1}`,
    description: `Thoughtfully planned ${CATEGORY_TITLES[category].toLowerCase()} in ${locality}, ${cityInfo.city}. Offers seamless connectivity, premium finishes, and verified simulated documentation on EstateHub.`,
    intent,
    category,
    price,
    negotiable: i % 2 === 0,
    priceHistory: [
      { date: '2025-07-01', price: Math.round(price * 0.92) },
      { date: '2025-11-01', price: Math.round(price * 0.96) },
      { date: '2026-03-01', price },
    ],
    city: cityInfo.city,
    locality,
    address: `Plot ${12 + i}, ${locality} Main Road, ${cityInfo.city}, ${cityInfo.state}`,
    lat: Number((cityInfo.lat + latOffset).toFixed(4)),
    lng: Number((cityInfo.lng + lngOffset).toFixed(4)),
    builtUpArea,
    carpetArea,
    areaUnit,
    bedrooms,
    bathrooms,
    balconies: bedrooms > 0 ? 1 + (i % 2) : 0,
    floorNumber: category === 'APARTMENT' || category === 'OFFICE_SPACE' ? 2 + (i % 14) : 0,
    totalFloors: category === 'APARTMENT' || category === 'OFFICE_SPACE' ? 18 : 2,
    parkingSpaces: 1 + (i % 3),
    furnishing: furnishings[i % furnishings.length],
    constructionStatus: constructionStatuses[i % constructionStatuses.length],
    propertyAgeYears: i % 6,
    facing: (['East', 'North', 'North-East', 'West', 'South'] as const)[i % 5],
    amenities: ALL_AMENITIES.slice(i % 4, (i % 4) + 6),
    nearbyAmenities: [
      { name: `${locality} Metro / Transit Hub`, distance: '1.2 km', type: 'Transit' },
      { name: 'Apollo Wellness & Diagnostics', distance: '1.8 km', type: 'Healthcare' },
      { name: 'Global International Academy', distance: '2.1 km', type: 'Education' },
      { name: 'Central Business Galleria', distance: '2.6 km', type: 'Shopping' },
    ],
    images: PHOTO_POOLS[category],
    floorPlanUrl: '/images/floorplan-fallback.svg',
    virtualTourUrl: 'https://estatehub.demo/virtual-tour',
    ownerId: intent === 'RENT' ? owner.id : seller.id,
    ownerName: intent === 'RENT' ? owner.name : seller.name,
    agentId: agent.id,
    agentName: agent.name,
    builderId: project?.builderId,
    projectId: project?.id,
    reraNumber: `RERA-${cityInfo.city.slice(0, 3).toUpperCase()}-2026-${300 + i}`,
    verificationStatus,
    listingStatus,
    isFeatured: i < 12,
    isLuxury,
    isTrending: i % 4 === 0,
    viewsCount: 240 + i * 37,
    createdAt: `2026-0${(i % 9) + 1}-${String((i % 25) + 1).padStart(2, '0')}`,
    updatedAt: `2026-12-${String((i % 27) + 1).padStart(2, '0')}`,
  };
});
