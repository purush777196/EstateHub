import React, { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Skeleton } from '@/components/ui';
import { AuthLayout } from '@/layouts/AuthLayout';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { PublicLayout } from '@/layouts/PublicLayout';
import { RoleProtectedRoute } from '@/routes/ProtectedRoute';

// Public & Auth Pages (lazy loaded by module for optimal bundle splitting)
const HomePage = lazy(() => import('@/pages/public/HomePage').then((m) => ({ default: m.HomePage })));
const MarketplacePage = lazy(() =>
  import('@/pages/public/MarketplacePage').then((m) => ({ default: m.MarketplacePage })),
);
const PropertyDetailsPage = lazy(() =>
  import('@/pages/public/PropertyDetailsPage').then((m) => ({ default: m.PropertyDetailsPage })),
);
const PropertyComparePage = lazy(() =>
  import('@/pages/public/CompareAndSellPages').then((m) => ({ default: m.PropertyComparePage })),
);
const MapSearchPage = lazy(() =>
  import('@/pages/public/CompareAndSellPages').then((m) => ({ default: m.MapSearchPage })),
);
const SellPropertyPage = lazy(() =>
  import('@/pages/public/CompareAndSellPages').then((m) => ({ default: m.SellPropertyPage })),
);
const AgentsDirectoryPage = lazy(() =>
  import('@/pages/public/DirectoryAndInfoPages').then((m) => ({ default: m.AgentsDirectoryPage })),
);
const AgentProfilePage = lazy(() =>
  import('@/pages/public/DirectoryAndInfoPages').then((m) => ({ default: m.AgentProfilePage })),
);
const BuildersDirectoryPage = lazy(() =>
  import('@/pages/public/DirectoryAndInfoPages').then((m) => ({ default: m.BuildersDirectoryPage })),
);
const BuilderProfilePage = lazy(() =>
  import('@/pages/public/DirectoryAndInfoPages').then((m) => ({ default: m.BuilderProfilePage })),
);
const ProjectsListingPage = lazy(() =>
  import('@/pages/public/DirectoryAndInfoPages').then((m) => ({ default: m.ProjectsListingPage })),
);
const ProjectDetailsPage = lazy(() =>
  import('@/pages/public/DirectoryAndInfoPages').then((m) => ({ default: m.ProjectDetailsPage })),
);
const AboutPage = lazy(() =>
  import('@/pages/public/DirectoryAndInfoPages').then((m) => ({ default: m.AboutPage })),
);
const ContactPage = lazy(() =>
  import('@/pages/public/DirectoryAndInfoPages').then((m) => ({ default: m.ContactPage })),
);
const HelpFaqPage = lazy(() =>
  import('@/pages/public/DirectoryAndInfoPages').then((m) => ({ default: m.HelpFaqPage })),
);
const BlogListPage = lazy(() =>
  import('@/pages/public/DirectoryAndInfoPages').then((m) => ({ default: m.BlogListPage })),
);
const BlogDetailsPage = lazy(() =>
  import('@/pages/public/DirectoryAndInfoPages').then((m) => ({ default: m.BlogDetailsPage })),
);
const LegalTextPage = lazy(() =>
  import('@/pages/public/DirectoryAndInfoPages').then((m) => ({ default: m.LegalTextPage })),
);

const LoginPage = lazy(() => import('@/pages/auth/AuthPages').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('@/pages/auth/AuthPages').then((m) => ({ default: m.RegisterPage })));
const RoleSelectPage = lazy(() => import('@/pages/auth/AuthPages').then((m) => ({ default: m.RoleSelectPage })));
const ForgotResetAuthPages = lazy(() =>
  import('@/pages/auth/AuthPages').then((m) => ({ default: m.ForgotResetAuthPages })),
);
const UserProfileSettingsPage = lazy(() =>
  import('@/pages/auth/AuthPages').then((m) => ({ default: m.UserProfileSettingsPage })),
);

const NotFoundPage = lazy(() =>
  import('@/pages/errors/ErrorPages').then((m) => ({ default: m.NotFoundPage })),
);
const UnauthorizedPage = lazy(() =>
  import('@/pages/errors/ErrorPages').then((m) => ({ default: m.UnauthorizedPage })),
);

