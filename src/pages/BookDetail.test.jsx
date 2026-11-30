import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const baseBook = {
  id: 'b1',
  title_ar: 'كتاب اختبار',
  author_ar: 'مؤلف',
  publisher_ar: 'ناشر',
  category: 'الفقه',
  categories: ['الفقه'],
  price: 50,
  size_ar: '17×24',
  cover_image: 'https://example.com/covers/a.jpg',
  stock_qty: 3,
  is_active: true,
  description_ar: 'وصف الكتاب',
};

const state = { book: { ...baseBook } };

vi.mock('../hooks/useCatalog', () => ({
  useBook: () => ({ book: state.book, loading: false, error: '' }),
  useWorkEditions: () => ({ editions: [] }),
  useWorkEditionCounts: () => ({}),
}));
vi.mock('../hooks/useHead', () => ({ useHead: vi.fn() }));
vi.mock('../hooks/useStorefrontContent', () => ({
  useStorefrontContent: () => ({ product_page: { content: {}, visible: true } }),
}));
vi.mock('../hooks/useBooksPerRow', () => ({ useBooksPerRow: () => 4 }));
vi.mock('../lib/api', () => ({
  getBookPageSettings: vi.fn(async () => ({ showQtyDefault: 'hide', hiddenSpecs: [] })),
  getRelatedBooks: vi.fn(async () => []),
}));
vi.mock('../context/CartContext', () => ({ useCart: () => ({ add: vi.fn() }) }));
vi.mock('../components/Toast', () => ({ useToast: () => ({ show: vi.fn() }) }));

const { default: BookDetail } = await import('./BookDetail');

const renderBook = () =>
  render(
    <MemoryRouter initialEntries={['/book/b1']}>
      <BookDetail />
    </MemoryRouter>
  );

beforeEach(() => {
  state.book = { ...baseBook };
});
afterEach(cleanup);

describe('BookDetail edition specs card', () => {
  it('shows «بيانات الطبعة» by default', async () => {
    renderBook();
    expect(await screen.findByText('بيانات الطبعة')).toBeTruthy();
    expect(screen.getByText('المقاس')).toBeTruthy();
  });

  it('links the author and publisher to their hub pages', async () => {
    renderBook();
    const authorLinks = await screen.findAllByRole('link', { name: 'مؤلف' });
    expect(authorLinks.length).toBeGreaterThanOrEqual(1);
    for (const link of authorLinks) {
      expect(link.getAttribute('href')).toBe(`/author/${encodeURIComponent('مؤلف')}`);
    }
    const publisherLinks = screen.getAllByRole('link', { name: 'ناشر' });
    expect(publisherLinks.length).toBeGreaterThanOrEqual(1);
    for (const link of publisherLinks) {
      expect(link.getAttribute('href')).toBe(`/publisher/${encodeURIComponent('ناشر')}`);
    }
  });

  it('hides the whole specs card when hide_specs is on', async () => {
    state.book = { ...baseBook, hide_specs: true };
    renderBook();
    // Title and details still render — only the specs card is gone.
    expect(await screen.findByText('كتاب اختبار')).toBeTruthy();
    expect(screen.queryByText('بيانات الطبعة')).toBeNull();
  });
});
