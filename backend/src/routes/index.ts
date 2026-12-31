import { Router } from 'express';
import authRouter from '../modules/auth/auth.routes.js';
import sellerProfileRouter from '../modules/seller/sellerProfile.routes.js';
import sellerPropertyRouter from '../modules/seller/sellerProperty.routes.js';
import sellerEnquiryRouter from '../modules/seller/sellerEnquiry.routes.js';
import sellerNegotiationRouter from '../modules/seller/sellerNegotiation.routes.js';
import sellerAnalyticsRouter from '../modules/seller/sellerAnalytics.routes.js';
import buyerRouter from '../modules/buyer/buyer.routes.js';
import ownerProfileRouter from '../modules/owner/ownerProfile.routes.js';
import ownerPortfolioRouter from '../modules/owner/ownerPortfolio.routes.js';
import ownerOccupancyRouter from '../modules/owner/ownerOccupancy.routes.js';
import ownerTenantsRouter from '../modules/owner/ownerTenants.routes.js';
import ownerApplicationsRouter from '../modules/owner/ownerApplications.routes.js';
import ownerRentCollectionRouter from '../modules/owner/ownerRentCollection.routes.js';
import ownerRemindersRouter from '../modules/owner/ownerReminders.routes.js';
import ownerLeasesRouter from '../modules/owner/ownerLeases.routes.js';
import ownerMaintenanceRouter from '../modules/owner/ownerMaintenance.routes.js';
import ownerIncomeRouter from '../modules/owner/ownerIncome.routes.js';
import {
  adminRouter,
  analyticsRouter,
  createRoleDashboardRouter,
  notificationsRouter,
} from '../modules/dashboards/dashboard.routes.js';
import propertiesRouter from '../modules/properties/properties.routes.js';
import applicationStatusRouter from '../modules/tenant/applicationStatus.routes.js';
import leaseRenewalRouter from '../modules/tenant/leaseRenewal.routes.js';
import rentalApplicationRouter from '../modules/tenant/rentalApplication.routes.js';
import rentalSearchRouter from '../modules/tenant/rentalSearch.routes.js';
import savedRentalsRouter from '../modules/tenant/savedRentals.routes.js';
import tenantAgreementRouter from '../modules/tenant/tenantAgreement.routes.js';
import tenantMaintenanceRouter from '../modules/tenant/tenantMaintenance.routes.js';
import tenantMoveRouter from '../modules/tenant/tenantMove.routes.js';
import tenantPaymentRouter from '../modules/tenant/tenantPayment.routes.js';
import tenantProfileRouter from '../modules/tenant/tenantProfile.routes.js';
import verificationProfileRouter from '../modules/verification/verificationProfile.routes.js';
import verificationRequestRouter from '../modules/verification/verificationRequest.routes.js';
import verificationQueueRouter from '../modules/verification/verificationQueue.routes.js';
import healthRouter from './health.routes.js';

const apiRouter = Router();

apiRouter.use('/', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/properties', propertiesRouter);
apiRouter.use('/notifications', notificationsRouter);
apiRouter.use('/buyer', buyerRouter);
apiRouter.use('/seller/profile', sellerProfileRouter);
apiRouter.use('/seller/properties', sellerPropertyRouter);
apiRouter.use('/seller/enquiries', sellerEnquiryRouter);
apiRouter.use('/seller', sellerNegotiationRouter);
apiRouter.use('/seller', sellerAnalyticsRouter);
apiRouter.use('/seller', createRoleDashboardRouter('SELLER', 'Seller Dashboard'));
apiRouter.use('/tenant/profile', tenantProfileRouter);
apiRouter.use('/tenant/rentals', rentalSearchRouter);
apiRouter.use('/tenant/saved-rentals', savedRentalsRouter);
apiRouter.use('/tenant/applications', rentalApplicationRouter);
apiRouter.use('/tenant/applications', applicationStatusRouter);
apiRouter.use('/tenant/agreements', tenantAgreementRouter);
apiRouter.use('/tenant/payments', tenantPaymentRouter);
apiRouter.use('/tenant/maintenance', tenantMaintenanceRouter);
apiRouter.use('/tenant/lease-renewals', leaseRenewalRouter);
apiRouter.use('/tenant', tenantMoveRouter);
apiRouter.use('/tenant', createRoleDashboardRouter('TENANT', 'Tenant Dashboard'));
apiRouter.use('/owner/profile', ownerProfileRouter);
apiRouter.use('/owner/properties', ownerPortfolioRouter);
apiRouter.use('/owner/occupancy', ownerOccupancyRouter);
apiRouter.use('/owner/tenants', ownerTenantsRouter);
apiRouter.use('/owner/applications', ownerApplicationsRouter);
apiRouter.use('/owner/rent-collection', ownerRentCollectionRouter);
apiRouter.use('/owner/overdue-rent', ownerRemindersRouter);
apiRouter.use('/owner/leases', ownerLeasesRouter);
apiRouter.use('/owner/maintenance', ownerMaintenanceRouter);
apiRouter.use('/owner/income-summary', ownerIncomeRouter);
apiRouter.use('/owner', createRoleDashboardRouter('PROPERTY_OWNER', 'Property Owner Dashboard'));
apiRouter.use('/agent', createRoleDashboardRouter('AGENT', 'Real Estate Agent Dashboard'));
apiRouter.use('/builder', createRoleDashboardRouter('BUILDER', 'Builder & Developer Dashboard'));
apiRouter.use('/verification/profile', verificationProfileRouter);
apiRouter.use('/verification/requests', verificationRequestRouter);
apiRouter.use('/verification/queue', verificationQueueRouter);
apiRouter.use('/verification', createRoleDashboardRouter('VERIFICATION_OFFICER', 'Property Verification Dashboard'));
apiRouter.use('/finance', createRoleDashboardRouter('FINANCE_MANAGER', 'Finance Dashboard'));
apiRouter.use('/legal', createRoleDashboardRouter('LEGAL_OFFICER', 'Legal & Documentation Dashboard'));
apiRouter.use('/marketing', createRoleDashboardRouter('MARKETING_MANAGER', 'Marketing Dashboard'));
apiRouter.use('/analytics', analyticsRouter);
apiRouter.use('/admin', adminRouter);

export default apiRouter;