// Dashboard 01 - Buyer
const BuyerOverviewPage = lazy(() => import('@/features/buyer/pages/BuyerDashboardPages').then((m) => ({ default: m.BuyerOverviewPage })));
const BuyerDiscoverPage = lazy(() => import('@/features/buyer/pages/BuyerDashboardPages').then((m) => ({ default: m.BuyerDiscoverPage })));
const BuyerSavedPage = lazy(() => import('@/features/buyer/pages/BuyerDashboardPages').then((m) => ({ default: m.BuyerSavedPage })));
const BuyerComparePage = lazy(() => import('@/features/buyer/pages/BuyerDashboardPages').then((m) => ({ default: m.BuyerComparePage })));
const BuyerEnquiriesPage = lazy(() => import('@/features/buyer/pages/BuyerDashboardPages').then((m) => ({ default: m.BuyerEnquiriesPage })));
const BuyerVisitsPage = lazy(() => import('@/features/buyer/pages/BuyerDashboardPages').then((m) => ({ default: m.BuyerVisitsPage })));
const BuyerOffersPage = lazy(() => import('@/features/buyer/pages/BuyerDashboardPages').then((m) => ({ default: m.BuyerOffersPage })));
const BuyerPurchasesPage = lazy(() => import('@/features/buyer/pages/BuyerDashboardPages').then((m) => ({ default: m.BuyerPurchasesPage })));
const BuyerFinancialToolsPage = lazy(() => import('@/features/buyer/pages/BuyerDashboardPages').then((m) => ({ default: m.BuyerFinancialToolsPage })));
const BuyerSettingsPage = lazy(() => import('@/features/buyer/pages/BuyerDashboardPages').then((m) => ({ default: m.BuyerSettingsPage })));

// Dashboard 02 - Seller
const SellerProfile = lazy(() => import('@/features/seller/pages/SellerProfile'));
const SellerOverviewPage = lazy(() => import('@/features/seller/pages/SellerDashboardPages').then((m) => ({ default: m.SellerOverviewPage })));
const SellerListingsPage = lazy(() => import('@/features/seller/pages/SellerDashboardPages').then((m) => ({ default: m.SellerListingsPage })));
const SellerMediaPricingPage = lazy(() => import('@/features/seller/pages/SellerDashboardPages').then((m) => ({ default: m.SellerMediaPricingPage })));
const SellerEnquiriesPage = lazy(() => import('@/features/seller/pages/SellerDashboardPages').then((m) => ({ default: m.SellerEnquiriesPage })));
const SellerOffersPage = lazy(() => import('@/features/seller/pages/SellerDashboardPages').then((m) => ({ default: m.SellerOffersPage })));
const SellerAppointmentsPage = lazy(() => import('@/features/seller/pages/SellerDashboardPages').then((m) => ({ default: m.SellerAppointmentsPage })));
const SellerSalesAnalyticsPage = lazy(() => import('@/features/seller/pages/SellerDashboardPages').then((m) => ({ default: m.SellerSalesAnalyticsPage })));
const SellerSettingsPage = lazy(() => import('@/features/seller/pages/SellerDashboardPages').then((m) => ({ default: m.SellerSettingsPage })));

// Dashboard 03 - Tenant
const TenantOverviewPage = lazy(() => import('@/features/tenant/pages/TenantDashboardPages').then((m) => ({ default: m.TenantOverviewPage })));
const TenantDiscoverPage = lazy(() => import('@/features/tenant/pages/TenantDashboardPages').then((m) => ({ default: m.TenantDiscoverPage })));
const TenantApplicationsPage = lazy(() => import('@/features/tenant/pages/TenantDashboardPages').then((m) => ({ default: m.TenantApplicationsPage })));
const TenantRentalAgreementPage = lazy(() => import('@/features/tenant/pages/TenantDashboardPages').then((m) => ({ default: m.TenantRentalAgreementPage })));
const TenantPaymentsPage = lazy(() => import('@/features/tenant/pages/TenantDashboardPages').then((m) => ({ default: m.TenantPaymentsPage })));
const TenantMaintenancePage = lazy(() => import('@/features/tenant/pages/TenantDashboardPages').then((m) => ({ default: m.TenantMaintenancePage })));
const TenantMovePage = lazy(() => import('@/features/tenant/pages/TenantDashboardPages').then((m) => ({ default: m.TenantMovePage })));
const TenantSettingsPage = lazy(() => import('@/features/tenant/pages/TenantDashboardPages').then((m) => ({ default: m.TenantSettingsPage })));

