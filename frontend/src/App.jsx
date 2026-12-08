import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeLangProvider } from './context/ThemeLangContext';
import { ToastProvider } from './context/ToastContext';
import ProtectedRoute from './routes/ProtectedRoute';
import PublicLayout from './layouts/PublicLayout';
import DashboardLayout from './layouts/DashboardLayout';

import { ArtisanAttendancePage, ArtisanDashboardPage, ArtisanEarningsPaymentsPage, ArtisanProfilePage, ArtisanQualityUploadPage, ArtisanTasksProductionPage, ArtisanVoiceAssistantPage } from './pages/artisan/ArtisanPages';

const LandingPage = lazy(() => import('./pages/public/LandingPage'));
const LoginPage = lazy(() => import('./pages/public/AuthPages').then((module) => ({ default: module.LoginPage })));
const RegisterPage = lazy(() => import('./pages/public/AuthPages').then((module) => ({ default: module.RegisterPage })));
const VerifyPassportPage = lazy(() => import('./pages/public/VerifyPassportPage'));

const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const UsersAdminPage = lazy(() => import('./pages/admin/UsersAdminPage'));
const ProductsAdminPage = lazy(() => import('./pages/admin/ProductsAdminPage'));
const ClustersAdminPage = lazy(() => import('./pages/admin/OrdersCustomersPage').then((module) => ({ default: module.ClustersAdminPage })));
const CustomersPage = lazy(() => import('./pages/admin/OrdersCustomersPage').then((module) => ({ default: module.CustomersPage })));
const OrdersPage = lazy(() => import('./pages/admin/OrdersCustomersPage').then((module) => ({ default: module.OrdersPage })));
const InventoryPage = lazy(() => import('./pages/admin/InventoryProcurementPage').then((module) => ({ default: module.InventoryPage })));
const ProcurementPage = lazy(() => import('./pages/admin/InventoryProcurementPage').then((module) => ({ default: module.ProcurementPage })));
const SuppliersAdminPage = lazy(() => import('./pages/admin/InventoryProcurementPage').then((module) => ({ default: module.SuppliersAdminPage })));
const KanbanBoardPage = lazy(() => import('./pages/admin/ProductionKanbanPage').then((module) => ({ default: module.KanbanBoardPage })));
const ProductionPlanningPage = lazy(() => import('./pages/admin/ProductionKanbanPage').then((module) => ({ default: module.ProductionPlanningPage })));
const ArtisansAdminPage = lazy(() => import('./pages/admin/QualityAttendancePaymentsPage').then((module) => ({ default: module.ArtisansAdminPage })));
const AttendanceAdminPage = lazy(() => import('./pages/admin/QualityAttendancePaymentsPage').then((module) => ({ default: module.AttendanceAdminPage })));
const PaymentsAdminPage = lazy(() => import('./pages/admin/QualityAttendancePaymentsPage').then((module) => ({ default: module.PaymentsAdminPage })));
const QualityInspectionAdminPage = lazy(() => import('./pages/admin/QualityAttendancePaymentsPage').then((module) => ({ default: module.QualityInspectionAdminPage })));
const AgentControlCentrePage = lazy(() => import('./pages/admin/InnovationPages').then((module) => ({ default: module.AgentControlCentrePage })));
const CollaborationPage = lazy(() => import('./pages/admin/InnovationPages').then((module) => ({ default: module.CollaborationPage })));
const DigitalTwinPage = lazy(() => import('./pages/admin/InnovationPages').then((module) => ({ default: module.DigitalTwinPage })));
const ProfitSimulatorPage = lazy(() => import('./pages/admin/InnovationPages').then((module) => ({ default: module.ProfitSimulatorPage })));
const WasteToWealthPage = lazy(() => import('./pages/admin/InnovationPages').then((module) => ({ default: module.WasteToWealthPage })));
const AdminPassportsPage = lazy(() => import('./pages/admin/AdminPassportsReportsSettings').then((module) => ({ default: module.AdminPassportsPage })));
const NotificationsPage = lazy(() => import('./pages/admin/AdminPassportsReportsSettings').then((module) => ({ default: module.NotificationsPage })));
const ReportsPage = lazy(() => import('./pages/admin/AdminPassportsReportsSettings').then((module) => ({ default: module.ReportsPage })));
const SettingsPage = lazy(() => import('./pages/admin/AdminPassportsReportsSettings').then((module) => ({ default: module.SettingsPage })));

