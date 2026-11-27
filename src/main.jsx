import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { ToastProvider } from './components/Toast';
import { CartProvider } from './context/CartContext';
import { AuthProvider } from './context/AuthContext';
import NetworkGuard from './components/NetworkGuard';
import { StoreIdentityProvider } from './hooks/useStoreIdentity';
import { getBooks, getBundles, getCategories } from './lib/api';

// The storefront used to ship a Workbox service worker. It is gone now, but a
// browser that installed it can keep serving the old precached app shell.
// Remove any registration and its caches so the live build is always used.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => registrations.forEach((registration) => registration.unregister()))
    .catch(() => {});
}
if (typeof caches !== 'undefined') {
  caches
    .keys()
    .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
    .catch(() => {});
}

// Start the catalogue reads in parallel with the identity provider instead of
// waiting for the route chunk to mount. `lib/api` coalesces in-flight reads, so
// the page's own hooks reuse these requests rather than issuing duplicates.
if (typeof window !== 'undefined') {
  const path = window.location.pathname;
  const storefront =
    path === '/' ||
    path.startsWith('/catalog') ||
    path.startsWith('/packs') ||
    path.startsWith('/book/') ||
    path.startsWith('/pack/');
  if (storefront) Promise.allSettled([getBooks(), getBundles(), getCategories()]);
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <NetworkGuard>
      <StoreIdentityProvider>
        <ToastProvider>
          <AuthProvider>
            <CartProvider>
              <App />
            </CartProvider>
          </AuthProvider>
        </ToastProvider>
      </StoreIdentityProvider>
    </NetworkGuard>
  </React.StrictMode>
);
