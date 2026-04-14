import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { getRole, isAuthed } from "./app/auth";
import PublicLayout from "./layouts/PublicLayout";
import AuthLayout from "./layouts/AuthLayout";
import DashboardLayout from "./layouts/DashboardLayout";
import HomePage from "./pages/public/HomePage";
import AboutPage from "./pages/public/AboutPage";
import ServicesPage from "./pages/public/ServicesPage";
import ServiceDetailPage from "./pages/public/ServiceDetailPage";
import PricingPage from "./pages/public/PricingPage";
import ContactPage from "./pages/public/ContactPage";
import FaqPage from "./pages/public/FaqPage";
import PoliciesPage from "./pages/public/PoliciesPage";
import PartnerProgramPage from "./pages/public/PartnerProgramPage";
import BlogPage from "./pages/public/BlogPage";
import LoginPage from "./pages/auth/LoginPage";
import RegisterPage from "./pages/auth/RegisterPage";
import ForgotPasswordPage from "./pages/auth/ForgotPasswordPage";
import CustomerDashboard from "./pages/customer/CustomerDashboard";
import CustomerBookingsPage from "./pages/customer/CustomerBookingsPage";
import CustomerProfilePage from "./pages/customer/CustomerProfilePage";
import NotificationsPage from "./pages/customer/NotificationsPage";
import CustomerPaymentsPage from "./pages/customer/CustomerPaymentsPage";
import CustomerSupportPage from "./pages/customer/CustomerSupportPage";
import CustomerMessagesPage from "./pages/customer/CustomerMessagesPage";
import ProviderDashboard from "./pages/provider/ProviderDashboard";
import ProviderServicesPage from "./pages/provider/ProviderServicesPage";
import ProviderBookingsPage from "./pages/provider/ProviderBookingsPage";
import ProviderStaffPage from "./pages/provider/ProviderStaffPage";
import ProviderResourcesPage from "./pages/provider/ProviderResourcesPage";
import ProviderSchedulesPage from "./pages/provider/ProviderSchedulesPage";
import ProviderProfilePage from "./pages/provider/ProviderProfilePage";
import ProviderPromotionsPage from "./pages/provider/ProviderPromotionsPage";
import ProviderCustomersPage from "./pages/provider/ProviderCustomersPage";
import ProviderReportsPage from "./pages/provider/ProviderReportsPage";
import ProviderFinancePage from "./pages/provider/ProviderFinancePage";
import ProviderNotificationsPage from "./pages/provider/ProviderNotificationsPage";
import ProviderLeaveRequestsPage from "./pages/provider/ProviderLeaveRequestsPage";
import ProviderMessagesPage from "./pages/provider/ProviderMessagesPage";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminApplicationsPage from "./pages/admin/AdminApplicationsPage";
import AdminLeadsPage from "./pages/admin/AdminLeadsPage";
import AdminBusinessesPage from "./pages/admin/AdminBusinessesPage";
import AdminCustomersPage from "./pages/admin/AdminCustomersPage";
import AdminBookingsPage from "./pages/admin/AdminBookingsPage";
import AdminReportsPage from "./pages/admin/AdminReportsPage";
import AdminSettingsPage from "./pages/admin/AdminSettingsPage";
import AdminTestingPage from "./pages/admin/AdminTestingPage";
import AdminSecurityPage from "./pages/admin/AdminSecurityPage";
import AdminCalendarPage from "./pages/admin/AdminCalendarPage";
import AdminPromotionsPage from "./pages/admin/AdminPromotionsPage";
import AdminUsersPage from "./pages/admin/AdminUsersPage";
import AdminFinancePage from "./pages/admin/AdminFinancePage";
import AdminSupportPage from "./pages/admin/AdminSupportPage";
import AdminContentPage from "./pages/admin/AdminContentPage";
import AdminAnnouncementsPage from "./pages/admin/AdminAnnouncementsPage";
import AdminMessagesPage from "./pages/admin/AdminMessagesPage";
import StaffDashboard from "./pages/staff/StaffDashboard";
import StaffBookingsPage from "./pages/staff/StaffBookingsPage";
import StaffSchedulesPage from "./pages/staff/StaffSchedulesPage";
import StaffProfilePage from "./pages/staff/StaffProfilePage";
import StaffAttendancePage from "./pages/staff/StaffAttendancePage";
import StaffNotificationsPage from "./pages/staff/StaffNotificationsPage";
import StaffMessagesPage from "./pages/staff/StaffMessagesPage";


