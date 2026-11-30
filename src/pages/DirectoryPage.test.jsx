import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const state = { books: [], profile: null };

vi.mock('../hooks/useCatalog', () => ({
  useBooks: () => ({ books: state.books, loading: false, error: '' }),
  useDirectoryProfile: () => ({ profile: state.profile }),
  useWorkEditionCounts: () => ({}),
}));
vi.mock('../hooks/useHead', () => ({ useHead: vi.fn() }));
vi.mock('../hooks/useBooksPerRow', () => ({ useBooksPerRow: () => 4 }));
vi.mock('../components/ProductCard', () => ({
  default: ({ book }) => <article data-testid="book-card">{book.title_ar}</article>,
}));

const { default: DirectoryPage } = await import('./DirectoryPage');

const renderAt = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/author/:name" element={<DirectoryPage kind="author" />} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  state.books = [
    { id: 'b1', title_ar: 'كتاب أول', author_ar: 'ابن قيم الجوزية' },
    { id: 'b2', title_ar: 'كتاب ثانٍ', author_ar: 'ابن قيم الجوزية' },
  ];
  state.profile = null;
});
afterEach(cleanup);

describe('DirectoryPage (author hub)', () => {
  it('lists every book by the author from the URL', () => {
    renderAt(`/author/${encodeURIComponent('ابن قيم الجوزية')}`);
    expect(screen.getByRole('heading', { name: 'ابن قيم الجوزية' })).toBeTruthy();
    expect(screen.getAllByTestId('book-card')).toHaveLength(2);
    expect(screen.getByText('كتاب أول')).toBeTruthy();
  });

  it('shows the editable bio when the directory has one', () => {
    state.profile = { name_ar: 'ابن قيم الجوزية', bio: 'فقيه حنبلي ومحدّث.' };
    renderAt(`/author/${encodeURIComponent('ابن قيم الجوزية')}`);
    expect(screen.getByText('فقيه حنبلي ومحدّث.')).toBeTruthy();
  });

  it('omits the bio block entirely when none is set', () => {
    renderAt(`/author/${encodeURIComponent('ابن قيم الجوزية')}`);
    expect(screen.queryByText('فقيه حنبلي ومحدّث.')).toBeNull();
  });

  it('shows an empty state when the author has no active books', () => {
    state.books = [];
    renderAt(`/author/${encodeURIComponent('مؤلف بلا كتب')}`);
    expect(screen.getByText('لا توجد كتب متاحة')).toBeTruthy();
  });
});