const CrisisSimulatorPage = lazy(() => import('./pages/innovations/PriorityOnePages').then((module) => ({ default: module.CrisisSimulatorPage })));
const DecisionLedgerPage = lazy(() => import('./pages/innovations/PriorityOnePages').then((module) => ({ default: module.DecisionLedgerPage })));
const SelfHealingCentrePage = lazy(() => import('./pages/innovations/PriorityOnePages').then((module) => ({ default: module.SelfHealingCentrePage })));
const SwarmNetworkPage = lazy(() => import('./pages/innovations/PriorityOnePages').then((module) => ({ default: module.SwarmNetworkPage })));
const CircularMarketplacePage = lazy(() => import('./pages/innovations/PriorityTwoThreePages').then((module) => ({ default: module.CircularMarketplacePage })));
const ImpactIntelligencePage = lazy(() => import('./pages/innovations/PriorityTwoThreePages').then((module) => ({ default: module.ImpactIntelligencePage })));
const LivelihoodProtectionPage = lazy(() => import('./pages/innovations/PriorityTwoThreePages').then((module) => ({ default: module.LivelihoodProtectionPage })));
const OrderNegotiationPage = lazy(() => import('./pages/innovations/PriorityTwoThreePages').then((module) => ({ default: module.OrderNegotiationPage })));
const RiskRadarPage = lazy(() => import('./pages/innovations/PriorityTwoThreePages').then((module) => ({ default: module.RiskRadarPage })));
const RuralSkillGraphPage = lazy(() => import('./pages/innovations/PriorityTwoThreePages').then((module) => ({ default: module.RuralSkillGraphPage })));
const ActionCentrePage = lazy(() => import('./pages/admin/ActionCentrePage'));


const CustomerCataloguePage = lazy(() => import('./pages/customer/CustomerPages').then((module) => ({ default: module.CustomerCataloguePage })));
const CustomerDashboardPage = lazy(() => import('./pages/customer/CustomerPages').then((module) => ({ default: module.CustomerDashboardPage })));
const CustomerInvoicesPage = lazy(() => import('./pages/customer/CustomerPages').then((module) => ({ default: module.CustomerInvoicesPage })));
const CustomerOrdersTrackingPage = lazy(() => import('./pages/customer/CustomerPages').then((module) => ({ default: module.CustomerOrdersTrackingPage })));
const CustomerPlaceOrderPage = lazy(() => import('./pages/customer/CustomerPages').then((module) => ({ default: module.CustomerPlaceOrderPage })));

const SupplierCataloguePage = lazy(() => import('./pages/supplier/SupplierPages').then((module) => ({ default: module.SupplierCataloguePage })));
const SupplierDashboardPage = lazy(() => import('./pages/supplier/SupplierPages').then((module) => ({ default: module.SupplierDashboardPage })));
const SupplierRequestsDeliveriesPage = lazy(() => import('./pages/supplier/SupplierPages').then((module) => ({ default: module.SupplierRequestsDeliveriesPage })));

