import { DEMO_PROPERTIES } from '@/data/properties';
import {
  DEMO_AGENTS,
  DEMO_BUYERS,
  DEMO_OWNERS,
  DEMO_STAFF,
  DEMO_TENANTS,
} from '@/data/users';
import type {
  AgentLead,
  LegalDispute,
  LegalDocument,
  MaintenanceRequest,
  PropertyEnquiry,
  PropertyOffer,
  PropertyVisit,
  RentalAgreement,
  RentalApplication,
  VerificationRequest,
} from '@/types';

const buyProps = DEMO_PROPERTIES.filter((p) => p.intent !== 'RENT');
const rentProps = DEMO_PROPERTIES.filter((p) => p.intent === 'RENT');

// 50 Property Enquiries
export const DEMO_ENQUIRIES: PropertyEnquiry[] = Array.from({ length: 50 }, (_, i) => {
  const prop = DEMO_PROPERTIES[i % DEMO_PROPERTIES.length];
  const buyer = DEMO_BUYERS[i % DEMO_BUYERS.length];
  const statuses: PropertyEnquiry['status'][] = ['NEW', 'RESPONDED', 'IN_NEGOTIATION', 'CLOSED'];
  const status = statuses[i % statuses.length];
  return {
    id: `enq-${String(i + 1).padStart(3, '0')}`,
    propertyId: prop.id,
    propertyTitle: prop.title,
    buyerId: buyer.id,
    buyerName: buyer.name,
    buyerEmail: buyer.email,
    recipientId: prop.ownerId,
    recipientName: prop.ownerName,
    message: `Interested in ${prop.title}. Could you share floor plan details and availability for a weekend visit?`,
    response:
      status !== 'NEW'
        ? `Thank you ${buyer.name}. The unit is available; we have shared the brochure and can arrange a site visit.`
        : undefined,
    status,
    createdAt: `2026-12-${String((i % 26) + 1).padStart(2, '0')}T10:30:00Z`,
    updatedAt: `2026-12-${String((i % 27) + 1).padStart(2, '0')}T14:00:00Z`,
  };
});

// 30 Property Visits
export const DEMO_VISITS: PropertyVisit[] = Array.from({ length: 30 }, (_, i) => {
  const prop = DEMO_PROPERTIES[i % DEMO_PROPERTIES.length];
  const buyer = DEMO_BUYERS[i % DEMO_BUYERS.length];
  const statuses: PropertyVisit['status'][] = ['REQUESTED', 'CONFIRMED', 'COMPLETED', 'RESCHEDULED', 'CANCELLED'];
  return {
    id: `vis-${String(i + 1).padStart(3, '0')}`,
    propertyId: prop.id,
    propertyTitle: prop.title,
    propertyCity: prop.city,
    buyerId: buyer.id,
    buyerName: buyer.name,
    hostId: prop.ownerId,
    hostName: prop.ownerName,
    scheduledDate: `2027-01-${String((i % 25) + 2).padStart(2, '0')}`,
    timeSlot: i % 2 === 0 ? '10:30 AM' : '04:00 PM',
    visitType: i % 4 === 0 ? 'VIRTUAL' : 'IN_PERSON',
    status: statuses[i % statuses.length],
    original: statuses[i % statuses.length] === 'RESCHEDULED' ? {
      scheduledDate: `2027-01-${String((i % 25) + 2).padStart(2, '0')}`,
      timeSlot: '12:00 PM', status: 'CONFIRMED', notes: 'Original walkthrough appointment.',
    } : undefined,
    notes: 'Buyer requested parking and clubhouse walkthrough.',
    createdAt: `2026-12-${String((i % 25) + 1).padStart(2, '0')}`,
  };
});

