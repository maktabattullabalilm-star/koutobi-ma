import { Link } from 'react-router-dom';
import { useStoreIdentity } from '../hooks/useStoreIdentity';

/**
 * Store wordmark. Renders only when the database has a brand name or logo —
 * there is no bundled store identity to fall back to.
 */
export default function StoreBrand({ compact = false, onClick }) {
  const brand = useStoreIdentity().identity;
  const name = String(brand?.logo_name || '').trim();
  const suffix = String(brand?.logo_suffix || '').trim();
  const fallbackName = String(brand?.site_name || '').trim();
  const mark = String(brand?.logo_mark || '').trim() || name.charAt(0) || fallbackName.charAt(0);

  if (!brand?.logo_url && !name && !fallbackName) return null;

  return (
    <Link
      to="/"
      onClick={onClick}
      className="flex min-h-11 shrink-0 items-center gap-2"
      aria-label={[name, suffix].filter(Boolean).join(' ') || fallbackName}
    >
      {brand.logo_url ? (
        <img
          src={brand.logo_url}
          alt={name || fallbackName}
          className={`${compact ? 'h-9 w-9' : 'h-10 w-10'} rounded-lg object-contain`}
        />
      ) : (
        <span
          className={`${compact ? 'h-9 w-9 text-lg' : 'h-10 w-10 text-xl'} flex items-center justify-center rounded-lg bg-brand font-bold text-white`}
        >
          {mark}
        </span>
      )}
      <span className="text-xl font-bold leading-none">
        <bdi dir="auto" className="text-brand">
          {name || fallbackName}
        </bdi>
        {suffix ? ' ' : ''}
        <bdi dir="rtl" className="text-ink">
          {suffix}
        </bdi>
      </span>
    </Link>
  );
}
