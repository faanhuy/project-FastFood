import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, Outlet, useLocation, type RouteObject } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../store/authStore';
import NotFoundPage from '../pages/NotFoundPage';
import RouteErrorPage from '../pages/RouteErrorPage';
import PendingCartActionRunner from '../components/PendingCartActionRunner';
import PromoPopup from '../components/PromoPopup';
import FloatingActions from '../components/FloatingActions';
import ChatWidget from '../components/ChatWidget';
import { PageLoading } from '../components/ui';
import { useDelayedFlag } from '../hooks/useDelayedFlag';
import { useAdminRefreshStore } from '../store/useAdminRefreshStore';

// User-facing pages
const HomePage            = lazy(() => import('../pages/HomePage'));
const LoginPage           = lazy(() => import('../pages/LoginPage'));
const RegisterPage        = lazy(() => import('../pages/RegisterPage'));
const VerifyEmailPage     = lazy(() => import('../pages/VerifyEmailPage'));
const ProductListPage     = lazy(() => import('../pages/ProductListPage'));
const ProductDetailPage   = lazy(() => import('../pages/ProductDetailPage'));
const ComboDetailPage     = lazy(() => import('../pages/ComboDetailPage'));
const FlashSalePage       = lazy(() => import('../pages/FlashSalePage'));
const StoresPage          = lazy(() => import('../pages/StoresPage'));
const CartPage            = lazy(() => import('../pages/CartPage'));
const CheckoutPage        = lazy(() => import('../pages/CheckoutPage'));
const OrderHistoryPage    = lazy(() => import('../pages/OrderHistoryPage'));
const OrderDetailPage     = lazy(() => import('../pages/OrderDetailPage'));
const ReturnRequestsPage  = lazy(() => import('../pages/ReturnRequestsPage'));
const ProfilePage         = lazy(() => import('../pages/ProfilePage'));
const WishlistPage        = lazy(() => import('../pages/WishlistPage'));
const PaymentResultPage   = lazy(() => import('../pages/PaymentResultPage'));
const FAQPage             = lazy(() => import('../pages/content/FAQPage'));
const PolicyPage          = lazy(() => import('../pages/content/PolicyPage'));
const ContactPage         = lazy(() => import('../pages/content/ContactPage'));
const FeedbackPage        = lazy(() => import('../pages/FeedbackPage'));

// Admin pages (separate chunk — never loaded by regular users)
const AdminDashboardPage       = lazy(() => import('../pages/admin/AdminDashboardPage'));
const AdminProductPage         = lazy(() => import('../pages/admin/AdminProductPage'));
const AdminOrderPage           = lazy(() => import('../pages/admin/AdminOrderPage'));
const AdminDeliveryPage        = lazy(() => import('../pages/admin/AdminDeliveryPage'));
const AdminCodPage             = lazy(() => import('../pages/admin/AdminCodPage'));
const AdminCouponsPage         = lazy(() => import('../pages/admin/AdminCouponsPage'));
const AdminFlashSalesPage      = lazy(() => import('../pages/admin/AdminFlashSalesPage'));
const InventoryManagementPage  = lazy(() => import('../pages/admin/InventoryManagementPage'));
const AdminStoresPage          = lazy(() => import('../pages/admin/AdminStoresPage'));
const AdminPromotionalPricePage = lazy(() => import('../pages/admin/AdminPromotionalPricePage'));
const SizeManagementPage       = lazy(() => import('../pages/admin/SizeManagementPage'));
const AdminComboPage           = lazy(() => import('../pages/admin/AdminComboPage'));
const AdminReturnRequestsPage  = lazy(() => import('../pages/admin/AdminReturnRequestsPage'));
const AdminUsersPage           = lazy(() => import('../pages/admin/AdminUsersPage'));
const AdminCsvImportPage       = lazy(() => import('../pages/admin/AdminCsvImportPage'));
const AdminHealthPage          = lazy(() => import('../pages/admin/AdminHealthPage'));
const AdminSettingsPage        = lazy(() => import('../pages/admin/AdminSettingsPage'));
const AdminPopupPage           = lazy(() => import('../pages/admin/AdminPopupPage'));
const AdminFeedbackPage        = lazy(() => import('../pages/admin/AdminFeedbackPage'));
const AdminLoyaltySettingsPage    = lazy(() => import('../pages/admin/AdminLoyaltySettingsPage'));
const AdminCheckInProgramPage     = lazy(() => import('../pages/admin/AdminCheckInProgramPage'));
const AdminSpinProgramPage        = lazy(() => import('../pages/admin/AdminSpinProgramPage'));
const AdminMembershipProgramPage  = lazy(() => import('../pages/admin/AdminMembershipProgramPage'));
const AdminVoucherTemplatePage    = lazy(() => import('../pages/admin/AdminVoucherTemplatePage'));
const AdminSupportChatPage      = lazy(() => import('../pages/admin/AdminSupportChatPage'));

// Nút nổi Điểm danh & Vòng quay: tách chunk để khách chưa đăng nhập không tải.
const LoyaltyWidget = lazy(() =>
  import('../components/loyalty/LoyaltyWidget').then((module) => ({ default: module.LoyaltyWidget }))
);

function PageLoader() {
  const { t } = useTranslation('common');
  // Trễ ngắn để chuyển trang nhanh không bị nháy loader.
  const show = useDelayedFlag(true, 150);
  return show ? <PageLoading fullScreen label={t('loading')} /> : null;
}

function withSuspense(element: React.ReactElement) {
  return <Suspense fallback={<PageLoader />}>{element}</Suspense>;
}

