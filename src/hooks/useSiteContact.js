import { useCallback } from 'react';
import { formatPhoneDisplay, telHref } from '../lib/siteSettings';
import { whatsappLink } from '../lib/config';
import { useOptionalStoreIdentity } from './useStoreIdentity';

/**
 * Live store contact numbers, read once by `StoreIdentityProvider`.
 * No bundled fallback: when the store has not configured a number the link
 * values are null and callers must not render them.
 */
export function useSiteContact() {
  const contacts = useOptionalStoreIdentity()?.contacts || { phone: '', whatsapp: '' };

  const waLink = useCallback((message = '') => whatsappLink(message, contacts.whatsapp), [contacts.whatsapp]);

  return {
    phone: contacts.phone || null,
    whatsapp: contacts.whatsapp || null,
    phoneDisplay: formatPhoneDisplay(contacts.phone) || null,
    phoneHref: telHref(contacts.phone),
    whatsappLink: waLink,
  };
}
