import { SUPPORTED_CITIES } from '@/constants';
import { DEMO_PROPERTIES } from '@/data/properties';
import { DEMO_AGENTS, DEMO_BUYERS, DEMO_OWNERS, DEMO_SELLERS, DEMO_TENANTS } from '@/data/users';
import type {
  AppNotification,
  AuditLogEntry,
  BlogPost,
  FinancialTransaction,
  InvoiceRecord,
  MarketingCampaign,
  PlatformComplaint,
  RefundRequest,
} from '@/types';

// 50 Financial Transactions (INR)
export const DEMO_TRANSACTIONS: FinancialTransaction[] = Array.from({ length: 50 }, (_, i) => {
  const prop = DEMO_PROPERTIES[i % DEMO_PROPERTIES.length];
  const types: FinancialTransaction['type'][] = [
    'BOOKING', 'RENT', 'SECURITY_DEPOSIT', 'COMMISSION', 'INSTALLMENT', 'EXPENSE', 'REFUND',
  ];
  const type = types[i % types.length];
  const methods: FinancialTransaction['paymentMethod'][] = ['UPI', 'NEFT', 'RTGS', 'CARD', 'NETBANKING'];
  const statuses: FinancialTransaction['status'][] = ['COMPLETED', 'COMPLETED', 'COMPLETED', 'PENDING', 'FAILED'];
  const buyer = DEMO_BUYERS[i % DEMO_BUYERS.length];
  const tenant = DEMO_TENANTS[i % DEMO_TENANTS.length];
  const agent = DEMO_AGENTS[i % DEMO_AGENTS.length];
  const owner = DEMO_OWNERS[i % DEMO_OWNERS.length];

  let amount = 250000;
  if (type === 'RENT') amount = 22000 + (i % 8) * 6500;
  else if (type === 'SECURITY_DEPOSIT') amount = 85000 + (i % 5) * 25000;
  else if (type === 'COMMISSION') amount = 140000 + (i % 6) * 45000;
  else if (type === 'BOOKING') amount = 500000 + (i % 5) * 250000;
  else if (type === 'INSTALLMENT') amount = 1250000 + (i % 4) * 500000;
  else if (type === 'EXPENSE') amount = 12500 + (i % 6) * 4500;
  else if (type === 'REFUND') amount = 50000 + (i % 4) * 25000;

  return {
    id: `txn-${String(i + 1).padStart(3, '0')}`,
    referenceCode: `EH-SIM-${2026}${String(1000 + i)}`,
    type,
    propertyId: prop.id,
    propertyTitle: prop.title,
    payerId: type === 'RENT' ? tenant.id : buyer.id,
    payerName: type === 'RENT' ? tenant.name : type === 'COMMISSION' ? prop.ownerName : buyer.name,
    payeeId: type === 'COMMISSION' ? agent.id : owner.id,
    payeeName: type === 'COMMISSION' ? agent.name : prop.ownerName,
    amount,
    paymentMethod: methods[i % methods.length],
    status: statuses[i % statuses.length],
    reconciled: i % 6 !== 0,
    date: `2026-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 26) + 1).padStart(2, '0')}`,
    description: `Simulated ${type.toLowerCase().replace('_', ' ')} for ${prop.title}`,
  };
});

export const DEMO_INVOICES: InvoiceRecord[] = DEMO_TRANSACTIONS.slice(0, 16).map((txn, i) => {
  const gstAmount = Math.round(txn.amount * 0.18);
  return {
    id: `inv-${String(i + 1).padStart(3, '0')}`,
    invoiceNumber: `INV-EH-2026-${400 + i}`,
    transactionId: txn.id,
    clientName: txn.payerName,
    propertyTitle: txn.propertyTitle ?? 'EstateHub Advisory Service',
    amount: txn.amount,
    gstAmount,
    totalAmount: txn.amount + gstAmount,
    status: txn.status === 'COMPLETED' ? 'PAID' : i % 3 === 0 ? 'OVERDUE' : 'PENDING',
    issuedDate: txn.date,
    dueDate: '2027-01-15',
  };
});

export const DEMO_REFUNDS: RefundRequest[] = [
  {
    id: 'ref-001',
    transactionId: 'txn-001',
    userId: DEMO_BUYERS[0].id,
    userName: DEMO_BUYERS[0].name,
    propertyTitle: DEMO_PROPERTIES[0].title,
    amount: 100000,
    reason: 'Switched to another unit in same township (simulated)',
    status: 'PENDING',
    requestedAt: '2026-12-20',
  },
  {
    id: 'ref-002',
    transactionId: 'txn-004',
    userId: DEMO_TENANTS[1].id,
    userName: DEMO_TENANTS[1].name,
    propertyTitle: DEMO_PROPERTIES[1].title,
    amount: 45000,
    reason: 'Security deposit settlement after inspection',
    status: 'APPROVED',
    requestedAt: '2026-12-14',
  },
  {
    id: 'ref-003',
    transactionId: 'txn-008',
    userId: DEMO_BUYERS[3].id,
    userName: DEMO_BUYERS[3].name,
    propertyTitle: DEMO_PROPERTIES[3].title,
    amount: 50000,
    reason: 'Duplicate booking hold test transaction',
    status: 'PENDING',
    requestedAt: '2026-12-22',
  },
];