function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [pathname, hash]);

  return null;
}

function defaultPathByRole(role) {
  if (role === "ADMIN") return "/admin";
  if (role === "PARTNER") return "/provider";
  if (role === "STAFF") return "/staff";
  return "/customer";
}

function Protected({ children, roles }) {
  if (!isAuthed()) return <Navigate to="/login" replace />;
  const role = getRole();
  if (roles && !roles.includes(role)) {
    return <Navigate to={defaultPathByRole(role)} replace />;
  }
  return children;
}

function RootRedirect() {
  if (!isAuthed()) return <Navigate to="/" replace />;
  return <Navigate to={defaultPathByRole(getRole())} replace />;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/services" element={<ServicesPage />} />
        <Route path="/services/:slug" element={<ServiceDetailPage />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/faq" element={<FaqPage />} />
        <Route path="/policies" element={<PoliciesPage />} />
        <Route path="/partner-program" element={<PartnerProgramPage />} />
        <Route path="/blog" element={<BlogPage />} />
      </Route>

      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>

      <Route path="/customer" element={<Protected roles={["CUSTOMER"]}><DashboardLayout mode="customer" /></Protected>}>
        <Route index element={<CustomerDashboard />} />
        <Route path="bookings" element={<CustomerBookingsPage />} />
        <Route path="payments" element={<CustomerPaymentsPage />} />
        <Route path="support" element={<CustomerSupportPage />} />
        <Route path="messages" element={<CustomerMessagesPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="profile" element={<CustomerProfilePage />} />
      </Route>

      <Route path="/provider" element={<Protected roles={["PARTNER"]}><DashboardLayout mode="provider" /></Protected>}>
        <Route index element={<ProviderDashboard />} />
        <Route path="services" element={<ProviderServicesPage />} />
        <Route path="bookings" element={<ProviderBookingsPage />} />
        <Route path="customers" element={<ProviderCustomersPage />} />
        <Route path="reports" element={<ProviderReportsPage />} />
        <Route path="finance" element={<ProviderFinancePage />} />
        <Route path="notifications" element={<ProviderNotificationsPage />} />
        <Route path="messages" element={<ProviderMessagesPage />} />
        <Route path="staff" element={<ProviderStaffPage />} />
        <Route path="resources" element={<ProviderResourcesPage />} />
        <Route path="schedules" element={<ProviderSchedulesPage />} />
        <Route path="leave-requests" element={<ProviderLeaveRequestsPage />} />
        <Route path="promotions" element={<ProviderPromotionsPage />} />
        <Route path="profile" element={<ProviderProfilePage />} />
      </Route>

      <Route path="/staff" element={<Protected roles={["STAFF"]}><DashboardLayout mode="staff" /></Protected>}>
        <Route index element={<StaffDashboard />} />
        <Route path="bookings" element={<StaffBookingsPage />} />
        <Route path="attendance" element={<StaffAttendancePage />} />
        <Route path="notifications" element={<StaffNotificationsPage />} />
        <Route path="messages" element={<StaffMessagesPage />} />
        <Route path="schedules" element={<StaffSchedulesPage />} />
        <Route path="profile" element={<StaffProfilePage />} />
      </Route>

      <Route path="/admin" element={<Protected roles={["ADMIN"]}><DashboardLayout mode="admin" /></Protected>}>
        <Route index element={<AdminDashboard />} />
        <Route path="calendar" element={<AdminCalendarPage />} />
        <Route path="applications" element={<AdminApplicationsPage />} />
        <Route path="leads" element={<AdminLeadsPage />} />
        <Route path="businesses" element={<AdminBusinessesPage />} />
        <Route path="customers" element={<AdminCustomersPage />} />
        <Route path="users" element={<AdminUsersPage />} />
        <Route path="bookings" element={<AdminBookingsPage />} />
        <Route path="promotions" element={<AdminPromotionsPage />} />
        <Route path="reports" element={<AdminReportsPage />} />
        <Route path="finance" element={<AdminFinancePage />} />
        <Route path="support" element={<AdminSupportPage />} />
        <Route path="messages" element={<AdminMessagesPage />} />
        <Route path="content" element={<AdminContentPage />} />
        <Route path="announcements" element={<AdminAnnouncementsPage />} />
        <Route path="testing" element={<AdminTestingPage />} />
        <Route path="security" element={<AdminSecurityPage />} />
        <Route path="settings" element={<AdminSettingsPage />} />
      </Route>

      <Route path="/app" element={<RootRedirect />} />
      <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
