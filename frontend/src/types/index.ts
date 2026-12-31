export type UserRole =
  | 'BUYER'
  | 'SELLER'
  | 'TENANT'
  | 'PROPERTY_OWNER'
  | 'AGENT'
  | 'BUILDER'
  | 'VERIFICATION_OFFICER'
  | 'FINANCE_MANAGER'
  | 'LEGAL_OFFICER'
  | 'MARKETING_MANAGER'
  | 'ANALYTICS_MANAGER'
  | 'SUPER_ADMIN';

export type ListingIntent = 'BUY' | 'RENT' | 'COMMERCIAL';

export type PropertyCategory =
  | 'APARTMENT'
  | 'INDEPENDENT_HOUSE'
  | 'VILLA'
  | 'RESIDENTIAL_PLOT'
  | 'AGRICULTURAL_LAND'
  | 'OFFICE_SPACE'
  | 'WAREHOUSE';

export type PropertyListingStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'PUBLISHED'
  | 'REJECTED'
  | 'ARCHIVED'
  | 'SOLD'
  | 'RENTED';

export type FurnishingType = 'UNFURNISHED' | 'SEMI_FURNISHED' | 'FURNISHED';
export type ConstructionStatus = 'READY_TO_MOVE' | 'UNDER_CONSTRUCTION' | 'NEW_LAUNCH';
export type AreaUnit = 'SQ_FT' | 'SQ_YARDS' | 'ACRES';
export type VerificationStatus = 'PENDING' | 'UNDER_REVIEW' | 'VERIFIED' | 'REJECTED';

export type VisitStatus = 'REQUESTED' | 'CONFIRMED' | 'RESCHEDULED' | 'COMPLETED' | 'CANCELLED';
export type OfferStatus = 'SUBMITTED' | 'UNDER_REVIEW' | 'COUNTERED' | 'ACCEPTED' | 'REJECTED';
export type RentalApplicationStatus = 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';
export type MaintenanceStatus = 'OPEN' | 'ASSIGNED' | 'IN_PROGRESS' | 'RESOLVED';
export type PaymentStatusType = 'PENDING' | 'COMPLETED' | 'FAILED' | 'REFUNDED';
export type EnquiryStatus = 'NEW' | 'RESPONDED' | 'IN_NEGOTIATION' | 'CLOSED';
export type DocumentReviewStatus = 'PENDING' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'CORRECTIONS_REQUESTED';

export interface CityCoordinate {
  city: string;
  state: string;
  lat: number;
  lng: number;
}

export interface DemoUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  city: string;
  avatar: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'PENDING';
  verifiedDemo: boolean;
  joinedAt: string;
  bio?: string;
  company?: string;
  reraId?: string;
  rating?: number;
  experienceYears?: number;
  specialization?: string;
}