// 30 Property Offers
export const DEMO_OFFERS: PropertyOffer[] = Array.from({ length: 30 }, (_, i) => {
  const prop = buyProps[i % buyProps.length];
  const buyer = DEMO_BUYERS[i % DEMO_BUYERS.length];
  const statuses: PropertyOffer['status'][] = ['SUBMITTED', 'UNDER_REVIEW', 'COUNTERED', 'ACCEPTED', 'REJECTED'];
  const status = statuses[i % statuses.length];
  const offerAmount = Math.round(prop.price * (0.91 + (i % 5) * 0.015));
  return {
    id: `off-${String(i + 1).padStart(3, '0')}`,
    propertyId: prop.id,
    propertyTitle: prop.title,
    askingPrice: prop.price,
    offerAmount,
    counterAmount: status === 'COUNTERED' ? Math.round(prop.price * 0.97) : undefined,
    buyerId: buyer.id,
    buyerName: buyer.name,
    sellerId: prop.ownerId,
    sellerName: prop.ownerName,
    status,
    financingType: i % 3 === 0 ? 'SELF_FUNDED' : 'HOME_LOAN',
    notes: 'Pre-approved financing ready for 30-day simulated closure.',
    timeline: [
      { date: '2026-12-10', actor: buyer.name, action: 'Submitted initial demo offer' },
      ...(status !== 'SUBMITTED'
        ? [{ date: '2026-12-14', actor: prop.ownerName, action: `Updated status to ${status}` }]
        : []),
    ],
    createdAt: `2026-12-${String((i % 24) + 1).padStart(2, '0')}`,
  };
});

// 30 Rental Applications
export const DEMO_RENTAL_APPLICATIONS: RentalApplication[] = Array.from({ length: 30 }, (_, i) => {
  const prop = rentProps[i % rentProps.length];
  const tenant = DEMO_TENANTS[i % DEMO_TENANTS.length];
  const statuses: RentalApplication['status'][] = ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'WITHDRAWN'];
  return {
    id: `rapp-${String(i + 1).padStart(3, '0')}`,
    propertyId: prop.id,
    propertyTitle: prop.title,
    propertyCity: prop.city,
    monthlyRent: prop.price,
    tenantId: tenant.id,
    tenantName: tenant.name,
    ownerId: prop.ownerId,
    ownerName: prop.ownerName,
    moveInDate: `2027-01-${String((i % 20) + 5).padStart(2, '0')}`,
    leaseDurationMonths: i % 2 === 0 ? 11 : 24,
    occupantsCount: 1 + (i % 4),
    employmentInfo: i % 2 === 0 ? 'Senior Engineer at TechCorp India' : 'Product Lead at FinEdge Solutions',
    status: statuses[i % statuses.length],
    notes: 'Looking for long-term family occupancy with covered parking.',
    createdAt: `2026-12-${String((i % 24) + 1).padStart(2, '0')}`,
  };
});

// 20 Rental Agreements
export const DEMO_RENTAL_AGREEMENTS: RentalAgreement[] = Array.from({ length: 20 }, (_, i) => {
  const prop = rentProps[i % rentProps.length];
  const tenant = DEMO_TENANTS[i % DEMO_TENANTS.length];
  const owner = DEMO_OWNERS[i % DEMO_OWNERS.length];
  const statuses: RentalAgreement['status'][] = ['ACTIVE', 'ACTIVE', 'EXPIRING_SOON', 'RENEWAL_REQUESTED', 'EXPIRED'];
  return {
    id: `ragr-${String(i + 1).padStart(3, '0')}`,
    propertyId: prop.id,
    propertyTitle: prop.title,
    propertyAddress: prop.address,
    tenantId: tenant.id,
    tenantName: tenant.name,
    ownerId: owner.id,
    ownerName: owner.name,
    monthlyRent: prop.price,
    securityDeposit: prop.price * 3,
    startDate: '2026-02-01',
    endDate: i % 5 === 2 ? '2027-01-31' : '2027-12-31',
    status: statuses[i % statuses.length],
    terms: '11-month standard residential lease with 5% annual escalation and 1-month notice period (simulated).',
  };
});