// 15 Marketing Campaigns
export const DEMO_CAMPAIGNS: MarketingCampaign[] = Array.from({ length: 15 }, (_, i) => {
  const city = SUPPORTED_CITIES[i % SUPPORTED_CITIES.length].city;
  const objectives: MarketingCampaign['objective'][] = [
    'LEAD_GENERATION', 'BRAND_AWARENESS', 'LUXURY_SHOWCASE', 'PROJECT_LAUNCH',
  ];
  const channels: MarketingCampaign['channel'][] = [
    'SEARCH', 'SOCIAL', 'EMAIL', 'FEATURED_BANNER',
  ];
  const statuses: MarketingCampaign['status'][] = ['ACTIVE', 'ACTIVE', 'PAUSED', 'COMPLETED', 'DRAFT'];
  const budget = 150000 + (i % 5) * 75000;
  const impressions = 45000 + i * 12500;
  const clicks = Math.round(impressions * (0.032 + (i % 4) * 0.008));
  return {
    id: `camp-${String(i + 1).padStart(3, '0')}`,
    name: `${city} ${objectives[i % objectives.length].replace('_', ' ')} Drive ${2026}`,
    description: `Targeted digital showcase promoting verified luxury and mid-range inventory in ${city}.`,
    objective: objectives[i % objectives.length],
    channel: channels[i % channels.length],
    targetCity: city,
    budget,
    spent: Math.round(budget * (0.45 + (i % 4) * 0.12)),
    impressions,
    clicks,
    leadsGenerated: Math.round(clicks * 0.085),
    status: statuses[i % statuses.length],
    startDate: '2026-11-01',
    endDate: '2027-02-28',
    featuredPropertyIds: [DEMO_PROPERTIES[i % 12].id, DEMO_PROPERTIES[(i + 1) % 12].id],
  };
});

// 30 Notifications
export const DEMO_NOTIFICATIONS: AppNotification[] = Array.from({ length: 30 }, (_, i) => {
  const types: AppNotification['type'][] = ['INFO', 'SUCCESS', 'WARNING', 'ALERT'];
  const prop = DEMO_PROPERTIES[i % DEMO_PROPERTIES.length];
  return {
    id: `notif-${String(i + 1).padStart(3, '0')}`,
    title: i % 3 === 0 ? 'Property Enquiry Update' : i % 3 === 1 ? 'Visit Schedule Notice' : 'Simulated Verification Alert',
    message: `Activity recorded on ${prop.title} (${prop.city}) in demo workflow #${i + 1}.`,
    type: types[i % types.length],
    read: i >= 10,
    createdAt: `2026-12-${String((i % 27) + 1).padStart(2, '0')}T09:${String((i % 50) + 10).padStart(2, '0')}:00Z`,
    link: `/properties/${prop.id}`,
  };
});

// 30 Audit Log Entries
export const DEMO_AUDIT_LOGS: AuditLogEntry[] = Array.from({ length: 30 }, (_, i) => {
  const actions = [
    'LISTING_SUBMITTED',
    'VERIFICATION_REVIEWED',
    'OFFER_UPDATED',
    'RENTAL_APPROVED',
    'TRANSACTION_LOGGED',
    'CAMPAIGN_UPDATED',
  ];
  const roles = ['SELLER', 'VERIFICATION_OFFICER', 'BUYER', 'PROPERTY_OWNER', 'FINANCE_MANAGER', 'SUPER_ADMIN'] as const;
  return {
    id: `aud-${String(i + 1).padStart(3, '0')}`,
    actorId: `usr-${i + 1}`,
    actorName: DEMO_BUYERS[i % DEMO_BUYERS.length].name,
    actorRole: roles[i % roles.length],
    action: actions[i % actions.length],
    entityType: i % 2 === 0 ? 'PROPERTY' : 'WORKFLOW',
    entityId: DEMO_PROPERTIES[i % DEMO_PROPERTIES.length].id,
    details: `Simulated action ${actions[i % actions.length]} executed on ${DEMO_PROPERTIES[i % DEMO_PROPERTIES.length].title}.`,
    timestamp: `2026-12-${String((i % 27) + 1).padStart(2, '0')} 16:${String((i % 45) + 10).padStart(2, '0')}`,
  };
});

