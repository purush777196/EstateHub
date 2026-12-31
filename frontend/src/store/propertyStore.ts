import { create } from 'zustand';
import { useAuthStore } from './authStore';
import {
  DEMO_AUDIT_LOGS,
  DEMO_CAMPAIGNS,
  DEMO_COMPLAINTS,
  DEMO_INVOICES,
  DEMO_REFUNDS,
  DEMO_TRANSACTIONS,
} from '@/data/operations';
import {
  DEMO_PROJECT_UNITS,
  DEMO_PROJECTS,
  DEMO_PROPERTIES,
} from '@/data/properties';
import {
  DEMO_AGENT_LEADS,
  DEMO_ENQUIRIES,
  DEMO_LEGAL_DISPUTES,
  DEMO_LEGAL_DOCUMENTS,
  DEMO_MAINTENANCE_REQUESTS,
  DEMO_OFFERS,
  DEMO_RENTAL_AGREEMENTS,
  DEMO_RENTAL_APPLICATIONS,
  DEMO_VERIFICATION_REQUESTS,
  DEMO_VISITS,
} from '@/data/workflows';
import { useNotificationStore } from '@/store/notificationStore';
import type {
  AgentLead,
  AuditLogEntry,
  BuilderProject,
  DocumentReviewStatus,
  FinancialTransaction,
  InvoiceRecord,
  LegalDispute,
  LegalDocument,
  MaintenanceRequest,
  MaintenanceStatus,
  MarketingCampaign,
  OfferStatus,
  PlatformComplaint,
  ProjectUnit,
  Property,
  PropertyEnquiry,
  PropertyListingStatus,
  PropertyOffer,
  PropertyVisit,
  RefundRequest,
  RentalAgreement,
  RentalApplication,
  RentalApplicationStatus,
  UserRole,
  VerificationRequest,
  VerificationStatus,
  VisitStatus,
} from '@/types';
import {
  canTransitionListing,
  canTransitionMaintenance,
  canTransitionOffer,
  canTransitionRentalApp,
  canTransitionVisit,
} from '@/utils';

interface ActionResult<T = unknown> {
  ok: boolean;
  message: string;
  data?: T;
}

interface PropertyStoreState {
  properties: Property[];
  projects: BuilderProject[];
  projectUnits: ProjectUnit[];
  enquiries: PropertyEnquiry[];
  visits: PropertyVisit[];
  offers: PropertyOffer[];
  rentalApplications: RentalApplication[];
  rentalAgreements: RentalAgreement[];
  maintenanceRequests: MaintenanceRequest[];
  transactions: FinancialTransaction[];
  invoices: InvoiceRecord[];
  refunds: RefundRequest[];
  verifications: VerificationRequest[];
  legalDocuments: LegalDocument[];
  legalDisputes: LegalDispute[];
  campaigns: MarketingCampaign[];
  leads: AgentLead[];
  complaints: PlatformComplaint[];
  auditLogs: AuditLogEntry[];

  // Audit helper
  recordAudit: (
    actorId: string,
    actorName: string,
    actorRole: UserRole,
    action: string,
    entityType: string,
    entityId: string,
    details: string,
  ) => void;

  // Property Listing CRUD & Workflow (Workflow 3, 10, 11)
  createProperty: (
    input: Omit<Property, 'id' | 'slug' | 'createdAt' | 'updatedAt' | 'viewsCount' | 'priceHistory'>,
    submitForVerification?: boolean,
  ) => ActionResult<Property>;
  updateProperty: (id: string, patch: Partial<Property>, actorId?: string) => ActionResult<Property>;
  deleteDraftProperty: (id: string) => ActionResult;
  transitionListingStatus: (
    id: string,
    nextStatus: PropertyListingStatus,
    actorName: string,
    actorRole: UserRole,
    reason?: string,
  ) => ActionResult<Property>;
  toggleFeaturedProperty: (id: string, featured: boolean) => void;

  // Enquiries (Workflow 1)
  createEnquiry: (payload: {
    subject?: string;
    propertyId: string;
    buyerId: string;
    buyerName: string;
    buyerEmail: string;
    message: string;
  }) => ActionResult<PropertyEnquiry>;
  respondToEnquiry: (id: string, response: string) => ActionResult<PropertyEnquiry>;
  closeEnquiry: (id: string) => ActionResult<PropertyEnquiry>;

  // Visits (Workflow 2)
  scheduleVisit: (payload: {
    propertyId: string;
    buyerId: string;
    buyerName: string;
    scheduledDate: string;
    timeSlot: string;
    visitType: 'IN_PERSON' | 'VIRTUAL';
    notes?: string;
  }) => ActionResult<PropertyVisit>;
  transitionVisitStatus: (id: string, nextStatus: VisitStatus, notes?: string) => ActionResult<PropertyVisit>;