// 30 Maintenance Requests
export const DEMO_MAINTENANCE_REQUESTS: MaintenanceRequest[] = Array.from({ length: 30 }, (_, i) => {
  const prop = rentProps[i % rentProps.length];
  const tenant = DEMO_TENANTS[i % DEMO_TENANTS.length];
  const categories: MaintenanceRequest['category'][] = [
    'PLUMBING', 'ELECTRICAL', 'HVAC', 'STRUCTURAL', 'APPLIANCE', 'GENERAL',
  ];
  const priorities: MaintenanceRequest['priority'][] = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
  const statuses: MaintenanceRequest['status'][] = ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED'];
  const status = statuses[i % statuses.length];
  return {
    id: `mnt-${String(i + 1).padStart(3, '0')}`,
    propertyId: prop.id,
    propertyTitle: prop.title,
    tenantId: tenant.id,
    tenantName: tenant.name,
    ownerId: prop.ownerId,
    category: categories[i % categories.length],
    priority: priorities[i % priorities.length],
    title: `${categories[i % categories.length]} service required in unit`,
    description: `Reported minor issue affecting ${categories[i % categories.length].toLowerCase()} fixtures in ${prop.locality} residence.`,
    status,
    assignedVendor: status !== 'OPEN' ? 'UrbanFix Pro Services' : undefined,
    estimatedCost: 1200 + (i % 6) * 850,
    createdAt: `2026-12-${String((i % 24) + 1).padStart(2, '0')}`,
    updatedAt: `2026-12-${String((i % 27) + 1).padStart(2, '0')}`,
  };
});