// Dashboard 04 - Property Owner
const OwnerOverviewPage = lazy(() => import('@/features/owner/pages/OwnerDashboardPages').then((m) => ({ default: m.OwnerOverviewPage })));
const OwnerPortfolioPage = lazy(() => import('@/features/owner/pages/OwnerDashboardPages').then((m) => ({ default: m.OwnerPortfolioPage })));
const OwnerTenantsAppsPage = lazy(() => import('@/features/owner/pages/OwnerDashboardPages').then((m) => ({ default: m.OwnerTenantsAppsPage })));
const OwnerRentManagementPage = lazy(() => import('@/features/owner/pages/OwnerDashboardPages').then((m) => ({ default: m.OwnerRentManagementPage })));
const OwnerLeasesPage = lazy(() => import('@/features/owner/pages/OwnerDashboardPages').then((m) => ({ default: m.OwnerLeasesPage })));
const OwnerMaintenancePage = lazy(() => import('@/features/owner/pages/OwnerDashboardPages').then((m) => ({ default: m.OwnerMaintenancePage })));
const OwnerExpensesAnalyticsPage = lazy(() => import('@/features/owner/pages/OwnerDashboardPages').then((m) => ({ default: m.OwnerExpensesAnalyticsPage })));
const OwnerSettingsPage = lazy(() => import('@/features/owner/pages/OwnerDashboardPages').then((m) => ({ default: m.OwnerSettingsPage })));

// Dashboard 05 - Agent
const AgentOverviewPage = lazy(() => import('@/features/agent/pages/AgentDashboardPages').then((m) => ({ default: m.AgentOverviewPage })));
const AgentLeadsKanbanPage = lazy(() => import('@/features/agent/pages/AgentDashboardPages').then((m) => ({ default: m.AgentLeadsKanbanPage })));
const AgentClientsPage = lazy(() => import('@/features/agent/pages/AgentDashboardPages').then((m) => ({ default: m.AgentClientsPage })));
const AgentPropertiesPage = lazy(() => import('@/features/agent/pages/AgentDashboardPages').then((m) => ({ default: m.AgentPropertiesPage })));
const AgentAppointmentsPage = lazy(() => import('@/features/agent/pages/AgentDashboardPages').then((m) => ({ default: m.AgentAppointmentsPage })));
const AgentDealsCommissionsPage = lazy(() => import('@/features/agent/pages/AgentDashboardPages').then((m) => ({ default: m.AgentDealsCommissionsPage })));
const AgentAnalyticsPage = lazy(() => import('@/features/agent/pages/AgentDashboardPages').then((m) => ({ default: m.AgentAnalyticsPage })));
const AgentSettingsPage = lazy(() => import('@/features/agent/pages/AgentDashboardPages').then((m) => ({ default: m.AgentSettingsPage })));

// Dashboard 06 - Builder
const BuilderOverviewPage = lazy(() => import('@/features/builder/pages/BuilderDashboardPages').then((m) => ({ default: m.BuilderOverviewPage })));
const BuilderProjectsPage = lazy(() => import('@/features/builder/pages/BuilderDashboardPages').then((m) => ({ default: m.BuilderProjectsPage })));
const BuilderUnitInventoryPage = lazy(() => import('@/features/builder/pages/BuilderDashboardPages').then((m) => ({ default: m.BuilderUnitInventoryPage })));
const BuilderConstructionPage = lazy(() => import('@/features/builder/pages/BuilderDashboardPages').then((m) => ({ default: m.BuilderConstructionPage })));
const BuilderBookingsPage = lazy(() => import('@/features/builder/pages/BuilderDashboardPages').then((m) => ({ default: m.BuilderBookingsPage })));
const BuilderAnalyticsPage = lazy(() => import('@/features/builder/pages/BuilderDashboardPages').then((m) => ({ default: m.BuilderAnalyticsPage })));
const BuilderSettingsPage = lazy(() => import('@/features/builder/pages/BuilderDashboardPages').then((m) => ({ default: m.BuilderSettingsPage })));

