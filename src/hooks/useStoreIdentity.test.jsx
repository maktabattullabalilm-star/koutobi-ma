import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { StoreIdentityProvider, useStoreIdentity } from './useStoreIdentity';

const { mocks } = vi.hoisted(() => ({
  mocks: {
    content: vi.fn(),
    contacts: vi.fn(),
    booksPerRow: vi.fn(),
    setName: vi.fn(),
  },
}));

vi.mock('../lib/storefrontContent', () => ({ getStorefrontContent: mocks.content }));
vi.mock('../lib/siteSettings', () => ({
  DEFAULT_BOOKS_PER_ROW: 4,
  getSiteContacts: mocks.contacts,
  getBooksPerRow: mocks.booksPerRow,
}));
vi.mock('../lib/whatsapp', () => ({ setWhatsAppStoreName: mocks.setName }));

function Probe() {
  const store = useStoreIdentity();
  return (
    <div>
      <span data-testid="status">{store.status}</span>
      <span data-testid="name">{store.displayName}</span>
      <span data-testid="configured">{String(store.configured)}</span>
      <span data-testid="books">{store.booksPerRow}</span>
      <span data-testid="error">{store.error?.message || ''}</span>
      <button type="button" onClick={store.reload}>
        reload
      </button>
    </div>
  );
}

const renderProvider = () =>
  render(
    <StoreIdentityProvider>
      <Probe />
    </StoreIdentityProvider>
  );

beforeEach(() => {
  mocks.content.mockReset();
  mocks.contacts.mockReset();
  mocks.booksPerRow.mockReset();
  mocks.setName.mockReset();
  mocks.contacts.mockResolvedValue({ phone: '0612345678', whatsapp: '0612345678' });
  mocks.booksPerRow.mockResolvedValue(6);
});
afterEach(cleanup);

describe('StoreIdentityProvider (backlog 31)', () => {
  it('boots the storefront from the database identity', async () => {
    mocks.content.mockResolvedValue({
      brand: {
        visible: true,
        content: {
          site_name: 'مكتبة النور',
          logo_name: 'مكتبة',
          logo_suffix: 'النور',
          meta_description: 'كتب عربية وإسلامية.',
          contact_email: '',
        },
      },
    });

    renderProvider();

    expect(await screen.findByText('ready')).toBeTruthy();
    expect(screen.getByTestId('name').textContent).toBe('مكتبة النور');
    expect(screen.getByTestId('configured').textContent).toBe('true');
    expect(screen.getByTestId('books').textContent).toBe('6');
    expect(mocks.setName).toHaveBeenCalledWith('مكتبة النور');
  });

  it('has no fallback: a failed read is an explicit error state', async () => {
    mocks.content.mockRejectedValue(new Error('تعذّر تحميل المحتوى'));

    renderProvider();

    expect(await screen.findByText('error')).toBeTruthy();
    expect(screen.getByTestId('error').textContent).toBe('تعذّر تحميل المحتوى');
    expect(screen.getByTestId('name').textContent).toBe('');
    expect(screen.getByTestId('configured').textContent).toBe('false');
    expect(mocks.setName).not.toHaveBeenCalled();
  });

  it('publishes storefront sections before the slower settings resolve', async () => {
    let releaseContacts;
    let releaseGrid;
    mocks.content.mockResolvedValue({
      brand: { visible: true, content: { site_name: 'مكتبة النور' } },
    });
    mocks.contacts.mockReturnValue(
      new Promise((resolve) => {
        releaseContacts = resolve;
      })
    );
    mocks.booksPerRow.mockReturnValue(
      new Promise((resolve) => {
        releaseGrid = resolve;
      })
    );

    renderProvider();

    // The hero (LCP element) only waits for storefront content, not contacts.
    expect(await screen.findByText('ready')).toBeTruthy();
    expect(screen.getByTestId('books').textContent).toBe('4');
    releaseContacts({ phone: '0612345678', whatsapp: '0612345678' });
    releaseGrid(6);
    await waitFor(() => expect(screen.getByTestId('books').textContent).toBe('6'));
  });

  it('treats a store without identity as not configured', async () => {
    mocks.content.mockResolvedValue({});

    renderProvider();

    expect(await screen.findByText('ready')).toBeTruthy();
    expect(screen.getByTestId('configured').textContent).toBe('false');
    expect(mocks.setName).toHaveBeenCalledWith('');
  });
});