export interface Property {
  id: string;
  title: string;
  slug: string;
  description: string;
  intent: ListingIntent;
  category: PropertyCategory;
  price: number; // INR total price or monthly rent when intent === 'RENT'
  negotiable: boolean;
  priceHistory: { date: string; price: number; actorId?: string }[];
  city: string;
  locality: string;
  address: string;
  lat: number;
  lng: number;
  builtUpArea: number;
  carpetArea: number;
  areaUnit: AreaUnit;
  bedrooms: number;
  bathrooms: number;
  balconies: number;
  floorNumber: number;
  totalFloors: number;
  parkingSpaces: number;
  furnishing: FurnishingType;
  constructionStatus: ConstructionStatus;
  propertyAgeYears: number;
  facing: 'East' | 'North' | 'North-East' | 'West' | 'South';
  amenities: string[];
  nearbyAmenities: { name: string; distance: string; type: string }[];
  images: string[];
  floorPlanUrl: string;
  virtualTourUrl?: string;
  ownerId: string;
  ownerName: string;
  agentId?: string;
  agentName?: string;
  builderId?: string;
  projectId?: string;
  reraNumber?: string;
  verificationStatus: VerificationStatus;
  listingStatus: PropertyListingStatus;
  isFeatured: boolean;
  isLuxury: boolean;
  isTrending: boolean;
  viewsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectUnit {
  id: string;
  projectId: string;
  tower: string;
  block: string;
  floor: number;
  unitNumber: string;
  configuration: string;
  areaSqFt: number;
  price: number;
  status: 'AVAILABLE' | 'RESERVED' | 'BOOKED' | 'SOLD';
  bookedByUserId?: string;
}

export interface ConstructionMilestone {
  id: string;
  phase: string;
  title: string;
  completionPercent: number;
  expectedDate: string;
  status: 'COMPLETED' | 'IN_PROGRESS' | 'UPCOMING';
  notes: string;
}

export interface BuilderProject {
  id: string;
  name: string;
  builderId: string;
  builderName: string;
  city: string;
  locality: string;
  status: 'ONGOING' | 'COMPLETED' | 'UPCOMING';
  approvalStatus: 'APPROVED' | 'PENDING_REVIEW';
  reraNumber: string;
  totalUnits: number;
  availableUnits: number;
  startingPrice: number;
  completionDate: string;
  amenities: string[];
  images: string[];
  description: string;
  milestones: ConstructionMilestone[];
}

export interface PropertyEnquiry {
  id: string;
  propertyId: string;
  propertyTitle: string;
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  recipientId: string;
  recipientName: string;
  message: string;
  response?: string;
  subject?: string;
  responses?: { id: string; message: string; createdAt: string }[];
  status: EnquiryStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PropertyVisit {
  original?: { scheduledDate: string; timeSlot: string; status: 'REQUESTED' | 'CONFIRMED'; notes?: string };
  sellerDecision?: 'RESCHEDULE_APPROVED' | 'RESCHEDULE_REJECTED' | 'CONFIRMED' | 'REJECTED' | 'COMPLETED';
  id: string;
  propertyId: string;
  propertyTitle: string;
  propertyCity: string;
  buyerId: string;
  buyerName: string;
  hostId: string;
  hostName: string;
  scheduledDate: string;
  timeSlot: string;
  visitType: 'IN_PERSON' | 'VIRTUAL';
  status: VisitStatus;
  notes?: string;
  createdAt: string;
}

export interface PropertyOffer {
  id: string;
  propertyId: string;
  propertyTitle: string;
  askingPrice: number;
  offerAmount: number;
  counterAmount?: number;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  sellerName: string;
  status: OfferStatus;
  financingType: 'HOME_LOAN' | 'SELF_FUNDED';
  notes: string;
  timeline: { date: string; actor: string; action: string; amount?: number; note?: string }[];
  createdAt: string;
}

export interface RentalApplicationTimelineEvent {
  id: string;
  status: RentalApplicationStatus;
  action: string;
  actor: string;
  date: string;
  note?: string;
}

export interface RentalApplication {
  id: string;
  propertyId: string;
  propertyTitle: string;
  propertyCity: string;
  monthlyRent: number;
  tenantId: string;
  tenantName: string;
  ownerId: string;
  ownerName: string;
  moveInDate: string;
  leaseDurationMonths: number;
  occupantsCount: number;
  employmentInfo: string;
  status: RentalApplicationStatus;
  notes?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt?: string;
  timeline?: RentalApplicationTimelineEvent[];
}

export interface RentalAgreement {
  id: string;
  propertyId: string;
  propertyTitle: string;
  propertyAddress: string;
  tenantId: string;
  tenantName: string;
  ownerId: string;
  ownerName: string;
  monthlyRent: number;
  securityDeposit: number;
  startDate: string;
  endDate: string;
  status: 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED' | 'RENEWAL_REQUESTED';
  terms: string;
  documentUrl?: string;
  documentName?: string;
}

export interface MaintenanceRequest {
  id: string;
  propertyId: string;
  propertyTitle: string;
  tenantId: string;
  tenantName: string;
  ownerId: string;
  agreementId?: string;
  ownerName?: string;
  category:
    | 'PLUMBING'
    | 'ELECTRICAL'
    | 'CLEANING'
    | 'REPAIRS'
    | 'OTHER'
    | 'HVAC'
    | 'STRUCTURAL'
    | 'APPLIANCE'
    | 'GENERAL';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  title: string;
  description: string;
  status: MaintenanceStatus;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  assignedVendor?: string;
  estimatedCost?: number;
  createdAt: string;
  updatedAt: string;
}

export interface FinancialTransaction {
  id: string;
  referenceCode: string;
  type: 'BOOKING' | 'RENT' | 'SECURITY_DEPOSIT' | 'COMMISSION' | 'REFUND' | 'EXPENSE' | 'INSTALLMENT';
  propertyId?: string;
  propertyTitle?: string;
  payerId: string;
  payerName: string;
  payeeId: string;
  payeeName: string;
  amount: number;
  paymentMethod: 'UPI' | 'NEFT' | 'RTGS' | 'CARD' | 'NETBANKING';
  status: PaymentStatusType;
  reconciled: boolean;
  date: string;
  description: string;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  transactionId: string;
  clientName: string;
  propertyTitle: string;
  amount: number;
  gstAmount: number;
  totalAmount: number;
  status: 'PAID' | 'PENDING' | 'OVERDUE';
  issuedDate: string;
  dueDate: string;
}

export interface RefundRequest {
  id: string;
  transactionId: string;
  userId: string;
  userName: string;
  propertyTitle: string;
  amount: number;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  requestedAt: string;
}

export interface VerificationRequest {
  id: string;
  propertyId: string;
  propertyTitle: string;
  city: string;
  sellerId: string;
  sellerName: string;
  officerId: string;
  officerName: string;
  priority: 'NORMAL' | 'HIGH' | 'URGENT';
  status: VerificationStatus;
  reraNumber?: string;
  documentsChecklist: {
    saleDeed: boolean;
    encumbranceCertificate: boolean;
    taxReceipt: boolean;
    buildingApproval: boolean;
  };
  inspectionDate?: string;
  inspectionNotes?: string;
  decisionReason?: string;
  decidedAt?: string;
  submittedAt: string;
}

export interface LegalDocument {
  id: string;
  title: string;
  category: 'SALE_AGREEMENT' | 'RENTAL_AGREEMENT' | 'TITLE_DEED' | 'RERA_FILING' | 'COMPLIANCE_CERT' | 'NOC';
  propertyId: string;
  propertyTitle: string;
  partyA: string;
  partyB: string;
  officerId: string;
  officerName: string;
  version: string;
  status: DocumentReviewStatus;
  expiryDate?: string;
  reviewComments?: string;
  updatedAt: string;
}

export interface LegalDispute {
  id: string;
  title: string;
  category: 'BOUNDARY' | 'DEPOSIT' | 'TITLE' | 'LEASE_BREACH' | 'COMMISSION';
  propertyId: string;
  propertyTitle: string;
  assignedOfficer: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED';
  notes: string;
  createdAt: string;
}

export interface MarketingCampaign {
  id: string;
  name: string;
  description: string;
  objective: 'LEAD_GENERATION' | 'BRAND_AWARENESS' | 'LUXURY_SHOWCASE' | 'PROJECT_LAUNCH' | 'CONVERSION';
  channel: 'SEARCH' | 'SOCIAL' | 'EMAIL' | 'FEATURED_BANNER';
  targetAudience?: string;
  targetCity: string;
  budget: number;
  spent: number;
  impressions: number;
  clicks: number;
  leadsGenerated: number;
  status: 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'DRAFT' | 'ARCHIVED';
  startDate: string;
  endDate: string;
  featuredPropertyIds: string[];
}

export interface AgentLead {
  id: string;
  name: string;
  email: string;
  phone: string;
  source: 'WEBSITE' | 'CAMPAIGN' | 'REFERRAL' | 'WALK_IN';
  priority: 'HOT' | 'WARM' | 'COLD';
  stage: 'NEW' | 'CONTACTED' | 'SITE_VISIT' | 'NEGOTIATION' | 'CLOSED_WON' | 'CLOSED_LOST';
  budget: number;
  preferredCity: string;
  interestedPropertyId?: string;
  agentId: string;
  notes: string;
  nextFollowUp: string;
}

export interface AppNotification {
  id: string;
  userId?: string;
  targetRole?: UserRole;
  title: string;
  message: string;
  type: 'INFO' | 'SUCCESS' | 'WARNING' | 'ALERT';
  read: boolean;
  createdAt: string;
  link?: string;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  timestamp: string;
}

export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string[];
  category: string;
  author: string;
  publishedAt: string;
  readTime: string;
  image: string;
}

export interface PlatformComplaint {
  id: string;
  userId: string;
  userName: string;
  category: 'LISTING_ACCURACY' | 'AGENT_CONDUCT' | 'PAYMENT_ISSUE' | 'DOCUMENT_DELAY';
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  subject: string;
  description: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  resolutionNotes?: string;
  createdAt: string;
}