// Dashboard 07 - Verification
const VerificationOverviewPage = lazy(() => import('@/features/verification/pages/VerificationDashboardPages').then((m) => ({ default: m.VerificationOverviewPage })));
const VerificationQueuePage = lazy(() => import('@/features/verification/pages/VerificationDashboardPages').then((m) => ({ default: m.VerificationQueuePage })));
const VerificationDocumentsPage = lazy(() => import('@/features/verification/pages/VerificationDashboardPages').then((m) => ({ default: m.VerificationDocumentsPage })));
const VerificationInspectionsPage = lazy(() => import('@/features/verification/pages/VerificationDashboardPages').then((m) => ({ default: m.VerificationInspectionsPage })));
const VerificationReportsPage = lazy(() => import('@/features/verification/pages/VerificationDashboardPages').then((m) => ({ default: m.VerificationReportsPage })));
const VerificationSettingsPage = lazy(() => import('@/features/verification/pages/VerificationDashboardPages').then((m) => ({ default: m.VerificationSettingsPage })));

// Dashboard 08 - Finance
const FinanceOverviewPage = lazy(() => import('@/features/finance/pages/FinanceDashboardPages').then((m) => ({ default: m.FinanceOverviewPage })));
const FinanceTransactionsPage = lazy(() => import('@/features/finance/pages/FinanceDashboardPages').then((m) => ({ default: m.FinanceTransactionsPage })));
const FinanceInvoicesRefundsPage = lazy(() => import('@/features/finance/pages/FinanceDashboardPages').then((m) => ({ default: m.FinanceInvoicesRefundsPage })));
const FinanceCommissionsExpensesPage = lazy(() => import('@/features/finance/pages/FinanceDashboardPages').then((m) => ({ default: m.FinanceCommissionsExpensesPage })));
const FinanceReconciliationPage = lazy(() => import('@/features/finance/pages/FinanceDashboardPages').then((m) => ({ default: m.FinanceReconciliationPage })));
const FinanceReportsPage = lazy(() => import('@/features/finance/pages/FinanceDashboardPages').then((m) => ({ default: m.FinanceReportsPage })));
const FinanceSettingsPage = lazy(() => import('@/features/finance/pages/FinanceDashboardPages').then((m) => ({ default: m.FinanceSettingsPage })));

// Dashboard 09 - Legal
const LegalOverviewPage = lazy(() => import('@/features/legal/pages/LegalDashboardPages').then((m) => ({ default: m.LegalOverviewPage })));
const LegalDocumentsPage = lazy(() => import('@/features/legal/pages/LegalDashboardPages').then((m) => ({ default: m.LegalDocumentsPage })));
const LegalAgreementsPage = lazy(() => import('@/features/legal/pages/LegalDashboardPages').then((m) => ({ default: m.LegalAgreementsPage })));
const LegalReviewQueuePage = lazy(() => import('@/features/legal/pages/LegalDashboardPages').then((m) => ({ default: m.LegalReviewQueuePage })));
const LegalComplianceExpiryPage = lazy(() => import('@/features/legal/pages/LegalDashboardPages').then((m) => ({ default: m.LegalComplianceExpiryPage })));
const LegalDisputesAuditPage = lazy(() => import('@/features/legal/pages/LegalDashboardPages').then((m) => ({ default: m.LegalDisputesAuditPage })));
const LegalSettingsPage = lazy(() => import('@/features/legal/pages/LegalDashboardPages').then((m) => ({ default: m.LegalSettingsPage })));

