import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { mockShow, mockSave } = vi.hoisted(() => ({
  mockShow: vi.fn(),
  mockSave: vi.fn(async () => {}),
}));

vi.mock('../../components/Toast', () => ({ useToast: () => ({ show: mockShow }) }));

vi.mock('../../lib/admin', () => ({ adminGetBooks: vi.fn(async () => []) }));

vi.mock('../../lib/storefrontContent', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getStorefrontContent: vi.fn(async () =>
      Object.fromEntries(
        Object.entries(actual.CONTENT_SHAPES).map(([key, content]) => [key, { content, visible: true }])
      )
    ),
    adminSaveStorefrontContent: mockSave,
  };
});

const { default: StorefrontContent } = await import('./StorefrontContent');

const openBrandEditor = async () => {
  render(
    <MemoryRouter>
      <StorefrontContent />
    </MemoryRouter>
  );
  return screen.findByRole('link', { name: /فتح الإعدادات/ });
};

beforeEach(() => {
  mockShow.mockClear();
  mockSave.mockClear();
});
afterEach(cleanup);

describe('Storefront content — identity moved to Settings', () => {
  it('links identity editing to Admin → Settings', async () => {
    const link = await openBrandEditor();
    expect(link.getAttribute('href')).toBe('/admin/settings');
  });

  it('no longer exposes a brand section in the content map', async () => {
    await openBrandEditor();
    expect(screen.queryByRole('button', { name: /هوية المتجر/ })).toBeNull();
  });

  it('keeps purchase copy sections available in المحتوى', async () => {
    await openBrandEditor();
    fireEvent.click(screen.getByRole('button', { name: /نصوص الشراء/ }));
    expect(await screen.findByText('إتمام الطلب')).toBeTruthy();
  });
});

describe('Storefront content — hero slides', () => {
  const openHeroEditor = async () => {
    render(
      <MemoryRouter>
        <StorefrontContent />
      </MemoryRouter>
    );
    return screen.findByRole('button', { name: /إضافة شريحة/ });
  };

  it('blocks saving a slide without a title or badge', async () => {
    const add = await openHeroEditor();
    fireEvent.click(add);
    fireEvent.click(screen.getByRole('button', { name: /حفظ هذا القسم/ }));

    await waitFor(() => expect(mockShow).toHaveBeenCalled());
    expect(mockShow.mock.calls[0][0]).toContain('أضف عنواناً أو شارة');
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('saves the edited slides under home_hero', async () => {
    const add = await openHeroEditor();
    fireEvent.click(add);
    fireEvent.change(await screen.findByPlaceholderText('اكتب عنوان الشريحة'), {
      target: { value: 'شريحة جديدة' },
    });
    fireEvent.click(screen.getByRole('button', { name: /حفظ هذا القسم/ }));

    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    const [key, content] = mockSave.mock.calls[0];
    expect(key).toBe('home_hero');
    expect(content.slides).toHaveLength(1);
    expect(content.slides[0].title).toBe('شريحة جديدة');
  });
});

describe('Storefront content — customer reviews', () => {
  const openReviewsEditor = async () => {
    render(
      <MemoryRouter>
        <StorefrontContent initialSection="home_testimonials" />
      </MemoryRouter>
    );
    return screen.findByRole('button', { name: /إضافة عنصر/ });
  };

  it('opens directly on the reviews section', async () => {
    await openReviewsEditor();
    expect(screen.getByRole('heading', { name: 'آراء العملاء', level: 1 })).toBeTruthy();
    expect(screen.getByRole('button', { name: /إضافة عنصر/ })).toBeTruthy();
  });

  it('adds a review with name, rating, text and verified badge', async () => {
    const add = await openReviewsEditor();
    fireEvent.click(add);

    fireEvent.change(screen.getByLabelText('اسم العميل'), { target: { value: 'أم يوسف' } });
    fireEvent.change(screen.getByLabelText('نص الرأي'), {
      target: { value: 'خدمة ممتازة وتوصيل سريع' },
    });
    fireEvent.click(screen.getByRole('button', { name: '4 من 5' }));
    fireEvent.click(screen.getByRole('switch', { name: 'شراء موثّق' }));
    fireEvent.click(screen.getByRole('button', { name: /حفظ هذا القسم/ }));

    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    const [key, content] = mockSave.mock.calls[0];
    expect(key).toBe('home_testimonials');
    expect(content.items).toEqual([
      {
        name: 'أم يوسف',
        rating: 4,
        text: 'خدمة ممتازة وتوصيل سريع',
        verified: true,
      },
    ]);
  });

  it('starts a new review with five stars and no verified badge', async () => {
    const add = await openReviewsEditor();
    fireEvent.click(add);

    expect(screen.getByRole('button', { name: '5 من 5' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('switch', { name: 'شراء موثّق' }).getAttribute('aria-checked')).toBe('false');
  });
});