// 25 Verification Requests
export const DEMO_VERIFICATION_REQUESTS: VerificationRequest[] = Array.from({ length: 25 }, (_, i) => {
  const prop = DEMO_PROPERTIES[(i * 2) % DEMO_PROPERTIES.length];
  const officer = DEMO_STAFF[i % 2];
  const statuses: VerificationRequest['status'][] = ['PENDING', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED'];
  const priorities: VerificationRequest['priority'][] = ['NORMAL', 'HIGH', 'URGENT'];
  return {
    id: `ver-${String(i + 1).padStart(3, '0')}`,
    propertyId: prop.id,
    propertyTitle: prop.title,
    city: prop.city,
    sellerId: prop.ownerId,
    sellerName: prop.ownerName,
    officerId: officer.id,
    officerName: officer.name,
    priority: priorities[i % priorities.length],
    status: statuses[i % statuses.length],
    reraNumber: prop.reraNumber,
    documentsChecklist: {
      saleDeed: true,
      encumbranceCertificate: i % 5 !== 0,
      taxReceipt: true,
      buildingApproval: i % 4 !== 0,
    },
    inspectionDate: `2027-01-${String((i % 20) + 3).padStart(2, '0')}`,
    inspectionNotes: 'Simulated physical measurements match submitted floor plan.',
    decisionReason: statuses[i % statuses.length] === 'REJECTED' ? 'Pending municipal tax receipt clarity (simulated).' : undefined,
    submittedAt: `2026-12-${String((i % 24) + 1).padStart(2, '0')}`,
  };
});

// 25 Legal Documents
export const DEMO_LEGAL_DOCUMENTS: LegalDocument[] = Array.from({ length: 25 }, (_, i) => {
  const prop = DEMO_PROPERTIES[i % DEMO_PROPERTIES.length];
  const buyer = DEMO_BUYERS[i % DEMO_BUYERS.length];
  const legalOfficer = DEMO_STAFF[3];
  const categories: LegalDocument['category'][] = [
    'SALE_AGREEMENT', 'RENTAL_AGREEMENT', 'TITLE_DEED', 'RERA_FILING', 'COMPLIANCE_CERT', 'NOC',
  ];
  const statuses: LegalDocument['status'][] = [
    'PENDING', 'UNDER_REVIEW', 'APPROVED', 'CORRECTIONS_REQUESTED', 'REJECTED',
  ];
  return {
    id: `doc-${String(i + 1).padStart(3, '0')}`,
    title: `${categories[i % categories.length].replace('_', ' ')} - ${prop.locality}`,
    category: categories[i % categories.length],
    propertyId: prop.id,
    propertyTitle: prop.title,
    partyA: prop.ownerName,
    partyB: buyer.name,
    officerId: legalOfficer.id,
    officerName: legalOfficer.name,
    version: `v1.${i % 4}`,
    status: statuses[i % statuses.length],
    expiryDate: i % 2 === 0 ? `2027-0${(i % 8) + 1}-15` : undefined,
    reviewComments: 'Simulated clause verification for demo workflow.',
    updatedAt: `2026-12-${String((i % 25) + 1).padStart(2, '0')}`,
  };
});

export const DEMO_LEGAL_DISPUTES: LegalDispute[] = [
  {
    id: 'disp-001',
    title: 'Security Deposit Deduction Clarification',
    category: 'DEPOSIT',
    propertyId: rentProps[0].id,
    propertyTitle: rentProps[0].title,
    assignedOfficer: 'Adv. Aparna Iyer',
    priority: 'MEDIUM',
    status: 'IN_REVIEW',
    notes: 'Reviewing move-out inspection checklist and painting invoice.',
    createdAt: '2026-12-10',
  },
  {
    id: 'disp-002',
    title: 'Plot Demarcation Survey Discrepancy',
    category: 'BOUNDARY',
    propertyId: buyProps[3].id,
    propertyTitle: buyProps[3].title,
    assignedOfficer: 'Adv. Aparna Iyer',
    priority: 'HIGH',
    status: 'OPEN',
    notes: 'Awaiting simulated municipal surveyor sketch.',
    createdAt: '2026-12-18',
  },
  {
    id: 'disp-003',
    title: 'Agent Commission Split Confirmation',
    category: 'COMMISSION',
    propertyId: buyProps[1].id,
    propertyTitle: buyProps[1].title,
    assignedOfficer: 'Adv. Aparna Iyer',
    priority: 'LOW',
    status: 'RESOLVED',
    notes: 'Co-brokerage split settled in simulated ledger.',
    createdAt: '2026-11-28',
  },
];

export const DEMO_AGENT_LEADS: AgentLead[] = Array.from({ length: 18 }, (_, i) => {
  const buyer = DEMO_BUYERS[i % DEMO_BUYERS.length];
  const agent = DEMO_AGENTS[i % DEMO_AGENTS.length];
  const prop = DEMO_PROPERTIES[i % DEMO_PROPERTIES.length];
  const stages: AgentLead['stage'][] = [
    'NEW', 'CONTACTED', 'SITE_VISIT', 'NEGOTIATION', 'CLOSED_WON', 'CLOSED_LOST',
  ];
  const priorities: AgentLead['priority'][] = ['HOT', 'WARM', 'COLD'];
  const sources: AgentLead['source'][] = ['WEBSITE', 'CAMPAIGN', 'REFERRAL', 'WALK_IN'];
  return {
    id: `lead-${String(i + 1).padStart(3, '0')}`,
    name: buyer.name,
    email: buyer.email,
    phone: buyer.phone,
    source: sources[i % sources.length],
    priority: priorities[i % priorities.length],
    stage: stages[i % stages.length],
    budget: 6500000 + (i % 7) * 2500000,
    preferredCity: prop.city,
    interestedPropertyId: prop.id,
    agentId: agent.id,
    notes: `Looking for ${prop.category.replace('_', ' ').toLowerCase()} near ${prop.locality}.`,
    nextFollowUp: `2027-01-${String((i % 20) + 2).padStart(2, '0')}`,
  };
});
