import { t } from '../lib/i18n';

/**
 * Full-page states used by the storefront gate (backlog 31).
 *
 * These screens never show store information: when the database read fails we
 * cannot know the store's name, so the page stays brand-neutral and asks the
 * visitor to reload. That is the "no fallback" rule.
 */

function Screen({ icon, title, body, children }) {
  return (
    <div
      dir="rtl"
      role="alert"
      className="flex min-h-screen items-center justify-center bg-gray-50 p-6 text-center"
    >
      <div className="w-full max-w-md rounded-2xl border border-line bg-white p-8 shadow-card">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-rose-50 text-danger">
          {icon}
        </span>
        <h1 className="mt-5 text-xl font-bold text-ink">{title}</h1>
        <p className="mt-2 text-sm leading-7 text-soft">{body}</p>
        {children}
      </div>
    </div>
  );
}

const AlertIcon = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    width={30}
    height={30}
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M12 9v4" />
    <path d="M12 17h.01" />
    <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
  </svg>
);

const reloadButton =
  'mt-6 inline-flex items-center justify-center rounded-md bg-brand px-6 py-3 text-sm font-bold text-white transition hover:bg-brand-dark';

export function StoreDataError({ onReload }) {
  return (
    <Screen icon={<AlertIcon />} title={t('store.loadErrorTitle')} body={t('store.loadErrorBody')}>
      <button type="button" onClick={onReload || (() => window.location.reload())} className={reloadButton}>
        {t('store.reload')}
      </button>
    </Screen>
  );
}

export function StoreNotConfigured() {
  return (
    <Screen icon={<AlertIcon />} title={t('store.notConfiguredTitle')} body={t('store.notConfiguredBody')}>
      <a
        href="/admin/settings"
        className="mt-6 inline-flex items-center justify-center rounded-md border border-line px-6 py-3 text-sm font-bold text-ink transition hover:bg-gray-50"
      >
        لوحة التحكم ← الإعدادات
      </a>
    </Screen>
  );
}

export function StoreBootScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <div className="text-center">
        <span className="mx-auto block size-10 animate-spin rounded-full border-4 border-brand/20 border-t-brand" />
        <p className="mt-3 text-sm text-soft">جارٍ التحميل…</p>
      </div>
    </div>
  );
}

/** Compact error used inside admin screens (which must stay reachable). */
export function InlineDataError({ onRetry }) {
  return (
    <div role="alert" className="rounded-md border border-danger/30 bg-rose-50 px-4 py-3 text-sm text-danger">
      <p className="font-bold">{t('store.loadErrorTitle')}</p>
      <p className="mt-1 leading-6 text-danger/90">{t('store.loadErrorBody')}</p>
      <button
        type="button"
        onClick={onRetry || (() => window.location.reload())}
        className="mt-2 rounded-md bg-danger px-3 py-1.5 text-xs font-bold text-white"
      >
        {t('store.reload')}
      </button>
    </div>
  );
}
