import { Outlet } from 'react-router-dom';
import AnnouncementBar from './AnnouncementBar';
import Header from './Header';
import Footer from './Footer';
import WhatsAppFloat from './WhatsAppFloat';
import CookieConsent from './CookieConsent';
import { StoreDataError, StoreNotConfigured } from './StoreDataError';
import { useStoreIdentity } from '../hooks/useStoreIdentity';

export default function StoreLayout() {
  const { status, identity, reload, configured } = useStoreIdentity();

  if (status === 'error') return <StoreDataError onReload={reload} />;
  // Render the shell (and request the route chunk) while identity is still
  // loading — the neutral palette needs no DB data. Only block when the store
  // is confirmed unconfigured. This removes a whole round-trip from first
  // paint: previously the route JS wasn't even requested until identity came
  // back, and the LCP cover came after that page's own queries.
  if (status === 'ready' && !configured) return <StoreNotConfigured />;

  // CSS declares the neutral palette; only DB-provided colours override it.
  const theme = {};
  if (identity?.primary_color) theme['--color-brand'] = identity.primary_color;
  if (identity?.primary_dark) theme['--color-brand-dark'] = identity.primary_dark;
  if (identity?.primary_darker) theme['--color-brand-darker'] = identity.primary_darker;
  if (identity?.primary_light) theme['--color-brand-light'] = identity.primary_light;
  if (identity?.primary_pale) theme['--color-brand-pale'] = identity.primary_pale;
  return (
    <div className="flex min-h-screen flex-col" style={theme}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-[60] focus:rounded-md focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white"
      >
        تخطَّ إلى المحتوى
      </a>
      <AnnouncementBar />
      <Header />
      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        <Outlet />
      </main>
      <Footer />
      <WhatsAppFloat />
      <CookieConsent />
    </div>
  );
}
