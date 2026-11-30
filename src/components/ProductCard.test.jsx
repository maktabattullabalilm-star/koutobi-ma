import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ProductCard from './ProductCard';

vi.mock('../context/CartContext', () => ({ useCart: () => ({ add: vi.fn() }) }));
vi.mock('./Toast', () => ({ useToast: () => ({ show: vi.fn() }) }));
vi.mock('../hooks/useSiteContact', () => ({ useSiteContact: () => ({ whatsapp: null }) }));

afterEach(cleanup);

const card = (overrides = {}) => (
  <MemoryRouter>
    <ProductCard
      book={{
        id: 'b1',
        title_ar: 'كتاب اختبار',
        category: 'الفقه',
        price: 50,
        cover_image: 'https://example.com/covers/a.jpg',
        stock_qty: 0,
        ...overrides,
      }}
    />
  </MemoryRouter>
);

describe('ProductCard sold-out signal', () => {
  it('shows one label from the bar and no wax seal on a sold-out card', () => {
    const { container } = render(card());
    expect(screen.getAllByText('نفدت الكمية')).toHaveLength(1);
    expect(container.querySelector('svg text')).toBeNull();
  });

  it('shows neither signal for an in-stock card', () => {
    const { container } = render(card({ stock_qty: 2 }));
    expect(screen.queryByText('نفدت الكمية')).toBeNull();
    expect(container.querySelector('svg text')).toBeNull();
  });
});