// Root route rỗng chỉ để gắn errorElement cho toàn bộ cây route.
// PendingCartActionRunner nằm trong router để có useNavigate.
function RootLayout() {
  // Nút "Làm mới" của admin tăng key → remount route hiện tại (cả page component,
  // nên useEffect tải dữ liệu chạy lại). Phải đặt ở đây vì AdminLayout chỉ là con của page.
  const adminRefreshKey = useAdminRefreshStore((s) => s.refreshKey);

  return (
    <>
      <div key={adminRefreshKey} className="contents">
        <Outlet />
      </div>
      <PendingCartActionRunner />
      <PromoPopup />
      <FloatingActions />
      <ChatWidget />
      <Suspense fallback={null}>
        <LoyaltyWidget />
      </Suspense>
    </>
  );
}

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const status = useAuthStore((s) => s.status);
  const location = useLocation();
  if (status === 'loading') return <PageLoader />;
  if (status === 'guest') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  if (status === 'loading') return <PageLoader />;
  if (status === 'guest') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  if (user?.role !== 'Admin') return <Navigate to="/products" replace />;
  return <>{children}</>;
}

const routes: RouteObject[] = [
  { path: '/login',    element: withSuspense(<LoginPage />) },
  { path: '/register', element: withSuspense(<RegisterPage />) },
  { path: '/verify-email', element: withSuspense(<VerifyEmailPage />) },
  { path: '/products', element: withSuspense(<ProductListPage />) },
  { path: '/products/:slug', element: withSuspense(<ProductDetailPage />) },
  { path: '/combos/:id',     element: withSuspense(<ComboDetailPage />) },
  { path: '/flash-sales',    element: withSuspense(<FlashSalePage />) },
  { path: '/stores',         element: withSuspense(<StoresPage />) },
  {
    path: '/cart',
    element: withSuspense(
      <PrivateRoute><CartPage /></PrivateRoute>
    ),
  },
  {
    path: '/checkout',
    element: withSuspense(
      <PrivateRoute><CheckoutPage /></PrivateRoute>
    ),
  },
  {
    path: '/orders',
    element: withSuspense(
      <PrivateRoute><OrderHistoryPage /></PrivateRoute>
    ),
  },
  {
    path: '/orders/return-requests',
    element: withSuspense(
      <PrivateRoute><ReturnRequestsPage /></PrivateRoute>
    ),
  },
  {
    path: '/orders/:id',
    element: withSuspense(
      <PrivateRoute><OrderDetailPage /></PrivateRoute>
    ),
  },
  {
    path: '/admin',
    element: withSuspense(
      <AdminRoute><AdminDashboardPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/products',
    element: withSuspense(
      <AdminRoute><AdminProductPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/orders',
    element: withSuspense(
      <AdminRoute><AdminOrderPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/deliveries',
    element: withSuspense(
      <AdminRoute><AdminDeliveryPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/deliveries/cod',
    element: withSuspense(
      <AdminRoute><AdminCodPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/coupons',
    element: withSuspense(
      <AdminRoute><AdminCouponsPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/flash-sales',
    element: withSuspense(
      <AdminRoute><AdminFlashSalesPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/inventory',
    element: withSuspense(
      <AdminRoute><InventoryManagementPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/stores',
    element: withSuspense(
      <AdminRoute><AdminStoresPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/promotional-prices',
    element: withSuspense(
      <AdminRoute><AdminPromotionalPricePage /></AdminRoute>
    ),
  },
  {
    path: '/admin/sizes',
    element: withSuspense(
      <AdminRoute><SizeManagementPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/combos',
    element: withSuspense(
      <AdminRoute><AdminComboPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/return-requests',
    element: withSuspense(
      <AdminRoute><AdminReturnRequestsPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/users',
    element: withSuspense(
      <AdminRoute><AdminUsersPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/products/import',
    element: withSuspense(
      <AdminRoute><AdminCsvImportPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/health',
    element: withSuspense(
      <AdminRoute><AdminHealthPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/settings',
    element: withSuspense(
      <AdminRoute><AdminSettingsPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/popups',
    element: withSuspense(
      <AdminRoute><AdminPopupPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/feedback',
    element: withSuspense(
      <AdminRoute><AdminFeedbackPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/support-chat',
    element: withSuspense(
      <AdminRoute><AdminSupportChatPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/loyalty/settings',
    element: withSuspense(
      <AdminRoute><AdminLoyaltySettingsPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/loyalty/check-in',
    element: withSuspense(
      <AdminRoute><AdminCheckInProgramPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/loyalty/spin',
    element: withSuspense(
      <AdminRoute><AdminSpinProgramPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/loyalty/membership',
    element: withSuspense(
      <AdminRoute><AdminMembershipProgramPage /></AdminRoute>
    ),
  },
  {
    path: '/admin/loyalty/vouchers',
    element: withSuspense(
      <AdminRoute><AdminVoucherTemplatePage /></AdminRoute>
    ),
  },
  {
    path: '/profile',
    element: withSuspense(
      <PrivateRoute><ProfilePage /></PrivateRoute>
    ),
  },
  {
    path: '/wishlist',
    element: withSuspense(
      <PrivateRoute><WishlistPage /></PrivateRoute>
    ),
  },
  { path: '/payment/result', element: withSuspense(<PaymentResultPage />) },
  { path: '/faq', element: withSuspense(<FAQPage />) },
  { path: '/policies/:slug', element: withSuspense(<PolicyPage />) },
  { path: '/contact', element: withSuspense(<ContactPage />) },
  { path: '/feedback', element: withSuspense(<FeedbackPage />) },
  { path: '/', element: withSuspense(<HomePage />) },
  { path: '*', element: <NotFoundPage /> },
];

const router = createBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: <RouteErrorPage />,
    children: routes,
  },
]);

export default router;
