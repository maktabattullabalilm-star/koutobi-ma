import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { useState } from 'react';

const BOOKS = [
  {
    id: 'b1',
    title_ar: 'الصلاة',
    author_ar: 'ابن القيم',
    category: 'الفقه والأحكام',
    price: 60,
    cover_image: '',
  },
  {
    id: 'b2',
    title_ar: 'كتاب الصلاة',
    author_ar: 'ابن باز',
    category: 'الفقه والأحكام',
    price: 45,
    cover_image: '',
  },
  {
    id: 'b3',
    title_ar: 'أحكام الصلاة',
    author_ar: 'ابن عثيمين',
    category: 'الفقه والأحكام',
    price: 80,
    cover_image: '',
  },
  {
    id: 'b4',
    title_ar: 'الصلاة على النبي',
    author_ar: 'مؤلف رابع',
    category: 'الرقائق',
    price: 30,
    cover_image: '',
  },
  {
    id: 'b5',
    title_ar: 'الصيام',
    author_ar: 'مؤلف خامس',
    category: 'الفقه والأحكام',
    price: 25,
    cover_image: '',
  },
];

const getBookSearchIndex = vi.fn(async () => BOOKS);

vi.mock('../lib/api', () => ({
  getBookSearchIndex: (...args) => getBookSearchIndex(...args),
}));

const { default: SearchAutocomplete } = await import('./SearchAutocomplete');

function CatalogProbe() {
  const location = useLocation();
  return <div>catalog{location.search}</div>;
}

function Harness({ onNavigate }) {
  const [q, setQ] = useState('');
  return (
    <MemoryRouter initialEntries={['/']}>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
        }}
      >
        <SearchAutocomplete value={q} onChange={setQ} ariaLabel="البحث في المكتبة" onNavigate={onNavigate} />
      </form>
      <Routes>
        <Route path="/" element={null} />
        <Route path="/book/:id" element={<div>صفحة الكتاب</div>} />
        <Route path="/catalog" element={<CatalogProbe />} />
      </Routes>
    </MemoryRouter>
  );
}

function typeQuery(value) {
  fireEvent.change(screen.getByRole('combobox', { name: 'البحث في المكتبة' }), {
    target: { value },
  });
}

afterEach(() => {
  cleanup();
  getBookSearchIndex.mockReset();
  getBookSearchIndex.mockResolvedValue(BOOKS);
});

beforeEach(() => {
  getBookSearchIndex.mockClear();
});

describe('SearchAutocomplete (backlog 32)', () => {
  it('shows the top three matches while typing, without Enter', async () => {
    render(<Harness />);
    typeQuery('الصلاة');

    const options = await screen.findAllByRole('option');
    expect(options).toHaveLength(3);
    expect(options[0].textContent).toContain('الصلاة');
    expect(options.map((option) => option.textContent).join(' ')).not.toContain('الصيام');
  });

  it('opens the selected book instead of the catalog page', async () => {
    render(<Harness />);
    typeQuery('الصلاة');

    const [first] = await screen.findAllByRole('option');
    fireEvent.click(first);

    expect(await screen.findByText('صفحة الكتاب')).toBeTruthy();
  });

  it('supports arrow keys and Enter', async () => {
    render(<Harness />);
    typeQuery('الصلاة');
    await screen.findAllByRole('option');

    const input = screen.getByRole('combobox', { name: 'البحث في المكتبة' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(screen.getAllByRole('option')[1].getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(await screen.findByText('صفحة الكتاب')).toBeTruthy();
  });

  it('closes with Escape and on an outside click', async () => {
    render(<Harness />);
    typeQuery('الصلاة');
    await screen.findAllByRole('option');

    const input = screen.getByRole('combobox', { name: 'البحث في المكتبة' });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();

    fireEvent.focus(input);
    await screen.findAllByRole('option');
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('offers the full catalog results and keeps the query', async () => {
    render(<Harness />);
    typeQuery('الصلاة');
    await screen.findAllByRole('option');

    fireEvent.click(screen.getByRole('button', { name: /عرض كل النتائج/ }));
    expect(await screen.findByText(/catalog\?q=/)).toBeTruthy();
  });

  it('shows an error when the index cannot be loaded', async () => {
    getBookSearchIndex.mockRejectedValueOnce(new Error('offline'));
    render(<Harness />);
    typeQuery('الصلاة');

    expect(await screen.findByText(/تعذّر البحث الآن/)).toBeTruthy();
  });

  it('says when nothing matches', async () => {
    render(<Harness />);
    typeQuery('الصلاة');
    await screen.findAllByRole('option');

    typeQuery('زززز');
    expect(await screen.findByText('لا توجد نتائج مطابقة.')).toBeTruthy();
  });

  it('never loads the index before the first letter', () => {
    render(<Harness />);
    expect(getBookSearchIndex).not.toHaveBeenCalled();
  });
});