  // Offers (Workflow 7)
  submitOffer: (payload: {
    propertyId: string;
    buyerId: string;
    buyerName: string;
    offerAmount: number;
    financingType: 'HOME_LOAN' | 'SELF_FUNDED';
    notes: string;
  }) => ActionResult<PropertyOffer>;
  updateOfferStatus: (
    id: string,
    nextStatus: OfferStatus,
    actorName: string,
    counterAmount?: number,
    note?: string,
  ) => ActionResult<PropertyOffer>;

  // Rental Applications & Agreements (Workflow 4)
  submitRentalApplication: (payload: {
    propertyId: string;
    tenantId: string;
    tenantName: string;
    moveInDate: string;
    leaseDurationMonths: number;
    occupantsCount: number;
    employmentInfo: string;
    notes?: string;
  }) => ActionResult<RentalApplication>;
  transitionRentalApplication: (
    id: string,
    nextStatus: RentalApplicationStatus,
  ) => ActionResult<RentalApplication>;
  requestLeaseRenewal: (agreementId: string) => ActionResult<RentalAgreement>;

  // Maintenance (Workflow 5)
  createMaintenanceRequest: (payload: {
    propertyId: string;
    tenantId: string;
    tenantName: string;
    category: MaintenanceRequest['category'];
    priority: MaintenanceRequest['priority'];
    title: string;
    description: string;
  }) => ActionResult<MaintenanceRequest>;
  transitionMaintenanceStatus: (
    id: string,
    nextStatus: MaintenanceStatus,
    vendor?: string,
    estimatedCost?: number,
  ) => ActionResult<MaintenanceRequest>;

  // Payments & Finance (Workflow 6)
  recordSimulatedPayment: (payload: {
    type: FinancialTransaction['type'];
    propertyId?: string;
    propertyTitle?: string;
    payerId: string;
    payerName: string;
    payeeId: string;
    payeeName: string;
    amount: number;
    paymentMethod: FinancialTransaction['paymentMethod'];
    description: string;
  }) => ActionResult<FinancialTransaction>;
  createDemoInvoice: (payload: {
    clientName: string;
    propertyTitle: string;
    amount: number;
    dueDate: string;
  }) => InvoiceRecord;
  decideRefund: (id: string, decision: 'APPROVED' | 'REJECTED') => void;
  toggleReconciled: (txnId: string) => void;

  // Builder Projects & Units (Workflow 8)
  createProject: (project: Omit<BuilderProject, 'id'>) => BuilderProject;
  bookProjectUnit: (unitId: string, buyerId: string, buyerName: string) => ActionResult<ProjectUnit>;

  // Verification (Workflow 3)
  decideVerification: (
    id: string,
    decision: VerificationStatus,
    notes?: string,
    reason?: string,
  ) => ActionResult<VerificationRequest>;

  // Legal (Workflow 9)
  reviewLegalDocument: (
    id: string,
    status: DocumentReviewStatus,
    comments: string,
  ) => ActionResult<LegalDocument>;
  updateDisputeStatus: (id: string, status: LegalDispute['status'], notes?: string) => void;

  // Marketing (Workflow 10)
  createCampaign: (campaign: Omit<MarketingCampaign, 'id' | 'impressions' | 'clicks' | 'leadsGenerated' | 'spent'>) => MarketingCampaign;
  toggleCampaignStatus: (id: string) => void;

  // Agent CRM
  addLead: (lead: Omit<AgentLead, 'id'>) => AgentLead;
  updateLeadStage: (id: string, stage: AgentLead['stage']) => void;

  // Admin Complaints
  resolveComplaint: (id: string, status: PlatformComplaint['status'], notes: string) => void;
}