// Dashboard 10 - Marketing
const MarketingOverviewPage = lazy(() => import('@/features/marketing/pages/MarketingDashboardPages').then((m) => ({ default: m.MarketingOverviewPage })));
const MarketingCampaignsPage = lazy(() => import('@/features/marketing/pages/MarketingDashboardPages').then((m) => ({ default: m.MarketingCampaignsPage })));
const MarketingFeaturedPromosPage = lazy(() => import('@/features/marketing/pages/MarketingDashboardPages').then((m) => ({ default: m.MarketingFeaturedPromosPage })));
const MarketingAdsAudiencePage = lazy(() => import('@/features/marketing/pages/MarketingDashboardPages').then((m) => ({ default: m.MarketingAdsAudiencePage })));
const MarketingAnalyticsPage = lazy(() => import('@/features/marketing/pages/MarketingDashboardPages').then((m) => ({ default: m.MarketingAnalyticsPage })));
const MarketingSettingsPage = lazy(() => import('@/features/marketing/pages/MarketingDashboardPages').then((m) => ({ default: m.MarketingSettingsPage })));

// Dashboard 11 - Analytics & AI
const AnalyticsOverviewPage = lazy(() => import('@/features/analytics/pages/AnalyticsDashboardPages').then((m) => ({ default: m.AnalyticsOverviewPage })));
const AnalyticsPricesPage = lazy(() => import('@/features/analytics/pages/AnalyticsDashboardPages').then((m) => ({ default: m.AnalyticsPricesPage })));
const AnalyticsValuationPage = lazy(() => import('@/features/analytics/pages/AnalyticsDashboardPages').then((m) => ({ default: m.AnalyticsValuationPage })));
const AnalyticsGeoPage = lazy(() => import('@/features/analytics/pages/AnalyticsDashboardPages').then((m) => ({ default: m.AnalyticsGeoPage })));
const AnalyticsForecastsPage = lazy(() => import('@/features/analytics/pages/AnalyticsDashboardPages').then((m) => ({ default: m.AnalyticsForecastsPage })));
const AnalyticsSettingsPage = lazy(() => import('@/features/analytics/pages/AnalyticsDashboardPages').then((m) => ({ default: m.AnalyticsSettingsPage })));

// Dashboard 12 - Super Admin
const AdminOverviewPage = lazy(() => import('@/features/admin/pages/AdminDashboardPages').then((m) => ({ default: m.AdminOverviewPage })));
const AdminUsersRolesPage = lazy(() => import('@/features/admin/pages/AdminDashboardPages').then((m) => ({ default: m.AdminUsersRolesPage })));
const AdminPropertyModerationPage = lazy(() => import('@/features/admin/pages/AdminDashboardPages').then((m) => ({ default: m.AdminPropertyModerationPage })));
const AdminPartnersPage = lazy(() => import('@/features/admin/pages/AdminDashboardPages').then((m) => ({ default: m.AdminPartnersPage })));
const AdminComplaintsPage = lazy(() => import('@/features/admin/pages/AdminDashboardPages').then((m) => ({ default: m.AdminComplaintsPage })));
const AdminConfigCmsPage = lazy(() => import('@/features/admin/pages/AdminDashboardPages').then((m) => ({ default: m.AdminConfigCmsPage })));
const AdminAuditSystemPage = lazy(() => import('@/features/admin/pages/AdminDashboardPages').then((m) => ({ default: m.AdminAuditSystemPage })));
const AdminSettingsPage = lazy(() => import('@/features/admin/pages/AdminDashboardPages').then((m) => ({ default: m.AdminSettingsPage })));

const PageLoader = () => (
  <div className="mx-auto max-w-7xl space-y-4 p-8">
    <Skeleton className="h-10 w-64" />
    <div className="grid gap-4 sm:grid-cols-3">
      <Skeleton className="h-44" />
      <Skeleton className="h-44" />
      <Skeleton className="h-44" />
    </div>
  </div>
);

