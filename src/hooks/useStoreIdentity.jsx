import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getStorefrontContent } from '../lib/storefrontContent';
import { DEFAULT_BOOKS_PER_ROW, getBooksPerRow, getSiteContacts } from '../lib/siteSettings';
import { IDENTITY_SHAPE, identityDisplayName, isIdentityConfigured } from '../lib/identity';
import { setWhatsAppStoreName } from '../lib/whatsapp';

/**
 * Single boot-time read of everything the storefront needs from the database
 * (backlog 31): storefront sections (including the `brand` identity row), the
 * public contact numbers and the grid setting.
 *
 * The contract is explicit — there is no fallback:
 *   loading → ready | error
 * A failed read sets `status: 'error'`; the UI must show a reload screen.
 */
const StoreIdentityContext = createContext(null);

const INITIAL = {
  status: 'loading',
  sections: null,
  identity: null,
  contacts: { phone: '', whatsapp: '' },
  booksPerRow: DEFAULT_BOOKS_PER_ROW,
  error: null,
};

/** Used when a component renders outside the provider (isolated tests). */
const DETACHED = {
  ...INITIAL,
  displayName: '',
  hasContact: false,
  configured: false,
  reload: () => {},
};

export function StoreIdentityProvider({ children }) {
  const [state, setState] = useState(INITIAL);
  const alive = useRef(true);

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, status: 'loading', error: null }));
    try {
      // Start all three reads together, but publish the storefront sections as
      // soon as they arrive. The hero is the LCP element and only needs these
      // sections; waiting for contacts and the grid setting used to put it
      // behind the slowest direct Supabase read.
      const sectionsPromise = getStorefrontContent();
      const contactsPromise = getSiteContacts();
      const gridPromise = getBooksPerRow();

      const sections = await sectionsPromise;
      if (!alive.current) return;
      const identity = { ...IDENTITY_SHAPE, ...(sections?.brand?.content || {}) };
      setWhatsAppStoreName(String(identity.site_name || '').trim() || identityDisplayName(identity));
      setState({
        status: 'ready',
        sections,
        identity,
        contacts: INITIAL.contacts,
        booksPerRow: INITIAL.booksPerRow,
        error: null,
      });

      const [contacts, booksPerRow] = await Promise.all([contactsPromise, gridPromise]);
      if (!alive.current) return;
      setState((prev) => ({ ...prev, contacts, booksPerRow }));
    } catch (error) {
      if (!alive.current) return;
      setState({ ...INITIAL, status: 'error', error });
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  const value = useMemo(() => {
    const identity = state.identity;
    const hasContact = Boolean(state.contacts?.phone || state.contacts?.whatsapp);
    return {
      ...state,
      displayName: identity ? identityDisplayName(identity) : '',
      hasContact,
      configured: identity ? isIdentityConfigured(identity, { hasContact }) : false,
      reload: load,
    };
  }, [state, load]);

  return <StoreIdentityContext.Provider value={value}>{children}</StoreIdentityContext.Provider>;
}

export function useStoreIdentity() {
  return useContext(StoreIdentityContext) || DETACHED;
}

/** For components that may render outside the provider (tests, head helpers). */
export function useOptionalStoreIdentity() {
  return useContext(StoreIdentityContext);
}