export const DEMO_COMPLAINTS: PlatformComplaint[] = [
  {
    id: 'cmp-001',
    userId: DEMO_BUYERS[2].id,
    userName: DEMO_BUYERS[2].name,
    category: 'LISTING_ACCURACY',
    priority: 'HIGH',
    subject: 'Carpet area mismatch inquiry on listing',
    description: 'Buyer requested clarification between super built-up and carpet area in floor plan.',
    status: 'IN_PROGRESS',
    createdAt: '2026-12-19',
  },
  {
    id: 'cmp-002',
    userId: DEMO_TENANTS[3].id,
    userName: DEMO_TENANTS[3].name,
    category: 'PAYMENT_ISSUE',
    priority: 'MEDIUM',
    subject: 'Rent receipt PDF download formatting',
    description: 'Tenant requested GST breakup note on simulated monthly rent receipt.',
    status: 'OPEN',
    createdAt: '2026-12-23',
  },
  {
    id: 'cmp-003',
    userId: DEMO_SELLERS[1].id,
    userName: DEMO_SELLERS[1].name,
    category: 'DOCUMENT_DELAY',
    priority: 'LOW',
    subject: 'Simulated verification turnaround check',
    description: 'Seller checking status of uploaded encumbrance document.',
    status: 'RESOLVED',
    resolutionNotes: 'Reviewed and updated by Verification Officer.',
    createdAt: '2026-12-11',
  },
];

export const DEMO_BLOG_POSTS: BlogPost[] = [
  {
    id: 'blog-001',
    slug: 'amaravati-vijayawada-corridor-2027-outlook',
    title: 'Amaravati–Vijayawada Real Estate Corridor: 2027 Investment Outlook',
    excerpt: 'Why infrastructure upgrades, commercial corridors, and plotted townships are reshaping Andhra Pradesh residential demand.',
    category: 'Market Insights',
    author: 'Dr. Varun Menon',
    publishedAt: '2026-12-18',
    readTime: '5 min read',
    image: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80',
    content: [
      'Urban corridors connecting Vijayawada, Guntur, and Amaravati have seen renewed interest across residential plots, gated apartments, and Grade-A office developments.',
      'Buyers increasingly prioritize RERA-registered townships, solar-ready infrastructure, and transparent digital documentation before committing capital.',
      'On EstateHub, our simulated analytics dashboards demonstrate how rental yields and price-per-square-foot trends help families and investors compare micro-markets side by side.',
    ],
  },
  {
    id: 'blog-002',
    slug: 'understanding-rental-yield-indian-metros',
    title: 'Understanding Gross vs. Net Rental Yield in Indian Metros',
    excerpt: 'A practical framework for evaluating residential and commercial cashflows across Hyderabad, Bengaluru, Pune, and Mumbai.',
    category: 'Investment Guide',
    author: 'Suresh Kulkarni',
    publishedAt: '2026-12-12',
    readTime: '4 min read',
    image: 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=1200&q=80',
    content: [
      'While residential gross yields in tier-1 Indian cities typically hover between 3% and 4.5%, furnished co-living and Grade-A commercial spaces can generate noticeably higher returns.',
      'Always factor in property tax, society maintenance, periodic refurbishment, and vacancy buffers when projecting net annual cashflow.',
    ],
  },
  {
    id: 'blog-003',
    slug: 'checklist-before-buying-under-construction-home',
    title: 'Essential Document Checklist Before Booking an Under-Construction Home',
    excerpt: 'From RERA registration numbers to encumbrance certificates and milestone-linked payment plans.',
    category: 'Legal & Compliance',
    author: 'Adv. Aparna Iyer',
    publishedAt: '2026-12-05',
    readTime: '6 min read',
    image: 'https://images.unsplash.com/photo-1450101499163-c8848c66ca85?auto=format&fit=crop&w=1200&q=80',
    content: [
      'Reviewing title continuity, sanctioned building plans, and RERA phase timelines protects homebuyers from avoidable delays.',
      'EstateHub demonstrates how verification officers, legal reviewers, and buyers collaborate in a unified digital workflow.',
    ],
  },
];

export const DEMO_FAQS = [
  {
    q: 'Are property verifications and payments on EstateHub real in this phase?',
    a: 'No. This frontend phase operates in simulated demo mode using centralized mock datasets and deterministic calculations. No real payments, government registry checks, or legal filings occur.',
  },
  {
    q: 'How can I preview all 12 role-based dashboards?',
    a: 'Use the Demo Role Switcher in the Login page or the Quick Role Switcher in the top navigation bar to switch instantly across Buyer, Seller, Tenant, Owner, Agent, Builder, Verification, Finance, Legal, Marketing, Analytics, and Super Admin.',
  },
  {
    q: 'Do actions in one dashboard update other dashboards?',
    a: 'Yes! Creating enquiries, scheduling visits, submitting offers, approving listings, logging rent payments, or raising maintenance tickets updates the shared Zustand stores in real time.',
  },
  {
    q: 'Which Indian cities and property categories are included?',
    a: 'The demo catalog covers 50 properties across Vijayawada, Guntur, Amaravati, Visakhapatnam, Hyderabad, Bengaluru, Chennai, Mumbai, Pune, and Delhi—spanning apartments, houses, villas, plots, farmland, offices, and warehouses.',
  },
];