export default function App() {
  return (
    <ThemeLangProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Suspense fallback={<p role="status" className="mx-auto max-w-6xl px-5 py-8 text-sm">Loading page...</p>}>
            <Routes>
              {/* Public Routes */}
              <Route element={<PublicLayout />}>
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/verify" element={<VerifyPassportPage />} />
                <Route path="/verify/:passportId" element={<VerifyPassportPage />} />
              </Route>

              {/* Super Admin & Cluster Admin Routes */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={['super_admin', 'cluster_admin']}>
                    <DashboardLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<AdminDashboard />} />
                <Route path="action-centre" element={<ActionCentrePage />} />
                <Route path="self-healing" element={<SelfHealingCentrePage />} />
                <Route path="swarm-network" element={<SwarmNetworkPage />} />
                <Route path="crisis-simulator" element={<CrisisSimulatorPage />} />
                <Route path="decision-ledger" element={<DecisionLedgerPage />} />
                <Route path="livelihood" element={<LivelihoodProtectionPage />} />
                <Route path="skill-graph" element={<RuralSkillGraphPage />} />
                <Route path="circular-marketplace" element={<CircularMarketplacePage />} />
                <Route path="risk-radar" element={<RiskRadarPage />} />
                <Route path="quotations" element={<OrderNegotiationPage />} />
                <Route path="negotiation" element={<OrderNegotiationPage />} />
                <Route path="impact" element={<ImpactIntelligencePage />} />
                <Route path="users" element={<ProtectedRoute allowedRoles={['super_admin']}><UsersAdminPage /></ProtectedRoute>} />
                <Route path="clusters" element={<ClustersAdminPage />} />
                <Route path="products" element={<ProductsAdminPage />} />
                <Route path="orders" element={<OrdersPage />} />
                <Route path="customers" element={<CustomersPage />} />
                <Route path="inventory" element={<InventoryPage />} />
                <Route path="procurement" element={<ProcurementPage />} />
                <Route path="suppliers" element={<SuppliersAdminPage />} />
                <Route path="production" element={<ProductionPlanningPage />} />
                <Route path="kanban" element={<KanbanBoardPage />} />
                <Route path="quality" element={<QualityInspectionAdminPage />} />
                <Route path="artisans" element={<ArtisansAdminPage />} />
                <Route path="attendance" element={<AttendanceAdminPage />} />
                <Route path="payments" element={<PaymentsAdminPage />} />
                <Route path="profit-simulator" element={<ProfitSimulatorPage />} />
                <Route path="collaboration" element={<CollaborationPage />} />
                <Route path="waste" element={<WasteToWealthPage />} />
                <Route path="digital-twin" element={<DigitalTwinPage />} />
                <Route path="agents" element={<AgentControlCentrePage />} />
                <Route path="passports" element={<AdminPassportsPage />} />
                <Route path="reports" element={<ReportsPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>

              {/* Artisan Routes */}
              <Route
                path="/artisan"
                element={
                  <ProtectedRoute allowedRoles={['artisan']}>
                    <DashboardLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<ArtisanDashboardPage />} />
                <Route path="prosperity" element={<LivelihoodProtectionPage />} />
                <Route path="tasks" element={<ArtisanTasksProductionPage />} />
                <Route path="attendance" element={<ArtisanAttendancePage />} />
                <Route path="production" element={<ArtisanTasksProductionPage />} />
                <Route path="quality" element={<ArtisanQualityUploadPage />} />
                <Route path="earnings" element={<ArtisanEarningsPaymentsPage />} />
                <Route path="payments" element={<ArtisanEarningsPaymentsPage />} />
                <Route path="voice" element={<ArtisanVoiceAssistantPage />} />
                <Route path="profile" element={<ArtisanProfilePage />} />
              </Route>

              {/* Customer Routes */}
              <Route
                path="/customer"
                element={
                  <ProtectedRoute allowedRoles={['customer']}>
                    <DashboardLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<CustomerDashboardPage />} />
                <Route path="catalogue" element={<CustomerCataloguePage />} />
                <Route path="place-order" element={<CustomerPlaceOrderPage />} />
                <Route path="tracking" element={<CustomerOrdersTrackingPage />} />
                <Route path="history" element={<CustomerOrdersTrackingPage />} />
                <Route path="invoices" element={<CustomerInvoicesPage />} />
                <Route path="verify" element={<VerifyPassportPage />} />
                <Route path="feedback" element={<CustomerOrdersTrackingPage />} />
              </Route>

              {/* Supplier Routes */}
              <Route
                path="/supplier"
                element={
                  <ProtectedRoute allowedRoles={['supplier']}>
                    <DashboardLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<SupplierDashboardPage />} />
                <Route path="catalogue" element={<SupplierCataloguePage />} />
                <Route path="requests" element={<SupplierRequestsDeliveriesPage />} />
                <Route path="quotations" element={<SupplierRequestsDeliveriesPage />} />
                <Route path="deliveries" element={<SupplierRequestsDeliveriesPage />} />
                <Route path="payments" element={<ArtisanEarningsPaymentsPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            </Suspense>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeLangProvider>
  );
}
