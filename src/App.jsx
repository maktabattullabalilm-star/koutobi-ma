import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Outlet, Navigate, useParams } from 'react-router-dom';
import StoreLayout from './components/StoreLayout';
import ScrollToTop from './components/ScrollToTop';
import ProtectedRoute from './components/ProtectedRoute';
import ErrorBoundary from './components/ErrorBoundary';
import { Spinner } from '@/components/ui/spinner';

// Code-split by route (backlog 17): the storefront first paint never
// downloads admin code (BookForm alone was ~1/3 of the old bundle).
const Home = lazy(() => import('./pages/Home'));
const Catalog = lazy(() => import('./pages/Catalog'));
const Packs = lazy(() => import('./pages/Packs'));
const BookDetail = lazy(() => import('./pages/BookDetail'));
const AuthorPage = lazy(() => import('./pages/AuthorPage'));
const PublisherPage = lazy(() => import('./pages/PublisherPage'));
const PackDetail = lazy(() => import('./pages/PackDetail'));
const Cart = lazy(() => import('./pages/Cart'));
const Checkout = lazy(() => import('./pages/Checkout'));
const ThankYou = lazy(() => import('./pages/ThankYou'));
const NotFound = lazy(() => import('./pages/NotFound'));
const StorePage = lazy(() => import('./pages/StorePage'));
const AdminLogin = lazy(() => import('./pages/admin/AdminLogin'));
const AdminSetup = lazy(() => import('./pages/admin/AdminSetup'));
const ResetPassword = lazy(() => import('./pages/admin/ResetPassword'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const Dashboard = lazy(() => import('./pages/admin/Dashboard'));
const BooksAdmin = lazy(() => import('./pages/admin/BooksAdmin'));
const BookForm = lazy(() => import('./pages/admin/BookForm'));
const OrdersAdmin = lazy(() => import('./pages/admin/OrdersAdmin'));
const CatalogData = lazy(() => import('./pages/admin/CatalogData'));
const DirectoryAdmin = lazy(() => import('./pages/admin/DirectoryAdmin'));
const Settings = lazy(() => import('./pages/admin/Settings'));
const StorefrontContent = lazy(() => import('./pages/admin/StorefrontContent'));
const PagesAdmin = lazy(() => import('./pages/admin/PagesAdmin'));
const StockAdmin = lazy(() => import('./pages/admin/StockAdmin'));
const OffersAdmin = lazy(() => import('./pages/admin/OffersAdmin'));
const Changelog = lazy(() => import('./pages/admin/Changelog'));
const CoversAdmin = lazy(() => import('./pages/admin/CoversAdmin'));
const WorksAdmin = lazy(() => import('./pages/admin/WorksAdmin'));
const Usage = lazy(() => import('./pages/admin/Usage'));

function RouteFallback() {
  // Reserve roughly the height of the first screen while the route chunk loads;
  // a short centred spinner used to collapse the page and then push it down.
  return (
    <div className="container-x flex min-h-[26rem] flex-col items-center justify-center text-center">
      <Spinner className="size-10 text-brand" />
      <p className="mt-3 text-sm text-soft">جارٍ التحميل…</p>
    </div>
  );
}

/** Old `/:slug` links → the canonical `/pages/:slug` route (backlog 31). */
function LegacyPageRedirect() {
  const { slug } = useParams();
  return <Navigate to={`/pages/${slug}`} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route
            element={
              <ErrorBoundary>
                <StoreLayout />
              </ErrorBoundary>
            }
          >
            <Route path="/" element={<Home />} />
            <Route path="/catalog" element={<Catalog />} />
            <Route path="/packs" element={<Packs />} />
            <Route path="/book/:id" element={<BookDetail />} />
            <Route path="/author/:name" element={<AuthorPage />} />
            <Route path="/publisher/:name" element={<PublisherPage />} />
            <Route path="/pack/:id" element={<PackDetail />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/thank-you" element={<ThankYou />} />
            <Route path="/pages/:slug" element={<StorePage />} />
            <Route path=":slug" element={<LegacyPageRedirect />} />
            <Route path="*" element={<NotFound />} />
          </Route>

          <Route path="/admin" element={<Outlet />}>
            <Route index element={<AdminLogin />} />
            <Route path="setup" element={<AdminSetup />} />
            <Route path="reset-password" element={<ResetPassword />} />
            <Route
              element={
                <ProtectedRoute>
                  <AdminLayout />
                </ProtectedRoute>
              }
            >
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="books" element={<BooksAdmin />} />
              <Route path="books/new" element={<BookForm />} />
              <Route path="books/:id/edit" element={<BookForm />} />
              <Route path="orders" element={<OrdersAdmin />} />
              <Route path="catalog" element={<CatalogData />} />
              <Route path="directories" element={<DirectoryAdmin />} />
              <Route path="settings" element={<Settings />} />
              <Route path="content" element={<StorefrontContent />} />
              <Route path="reviews" element={<StorefrontContent initialSection="home_testimonials" />} />
              <Route path="pages" element={<PagesAdmin />} />
              <Route path="stock" element={<StockAdmin />} />
              <Route path="offers" element={<OffersAdmin />} />
              <Route path="covers" element={<CoversAdmin />} />
              <Route path="works" element={<WorksAdmin />} />
              <Route path="usage" element={<Usage />} />
              <Route path="cloudflare" element={<Navigate to="/admin/usage" replace />} />
              <Route path="changelog" element={<Changelog />} />
            </Route>
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