export const AppRoutes: React.FC = () => (
  <Suspense fallback={<PageLoader />}>
    <Routes>
      {/* Public Website Routes */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/buy" element={<MarketplacePage title="Buy Properties" subtitle="Verified homes, villas, plots & residences for purchase." presetIntent="BUY" />} />
        <Route path="/rent" element={<MarketplacePage title="Rent Properties" subtitle="Ready-to-move apartments, houses & villas for monthly lease." presetIntent="RENT" />} />
        <Route path="/commercial" element={<MarketplacePage title="Commercial Properties" subtitle="Grade-A office suites, retail hubs & logistics warehouses." presetIntent="COMMERCIAL" />} />
        <Route path="/residential" element={<MarketplacePage title="Residential Properties" subtitle="Apartments, independent houses, villas & plots." />} />
        <Route path="/apartments" element={<MarketplacePage title="Apartments & Flats" subtitle="Modern high-rise residences and gated flats." presetCategory="APARTMENT" />} />
        <Route path="/houses" element={<MarketplacePage title="Independent Houses" subtitle="Spacious independent family residences." presetCategory="INDEPENDENT_HOUSE" />} />
        <Route path="/villas" element={<MarketplacePage title="Luxury Villas" subtitle="Signature gated villas across premier localities." presetCategory="VILLA" />} />
        <Route path="/plots" element={<MarketplacePage title="Residential Plots" subtitle="RERA-registered villa & residential plots." presetCategory="RESIDENTIAL_PLOT" />} />
        <Route path="/agricultural-land" element={<MarketplacePage title="Agricultural Land" subtitle="Fertile farmland and green acreage investments." presetCategory="AGRICULTURAL_LAND" />} />
        <Route path="/warehouses" element={<MarketplacePage title="Warehouses & Logistics" subtitle="Industrial and logistics fulfillment hubs." presetCategory="WAREHOUSE" />} />
        <Route path="/featured" element={<MarketplacePage title="Featured Properties" subtitle="Handpicked flagship properties promoted on EstateHub." featuredOnly />} />
        <Route path="/properties/:id" element={<PropertyDetailsPage />} />
        <Route path="/compare" element={<PropertyComparePage />} />
        <Route path="/map" element={<MapSearchPage />} />
        <Route path="/sell" element={<SellPropertyPage />} />
        <Route path="/list-property" element={<SellPropertyPage />} />
        <Route path="/projects" element={<ProjectsListingPage />} />
        <Route path="/projects/:id" element={<ProjectDetailsPage />} />
        <Route path="/agents" element={<AgentsDirectoryPage />} />
        <Route path="/agents/:id" element={<AgentProfilePage />} />
        <Route path="/builders" element={<BuildersDirectoryPage />} />
        <Route path="/builders/:id" element={<BuilderProfilePage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/help" element={<HelpFaqPage />} />
        <Route path="/faq" element={<HelpFaqPage />} />
        <Route path="/blog" element={<BlogListPage />} />
        <Route path="/blog/:slug" element={<BlogDetailsPage />} />
        <Route path="/privacy" element={<LegalTextPage title="Privacy Policy" type="privacy" />} />
        <Route path="/terms" element={<LegalTextPage title="Terms & Conditions" type="terms" />} />
        <Route path="/profile" element={<UserProfileSettingsPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />
      </Route>

      {/* Authentication Routes */}
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/role-select" element={<RoleSelectPage />} />
        <Route path="/forgot-password" element={<ForgotResetAuthPages mode="forgot" />} />
        <Route path="/reset-password" element={<ForgotResetAuthPages mode="reset" />} />
        <Route path="/verify-email" element={<ForgotResetAuthPages mode="email" />} />
        <Route path="/verify-otp" element={<ForgotResetAuthPages mode="otp" />} />
      </Route>

      {/* Dashboard 01: Buyer */}
      <Route element={<RoleProtectedRoute allowedRole="BUYER" />}>
        <Route path="/buyer" element={<DashboardLayout role="BUYER" />}>
          <Route index element={<BuyerOverviewPage />} />
          <Route path="discover" element={<BuyerDiscoverPage />} />
          <Route path="saved" element={<BuyerSavedPage />} />
          <Route path="compare" element={<BuyerComparePage />} />
          <Route path="enquiries" element={<BuyerEnquiriesPage />} />
          <Route path="visits" element={<BuyerVisitsPage />} />
          <Route path="offers" element={<BuyerOffersPage />} />
          <Route path="purchases" element={<BuyerPurchasesPage />} />
          <Route path="financial-tools" element={<BuyerFinancialToolsPage />} />
          <Route path="settings" element={<BuyerSettingsPage />} />
        </Route>
      </Route>

      {/* Dashboard 02: Seller */}
      <Route element={<RoleProtectedRoute allowedRole="SELLER" />}>
        <Route path="/seller" element={<DashboardLayout role="SELLER" />}>
          <Route index element={<SellerOverviewPage />} />
          <Route path="profile" element={<SellerProfile />} />
          <Route path="listings" element={<SellerListingsPage />} />
          <Route path="media-pricing" element={<SellerMediaPricingPage />} />
          <Route path="enquiries" element={<SellerEnquiriesPage />} />
          <Route path="offers" element={<SellerOffersPage />} />
          <Route path="appointments" element={<SellerAppointmentsPage />} />
          <Route path="sales" element={<SellerSalesAnalyticsPage mode="sales" />} />
          <Route path="analytics" element={<SellerSalesAnalyticsPage mode="analytics" />} />
          <Route path="settings" element={<SellerSettingsPage />} />
        </Route>
      </Route>

      {/* Dashboard 03: Tenant */}
      <Route element={<RoleProtectedRoute allowedRole="TENANT" />}>
        <Route path="/tenant" element={<DashboardLayout role="TENANT" />}>
          <Route index element={<TenantOverviewPage />} />
          <Route path="discover" element={<TenantDiscoverPage />} />
          <Route path="applications" element={<TenantApplicationsPage />} />
          <Route path="rental" element={<TenantRentalAgreementPage />} />
          <Route path="payments" element={<TenantPaymentsPage />} />
          <Route path="maintenance" element={<TenantMaintenancePage />} />
          <Route path="move" element={<TenantMovePage />} />
          <Route path="settings" element={<TenantSettingsPage />} />
        </Route>
      </Route>

      {/* Dashboard 04: Property Owner */}
      <Route element={<RoleProtectedRoute allowedRole="PROPERTY_OWNER" />}>
        <Route path="/owner" element={<DashboardLayout role="PROPERTY_OWNER" />}>
          <Route index element={<OwnerOverviewPage />} />
          <Route path="portfolio" element={<OwnerPortfolioPage />} />
          <Route path="tenants" element={<OwnerTenantsAppsPage />} />
          <Route path="rent" element={<OwnerRentManagementPage />} />
          <Route path="leases" element={<OwnerLeasesPage />} />
          <Route path="maintenance" element={<OwnerMaintenancePage />} />
          <Route path="analytics" element={<OwnerExpensesAnalyticsPage />} />
          <Route path="settings" element={<OwnerSettingsPage />} />
        </Route>
      </Route>

      {/* Dashboard 05: Real Estate Agent */}
      <Route element={<RoleProtectedRoute allowedRole="AGENT" />}>
        <Route path="/agent" element={<DashboardLayout role="AGENT" />}>
          <Route index element={<AgentOverviewPage />} />
          <Route path="leads" element={<AgentLeadsKanbanPage />} />
          <Route path="clients" element={<AgentClientsPage />} />
          <Route path="properties" element={<AgentPropertiesPage />} />
          <Route path="appointments" element={<AgentAppointmentsPage />} />
          <Route path="deals" element={<AgentDealsCommissionsPage />} />
          <Route path="analytics" element={<AgentAnalyticsPage />} />
          <Route path="settings" element={<AgentSettingsPage />} />
        </Route>
      </Route>

      {/* Dashboard 06: Builder & Developer */}
      <Route element={<RoleProtectedRoute allowedRole="BUILDER" />}>
        <Route path="/builder" element={<DashboardLayout role="BUILDER" />}>
          <Route index element={<BuilderOverviewPage />} />
          <Route path="projects" element={<BuilderProjectsPage />} />
          <Route path="units" element={<BuilderUnitInventoryPage />} />
          <Route path="construction" element={<BuilderConstructionPage />} />
          <Route path="bookings" element={<BuilderBookingsPage />} />
          <Route path="analytics" element={<BuilderAnalyticsPage />} />
          <Route path="settings" element={<BuilderSettingsPage />} />
        </Route>
      </Route>

      {/* Dashboard 07: Property Verification Officer */}
      <Route element={<RoleProtectedRoute allowedRole="VERIFICATION_OFFICER" />}>
        <Route path="/verification" element={<DashboardLayout role="VERIFICATION_OFFICER" />}>
          <Route index element={<VerificationOverviewPage />} />
          <Route path="requests" element={<VerificationQueuePage />} />
          <Route path="documents" element={<VerificationDocumentsPage />} />
          <Route path="inspections" element={<VerificationInspectionsPage />} />
          <Route path="reports" element={<VerificationReportsPage />} />
          <Route path="settings" element={<VerificationSettingsPage />} />
        </Route>
      </Route>

      {/* Dashboard 08: Finance Manager */}
      <Route element={<RoleProtectedRoute allowedRole="FINANCE_MANAGER" />}>
        <Route path="/finance" element={<DashboardLayout role="FINANCE_MANAGER" />}>
          <Route index element={<FinanceOverviewPage />} />
          <Route path="transactions" element={<FinanceTransactionsPage />} />
          <Route path="invoices" element={<FinanceInvoicesRefundsPage />} />
          <Route path="commissions" element={<FinanceCommissionsExpensesPage />} />
          <Route path="reconciliation" element={<FinanceReconciliationPage />} />
          <Route path="reports" element={<FinanceReportsPage />} />
          <Route path="settings" element={<FinanceSettingsPage />} />
        </Route>
      </Route>

      {/* Dashboard 09: Legal Officer */}
      <Route element={<RoleProtectedRoute allowedRole="LEGAL_OFFICER" />}>
        <Route path="/legal" element={<DashboardLayout role="LEGAL_OFFICER" />}>
          <Route index element={<LegalOverviewPage />} />
          <Route path="documents" element={<LegalDocumentsPage />} />
          <Route path="agreements" element={<LegalAgreementsPage />} />
          <Route path="reviews" element={<LegalReviewQueuePage />} />
          <Route path="compliance" element={<LegalComplianceExpiryPage />} />
          <Route path="disputes" element={<LegalDisputesAuditPage />} />
          <Route path="settings" element={<LegalSettingsPage />} />
        </Route>
      </Route>

      {/* Dashboard 10: Marketing Manager */}
      <Route element={<RoleProtectedRoute allowedRole="MARKETING_MANAGER" />}>
        <Route path="/marketing" element={<DashboardLayout role="MARKETING_MANAGER" />}>
          <Route index element={<MarketingOverviewPage />} />
          <Route path="campaigns" element={<MarketingCampaignsPage />} />
          <Route path="featured" element={<MarketingFeaturedPromosPage />} />
          <Route path="audience" element={<MarketingAdsAudiencePage />} />
          <Route path="analytics" element={<MarketingAnalyticsPage />} />
          <Route path="settings" element={<MarketingSettingsPage />} />
        </Route>
      </Route>

      {/* Dashboard 11: Analytics & AI Manager */}
      <Route element={<RoleProtectedRoute allowedRole="ANALYTICS_MANAGER" />}>
        <Route path="/analytics" element={<DashboardLayout role="ANALYTICS_MANAGER" />}>
          <Route index element={<AnalyticsOverviewPage />} />
          <Route path="prices" element={<AnalyticsPricesPage />} />
          <Route path="valuation" element={<AnalyticsValuationPage />} />
          <Route path="geo" element={<AnalyticsGeoPage />} />
          <Route path="forecasts" element={<AnalyticsForecastsPage />} />
          <Route path="settings" element={<AnalyticsSettingsPage />} />
        </Route>
      </Route>

      {/* Dashboard 12: Super Admin */}
      <Route element={<RoleProtectedRoute allowedRole="SUPER_ADMIN" />}>
        <Route path="/admin" element={<DashboardLayout role="SUPER_ADMIN" />}>
          <Route index element={<AdminOverviewPage />} />
          <Route path="users" element={<AdminUsersRolesPage />} />
          <Route path="properties" element={<AdminPropertyModerationPage />} />
          <Route path="partners" element={<AdminPartnersPage />} />
          <Route path="complaints" element={<AdminComplaintsPage />} />
          <Route path="config" element={<AdminConfigCmsPage />} />
          <Route path="audit" element={<AdminAuditSystemPage />} />
          <Route path="settings" element={<AdminSettingsPage />} />
        </Route>
      </Route>

      {/* 404 Fallback */}
      <Route path="/404" element={<NotFoundPage />} />
      <Route path="*" element={<Navigate to="/404" replace />} />
    </Routes>
  </Suspense>
);