export const usePropertyStore = create<PropertyStoreState>((set, get) => ({
  properties: DEMO_PROPERTIES,
  projects: DEMO_PROJECTS,
  projectUnits: DEMO_PROJECT_UNITS,
  enquiries: DEMO_ENQUIRIES,
  visits: DEMO_VISITS,
  offers: DEMO_OFFERS,
  rentalApplications: DEMO_RENTAL_APPLICATIONS,
  rentalAgreements: DEMO_RENTAL_AGREEMENTS,
  maintenanceRequests: DEMO_MAINTENANCE_REQUESTS,
  transactions: DEMO_TRANSACTIONS,
  invoices: DEMO_INVOICES,
  refunds: DEMO_REFUNDS,
  verifications: DEMO_VERIFICATION_REQUESTS,
  legalDocuments: DEMO_LEGAL_DOCUMENTS,
  legalDisputes: DEMO_LEGAL_DISPUTES,
  campaigns: DEMO_CAMPAIGNS,
  leads: DEMO_AGENT_LEADS,
  complaints: DEMO_COMPLAINTS,
  auditLogs: DEMO_AUDIT_LOGS,

  recordAudit: (actorId, actorName, actorRole, action, entityType, entityId, details) => {
    const entry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      actorId,
      actorName,
      actorRole,
      action,
      entityType,
      entityId,
      details,
      timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };
    set((s) => ({ auditLogs: [entry, ...s.auditLogs] }));
  },

  createProperty: (input, submitForVerification = false) => {
    const id = `prop-${Date.now()}`;
    const today = new Date().toISOString().slice(0, 10);
    const status: PropertyListingStatus = submitForVerification ? 'PENDING_APPROVAL' : input.listingStatus;
    const newProp: Property = {
      ...input,
      id,
      slug: `${input.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
      listingStatus: status,
      verificationStatus: submitForVerification ? 'PENDING' : input.verificationStatus,
      priceHistory: [{ date: today, price: input.price }],
      viewsCount: 1,
      createdAt: today,
      updatedAt: today,
    };

    set((s) => {
      const nextVerifications = submitForVerification
        ? [
            {
              id: `ver-${Date.now()}`,
              propertyId: id,
              propertyTitle: newProp.title,
              city: newProp.city,
              sellerId: newProp.ownerId,
              sellerName: newProp.ownerName,
              officerId: 'verifier-001',
              officerName: 'Raghavendra Rao',
              priority: 'HIGH' as const,
              status: 'PENDING' as const,
              reraNumber: newProp.reraNumber,
              documentsChecklist: {
                saleDeed: true,
                encumbranceCertificate: true,
                taxReceipt: true,
                buildingApproval: true,
              },
              submittedAt: today,
            },
            ...s.verifications,
          ]
        : s.verifications;

      return {
        properties: [newProp, ...s.properties],
        verifications: nextVerifications,
      };
    });

    if (submitForVerification) {
      useNotificationStore.getState().addNotification({
        title: 'New Verification Request',
        message: `${newProp.title} submitted for simulated verification.`,
        type: 'INFO',
        link: '/verification',
      });
    }

    return {
      ok: true,
      message: submitForVerification
        ? 'Listing created and submitted for simulated verification.'
        : 'Listing saved as draft.',
      data: newProp,
    };
  },

  updateProperty: (id, patch, actorId) => {
    const existing = get().properties.find((p) => p.id === id);
    if (!existing) return { ok: false, message: 'Property not found.' };
    const today = new Date().toISOString().slice(0, 10);
    const updated: Property = {
      ...existing,
      ...patch,
      updatedAt: today,
      priceHistory:
        patch.price && patch.price !== existing.price
          ? [...existing.priceHistory, { date: new Date().toISOString(), price: patch.price, actorId }]
          : existing.priceHistory,
    };
    set((s) => ({
      properties: s.properties.map((p) => (p.id === id ? updated : p)),
    }));
    return { ok: true, message: 'Property updated.', data: updated };
  },

  deleteDraftProperty: (id) => {
    const target = get().properties.find((p) => p.id === id);
    if (!target) return { ok: false, message: 'Property not found.' };
    if (target.listingStatus !== 'DRAFT') {
      return { ok: false, message: 'Only DRAFT listings can be deleted.' };
    }
    set((s) => ({ properties: s.properties.filter((p) => p.id !== id) }));
    return { ok: true, message: 'Draft listing deleted.' };
  },

  transitionListingStatus: (id, nextStatus, actorName, actorRole, reason) => {
    const target = get().properties.find((p) => p.id === id);
    if (!target) return { ok: false, message: 'Property not found.' };
    const reviewing = nextStatus === 'APPROVED' || nextStatus === 'REJECTED';
    if (reviewing && (useAuthStore.getState().currentUser?.id === target.ownerId ||
        (actorRole !== 'SUPER_ADMIN' && actorRole !== 'VERIFICATION_OFFICER'))) {
      return { ok: false, message: 'Only reviewers can decide submissions.' };
    }
    if (!canTransitionListing(target.listingStatus, nextStatus)) {
      return {
        ok: false,
        message: `Invalid listing status transition from ${target.listingStatus} to ${nextStatus}.`,
      };
    }

    const submittedAt = new Date().toISOString();
    const latest = get().verifications.find(v => v.propertyId === id);
    const verificationStatus = nextStatus === 'PENDING_APPROVAL' ? 'PENDING'
      : nextStatus === 'APPROVED' ? 'VERIFIED' : nextStatus === 'REJECTED' ? 'REJECTED' : target.verificationStatus;
    const updated: Property = {
      ...target, verificationStatus,
      listingStatus: nextStatus,
      updatedAt: new Date().toISOString().slice(0, 10),
    };

    set((s) => ({
      properties: s.properties.map((p) => (p.id === id ? updated : p)),
      verifications:
        nextStatus === 'PENDING_APPROVAL'
          ? [
              {
                id: 'ver-' + crypto.randomUUID(),
                propertyId: target.id,
                propertyTitle: target.title,
                city: target.city,
                sellerId: target.ownerId,
                sellerName: target.ownerName,
                officerId: 'verifier-001',
                officerName: 'Raghavendra Rao',
                priority: 'NORMAL',
                status: 'PENDING',
                reraNumber: target.reraNumber,
                documentsChecklist: {
                  saleDeed: true,
                  encumbranceCertificate: true,
                  taxReceipt: true,
                  buildingApproval: true,
                },
                submittedAt,
              },
              ...s.verifications,
            ]
          : reviewing && latest ? s.verifications.map(v => v.id === latest.id
            ? { ...v, status: verificationStatus, decisionReason: reason, decidedAt: submittedAt } : v)
          : s.verifications,
    }));

    get().recordAudit(
      'actor',
      actorName,
      actorRole,
      `LISTING_${nextStatus}`,
      'PROPERTY',
      id,
      reason ? `${target.title}: ${reason}` : `${target.title} moved to ${nextStatus}`,
    );

    useNotificationStore.getState().addNotification({
      title: `Listing ${nextStatus.replace('_', ' ')}`,
      message: `${target.title} is now ${nextStatus}.`,
      type: nextStatus === 'REJECTED' ? 'WARNING' : 'SUCCESS',
      link: `/properties/${id}`,
    });

    return { ok: true, message: `Listing status updated to ${nextStatus}.`, data: updated };
  },

  toggleFeaturedProperty: (id, featured) =>
    set((s) => ({
      properties: s.properties.map((p) => (p.id === id ? { ...p, isFeatured: featured } : p)),
    })),

  createEnquiry: ({ propertyId, buyerId, buyerName, buyerEmail, message, subject }) => {
    const prop = get().properties.find((p) => p.id === propertyId);
    if (!prop) return { ok: false, message: 'Property not found.' };
    const now = new Date().toISOString();
    const enquiry: PropertyEnquiry = {
      id: 'enq-' + crypto.randomUUID(),
      subject,
      propertyId,
      propertyTitle: prop.title,
      buyerId,
      buyerName,
      buyerEmail,
      recipientId: prop.agentId ?? prop.ownerId,
      recipientName: prop.agentName ?? prop.ownerName,
      message,
      status: 'NEW',
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({ enquiries: [enquiry, ...s.enquiries] }));
    useNotificationStore.getState().addNotification({
      title: 'New Property Enquiry',
      message: `${buyerName} enquired about ${prop.title}.`,
      type: 'INFO',
      link: '/seller/enquiries',
    });
    return { ok: true, message: 'Enquiry sent successfully.', data: enquiry };
  },

  respondToEnquiry: (id, response) => {
    const target = get().enquiries.find((e) => e.id === id);
    if (!target) return { ok: false, message: 'Enquiry not found.' };
    if (target.status === 'CLOSED') return { ok: false, message: 'This enquiry is closed.' };
    if (!response.trim() || response.trim().length > 2000) return { ok: false, message: 'Enter a reply of 1–2000 characters.' };
    const now = new Date().toISOString();
    const prior = target.responses ?? (target.response
      ? [{ id: 'reply-' + id, message: target.response, createdAt: target.updatedAt }] : []);
    const updated: PropertyEnquiry = {
      ...target,
      response: response.trim(),
      responses: [...prior, { id: crypto.randomUUID(), message: response.trim(), createdAt: now }],
      status: 'RESPONDED',
      updatedAt: now,
    };
    set((s) => ({ enquiries: s.enquiries.map((e) => (e.id === id ? updated : e)) }));
    useNotificationStore.getState().addNotification({
      title: 'Enquiry Response Received',
      message: `${target.recipientName} replied regarding ${target.propertyTitle}.`,
      type: 'SUCCESS',
      link: '/buyer/enquiries',
    });
    return { ok: true, message: 'Response sent.', data: updated };
  },

  closeEnquiry: (id) => {
    const target = get().enquiries.find(e => e.id === id);
    if (!target || target.status === 'CLOSED') return { ok: false, message: 'Enquiry unavailable or already closed.' };
    const updated: PropertyEnquiry = {
      ...target, status: 'CLOSED', updatedAt: new Date().toISOString(),
      responses: target.responses ?? (target.response
        ? [{ id: 'reply-' + id, message: target.response, createdAt: target.updatedAt }] : []),
    };
    set(s => ({ enquiries: s.enquiries.map(e => e.id === id ? updated : e) }));
    return { ok: true, message: 'Enquiry closed.', data: updated };
  },

  scheduleVisit: ({ propertyId, buyerId, buyerName, scheduledDate, timeSlot, visitType, notes }) => {
    const prop = get().properties.find((p) => p.id === propertyId);
    if (!prop) return { ok: false, message: 'Property not found.' };
    const visit: PropertyVisit = {
      id: `vis-${Date.now()}`,
      propertyId,
      propertyTitle: prop.title,
      propertyCity: prop.city,
      buyerId,
      buyerName,
      hostId: prop.ownerId,
      hostName: prop.ownerName,
      scheduledDate,
      timeSlot,
      visitType,
      status: 'REQUESTED',
      notes,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    set((s) => ({ visits: [visit, ...s.visits] }));
    useNotificationStore.getState().addNotification({
      title: 'Visit Requested',
      message: `${buyerName} requested a ${visitType.toLowerCase()} visit for ${prop.title}.`,
      type: 'INFO',
      link: '/seller/appointments',
    });
    return { ok: true, message: 'Visit request scheduled.', data: visit };
  },

  transitionVisitStatus: (id, nextStatus, notes) => {
    const visit = get().visits.find((v) => v.id === id);
    if (!visit) return { ok: false, message: 'Visit record not found.' };
    if (!canTransitionVisit(visit.status, nextStatus)) {
      return {
        ok: false,
        message: `Cannot transition visit from ${visit.status} to ${nextStatus}.`,
      };
    }
    const updated: PropertyVisit = {
      ...visit,
      status: nextStatus,
      original: undefined,
      sellerDecision: undefined,
      notes: notes ?? visit.notes,
    };
    set((s) => ({ visits: s.visits.map((v) => (v.id === id ? updated : v)) }));
    useNotificationStore.getState().addNotification({
      title: `Visit ${nextStatus}`,
      message: `Visit for ${visit.propertyTitle} is now ${nextStatus}.`,
      type: nextStatus === 'CANCELLED' ? 'WARNING' : 'SUCCESS',
      link: '/buyer/visits',
    });
    return { ok: true, message: `Visit updated to ${nextStatus}.`, data: updated };
  },

  submitOffer: ({ propertyId, buyerId, buyerName, offerAmount, financingType, notes }) => {
    const prop = get().properties.find((p) => p.id === propertyId);
    if (!prop) return { ok: false, message: 'Property not found.' };
    if (offerAmount <= 0) return { ok: false, message: 'Offer amount must be positive.' };
    const offer: PropertyOffer = {
      id: `off-${Date.now()}`,
      propertyId,
      propertyTitle: prop.title,
      askingPrice: prop.price,
      offerAmount,
      buyerId,
      buyerName,
      sellerId: prop.ownerId,
      sellerName: prop.ownerName,
      status: 'SUBMITTED',
      financingType,
      notes,
      timeline: [
        {
          date: new Date().toISOString().slice(0, 10),
          actor: buyerName,
          action: 'Submitted simulated purchase offer',
        },
      ],
      createdAt: new Date().toISOString().slice(0, 10),
    };
    set((s) => ({ offers: [offer, ...s.offers] }));
    useNotificationStore.getState().addNotification({
      title: 'New Purchase Offer',
      message: `${buyerName} submitted a simulated offer on ${prop.title}.`,
      type: 'INFO',
      link: '/seller/offers',
    });
    return { ok: true, message: 'Demo purchase offer submitted.', data: offer };
  },

  updateOfferStatus: (id, nextStatus, actorName, counterAmount, note) => {
    const offer = get().offers.find((o) => o.id === id);
    if (!offer) return { ok: false, message: 'Offer not found.' };
    if (!canTransitionOffer(offer.status, nextStatus)) {
      return {
        ok: false,
        message: `Cannot transition offer from ${offer.status} to ${nextStatus}.`,
      };
    }
    const amount = nextStatus === 'ACCEPTED' ? offer.counterAmount ?? offer.offerAmount
      : nextStatus === 'UNDER_REVIEW' ? counterAmount ?? offer.offerAmount : offer.offerAmount;
    const updated: PropertyOffer = {
      ...offer,
      status: nextStatus,
      offerAmount: amount,
      counterAmount: nextStatus === 'COUNTERED' ? counterAmount : undefined,
      timeline: [
        ...offer.timeline,
        {
          date: new Date().toISOString(),
          actor: actorName,
          amount: counterAmount ?? amount,
          note,
          action:
            nextStatus === 'COUNTERED' && counterAmount
              ? `Countered with Rs. ${counterAmount.toLocaleString('en-IN')}`
              : nextStatus === 'UNDER_REVIEW' && counterAmount ? 'Submitted revised offer'
              : `Marked offer as ${nextStatus}`,
        },
      ],
    };
    set((s) => ({ offers: s.offers.map((o) => (o.id === id ? updated : o)) }));
    useNotificationStore.getState().addNotification({
      title: `Offer ${nextStatus}`,
      message: `Your offer for ${offer.propertyTitle} is ${nextStatus}.`,
      type: nextStatus === 'REJECTED' ? 'WARNING' : 'SUCCESS',
      link: '/buyer/offers',
    });
    return { ok: true, message: `Offer marked as ${nextStatus}.`, data: updated };
  },

  submitRentalApplication: (payload) => {
    const prop = get().properties.find((p) => p.id === payload.propertyId);
    if (!prop) return { ok: false, message: 'Rental property not found.' };
    const now = new Date().toISOString();
    const app: RentalApplication = {
      id: `rapp-${Date.now()}`,
      propertyId: prop.id,
      propertyTitle: prop.title,
      propertyCity: prop.city,
      monthlyRent: prop.price,
      tenantId: payload.tenantId,
      tenantName: payload.tenantName,
      ownerId: prop.ownerId,
      ownerName: prop.ownerName,
      moveInDate: payload.moveInDate,
      leaseDurationMonths: payload.leaseDurationMonths,
      occupantsCount: payload.occupantsCount,
      employmentInfo: payload.employmentInfo,
      status: 'SUBMITTED',
      notes: payload.notes,
      createdAt: now,
      updatedAt: now,
      timeline: [
        {
          id: `rapp-evt-${Date.now()}`,
          status: 'SUBMITTED',
          action: 'Application Submitted',
          actor: payload.tenantName,
          date: now,
          note: payload.notes,
        },
      ],
    };
    set((s) => ({ rentalApplications: [app, ...s.rentalApplications] }));
    useNotificationStore.getState().addNotification({
      title: 'New Rental Application',
      message: `${payload.tenantName} applied for ${prop.title}.`,
      type: 'INFO',
      link: '/owner/tenants',
    });
    return { ok: true, message: 'Rental application submitted.', data: app };
  },

  transitionRentalApplication: (id, nextStatus) => {
    const app = get().rentalApplications.find((a) => a.id === id);
    if (!app) return { ok: false, message: 'Application not found.' };
    if (!canTransitionRentalApp(app.status, nextStatus)) {
      return {
        ok: false,
        message: `Invalid application transition from ${app.status} to ${nextStatus}.`,
      };
    }
    const now = new Date().toISOString();
    const existingTimeline = app.timeline ?? [
      {
        id: `submitted-${app.id}`,
        status: 'SUBMITTED' as RentalApplicationStatus,
        action: 'Application Submitted',
        actor: app.tenantName,
        date: app.createdAt,
        note: app.notes,
      },
    ];
    const updated: RentalApplication = {
      ...app,
      status: nextStatus,
      updatedAt: now,
      timeline: [
        ...existingTimeline,
        {
          id: `rapp-evt-${Date.now()}`,
          status: nextStatus,
          action:
            nextStatus === 'WITHDRAWN'
              ? 'Application Withdrawn'
              : nextStatus === 'UNDER_REVIEW'
                ? 'Moved to Under Review'
                : `Application ${nextStatus.charAt(0) + nextStatus.slice(1).toLowerCase()}`,
          actor: nextStatus === 'WITHDRAWN' ? app.tenantName : app.ownerName,
          date: now,
        },
      ],
    };
    set((s) => ({
      rentalApplications: s.rentalApplications.map((a) => (a.id === id ? updated : a)),
    }));
    useNotificationStore.getState().addNotification({
      title: `Rental Application ${nextStatus}`,
      message: `Application for ${app.propertyTitle} is now ${nextStatus}.`,
      type: nextStatus === 'APPROVED' ? 'SUCCESS' : 'INFO',
      link: '/tenant/applications',
    });
    return { ok: true, message: `Application updated to ${nextStatus}.`, data: updated };
  },

  requestLeaseRenewal: (agreementId) => {
    const agr = get().rentalAgreements.find((a) => a.id === agreementId);
    if (!agr) return { ok: false, message: 'Rental agreement not found.' };
    const updated: RentalAgreement = { ...agr, status: 'RENEWAL_REQUESTED' };
    set((s) => ({
      rentalAgreements: s.rentalAgreements.map((a) => (a.id === agreementId ? updated : a)),
    }));
    return { ok: true, message: 'Lease renewal requested.', data: updated };
  },

  createMaintenanceRequest: (payload) => {
    const prop = get().properties.find((p) => p.id === payload.propertyId);
    if (!prop) return { ok: false, message: 'Property not found.' };
    const today = new Date().toISOString().slice(0, 10);
    const req: MaintenanceRequest = {
      id: `mnt-${Date.now()}`,
      propertyId: prop.id,
      propertyTitle: prop.title,
      tenantId: payload.tenantId,
      tenantName: payload.tenantName,
      ownerId: prop.ownerId,
      category: payload.category,
      priority: payload.priority,
      title: payload.title,
      description: payload.description,
      status: 'OPEN',
      createdAt: today,
      updatedAt: today,
    };
    set((s) => ({ maintenanceRequests: [req, ...s.maintenanceRequests] }));
    useNotificationStore.getState().addNotification({
      title: 'New Maintenance Ticket',
      message: `${payload.tenantName} raised a ${payload.priority} ticket on ${prop.title}.`,
      type: 'WARNING',
      link: '/owner/maintenance',
    });
    return { ok: true, message: 'Maintenance ticket created.', data: req };
  },

  transitionMaintenanceStatus: (id, nextStatus, vendor, estimatedCost) => {
    const req = get().maintenanceRequests.find((m) => m.id === id);
    if (!req) return { ok: false, message: 'Maintenance request not found.' };
    if (!canTransitionMaintenance(req.status, nextStatus)) {
      return {
        ok: false,
        message: `Invalid maintenance transition from ${req.status} to ${nextStatus}.`,
      };
    }
    const updated: MaintenanceRequest = {
      ...req,
      status: nextStatus,
      assignedVendor: vendor ?? req.assignedVendor ?? 'EstateHub Care Team',
      estimatedCost: estimatedCost ?? req.estimatedCost,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    set((s) => ({
      maintenanceRequests: s.maintenanceRequests.map((m) => (m.id === id ? updated : m)),
    }));
    useNotificationStore.getState().addNotification({
      title: `Maintenance ${nextStatus.replace('_', ' ')}`,
      message: `${req.title} is now ${nextStatus}.`,
      type: nextStatus === 'RESOLVED' ? 'SUCCESS' : 'INFO',
      link: '/tenant/maintenance',
    });
    return { ok: true, message: `Maintenance status updated to ${nextStatus}.`, data: updated };
  },

  recordSimulatedPayment: (payload) => {
    if (payload.amount <= 0) {
      return { ok: false, message: 'Simulated payment amount must be greater than zero.' };
    }
    const txn: FinancialTransaction = {
      id: `txn-${Date.now()}`,
      referenceCode: `EH-SIM-${Math.floor(100000 + Math.random() * 899999)}`,
      ...payload,
      status: 'COMPLETED',
      reconciled: true,
      date: new Date().toISOString().slice(0, 10),
    };
    set((s) => ({ transactions: [txn, ...s.transactions] }));
    useNotificationStore.getState().addNotification({
      title: 'Simulated Payment Recorded',
      message: `Rs. ${payload.amount.toLocaleString('en-IN')} (${payload.type}) logged in demo ledger.`,
      type: 'SUCCESS',
      link: '/finance/transactions',
    });
    return { ok: true, message: 'Simulated payment completed.', data: txn };
  },

  createDemoInvoice: ({ clientName, propertyTitle, amount, dueDate }) => {
    const gstAmount = Math.round(amount * 0.18);
    const inv: InvoiceRecord = {
      id: `inv-${Date.now()}`,
      invoiceNumber: `INV-EH-${Math.floor(1000 + Math.random() * 8999)}`,
      transactionId: `txn-manual-${Date.now()}`,
      clientName,
      propertyTitle,
      amount,
      gstAmount,
      totalAmount: amount + gstAmount,
      status: 'PENDING',
      issuedDate: new Date().toISOString().slice(0, 10),
      dueDate,
    };
    set((s) => ({ invoices: [inv, ...s.invoices] }));
    return inv;
  },

  decideRefund: (id, decision) =>
    set((s) => ({
      refunds: s.refunds.map((r) => (r.id === id ? { ...r, status: decision } : r)),
    })),

  toggleReconciled: (txnId) =>
    set((s) => ({
      transactions: s.transactions.map((t) =>
        t.id === txnId ? { ...t, reconciled: !t.reconciled } : t,
      ),
    })),

  createProject: (project) => {
    const created: BuilderProject = { ...project, id: `proj-${Date.now()}` };
    set((s) => ({ projects: [created, ...s.projects] }));
    return created;
  },

  bookProjectUnit: (unitId, buyerId, buyerName) => {
    const unit = get().projectUnits.find((u) => u.id === unitId);
    if (!unit) return { ok: false, message: 'Unit not found.' };
    if (unit.status !== 'AVAILABLE') {
      return { ok: false, message: `Unit ${unit.unitNumber} is already ${unit.status}.` };
    }
    const updated: ProjectUnit = { ...unit, status: 'BOOKED', bookedByUserId: buyerId };
    set((s) => ({
      projectUnits: s.projectUnits.map((u) => (u.id === unitId ? updated : u)),
      projects: s.projects.map((p) =>
        p.id === unit.projectId
          ? { ...p, availableUnits: Math.max(0, p.availableUnits - 1) }
          : p,
      ),
    }));
    useNotificationStore.getState().addNotification({
      title: 'Demo Unit Booked',
      message: `${buyerName} booked unit ${unit.unitNumber} (${unit.configuration}).`,
      type: 'SUCCESS',
      link: '/builder/bookings',
    });
    return { ok: true, message: `Unit ${unit.unitNumber} booked in demo mode.`, data: updated };
  },

  decideVerification: (id, decision, notes, reason) => {
    const req = get().verifications.find((v) => v.id === id);
    if (!req) return { ok: false, message: 'Verification request not found.' };
    const reviewer = useAuthStore.getState().currentUser;
    if (!reviewer || reviewer.id === req.sellerId ||
        (reviewer.role !== 'VERIFICATION_OFFICER' && reviewer.role !== 'SUPER_ADMIN')) {
      return { ok: false, message: 'Only an independent reviewer can decide a submission.' };
    }
    if (get().verifications.find(v => v.propertyId === req.propertyId)?.id !== id ||
        (req.decidedAt && req.status !== decision)) {
      return { ok: false, message: 'This review is no longer active.' };
    }
    const updated: VerificationRequest = {
      ...req,
      status: decision,
      inspectionNotes: notes ?? req.inspectionNotes,
      decisionReason: reason ?? req.decisionReason,
      decidedAt: decision === 'VERIFIED' || decision === 'REJECTED' ? req.decidedAt ?? new Date().toISOString() : undefined,
    };
    set((s) => ({
      verifications: s.verifications.map((v) => (v.id === id ? updated : v)),
      properties: s.properties.map((p) =>
        p.id === req.propertyId
          ? {
              ...p,
              verificationStatus: decision,
              listingStatus:
                decision === 'VERIFIED' && p.listingStatus === 'PENDING_APPROVAL'
                  ? 'APPROVED'
                  : decision === 'REJECTED'
                  ? 'REJECTED'
                  : p.listingStatus,
            }
          : p,
      ),
    }));
    useNotificationStore.getState().addNotification({
      title: `Simulated Verification: ${decision}`,
      message: `${req.propertyTitle} marked as ${decision}.`,
      type: decision === 'REJECTED' ? 'WARNING' : 'SUCCESS',
      link: '/seller/listings',
    });
    return { ok: true, message: `Verification decision recorded (${decision}).`, data: updated };
  },

  reviewLegalDocument: (id, status, comments) => {
    const doc = get().legalDocuments.find((d) => d.id === id);
    if (!doc) return { ok: false, message: 'Legal document not found.' };
    const updated: LegalDocument = {
      ...doc,
      status,
      reviewComments: comments,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    set((s) => ({
      legalDocuments: s.legalDocuments.map((d) => (d.id === id ? updated : d)),
    }));
    useNotificationStore.getState().addNotification({
      title: `Legal Review: ${status}`,
      message: `${doc.title} updated by Legal Officer.`,
      type: status === 'APPROVED' ? 'SUCCESS' : 'WARNING',
      link: '/legal/reviews',
    });
    return { ok: true, message: `Document review updated to ${status}.`, data: updated };
  },

  updateDisputeStatus: (id, status, notes) =>
    set((s) => ({
      legalDisputes: s.legalDisputes.map((d) =>
        d.id === id ? { ...d, status, notes: notes ?? d.notes } : d,
      ),
    })),

  createCampaign: (campaign) => {
    const created: MarketingCampaign = {
      ...campaign,
      id: `camp-${Date.now()}`,
      spent: 0,
      impressions: 1200,
      clicks: 48,
      leadsGenerated: 5,
    };
    set((s) => ({
      campaigns: [created, ...s.campaigns],
      properties: s.properties.map((p) =>
        campaign.featuredPropertyIds.includes(p.id) ? { ...p, isFeatured: true } : p,
      ),
    }));
    return created;
  },

  toggleCampaignStatus: (id) =>
    set((s) => ({
      campaigns: s.campaigns.map((c) =>
        c.id === id ? { ...c, status: c.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE' } : c,
      ),
    })),

  addLead: (lead) => {
    const created: AgentLead = { ...lead, id: `lead-${Date.now()}` };
    set((s) => ({ leads: [created, ...s.leads] }));
    return created;
  },

  updateLeadStage: (id, stage) =>
    set((s) => ({
      leads: s.leads.map((l) => (l.id === id ? { ...l, stage } : l)),
    })),

  resolveComplaint: (id, status, notes) =>
    set((s) => ({
      complaints: s.complaints.map((c) =>
        c.id === id ? { ...c, status, resolutionNotes: notes } : c,
      ),
    })),
}));
