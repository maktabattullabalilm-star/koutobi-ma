import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import StoreBrand from './StoreBrand';

const { mocks } = vi.hoisted(() => ({ mocks: { identity: vi.fn(), status: vi.fn() } }));

vi.mock('../hooks/useStoreIdentity', () => ({
  useStoreIdentity: () => ({ identity: mocks.identity(), status: mocks.status() }),
}));

const LOGO = 'https://pub-example.r2.dev/covers/123-identity-logo_url-1.jpeg';

describe('StoreBrand', () => {
  it('loads a small responsive logo instead of the full original', () => {
    mocks.status.mockReturnValue('ready');
    mocks.identity.mockReturnValue({ site_name: 'مكتبة النور', logo_url: LOGO });
    render(
      <MemoryRouter>
        <StoreBrand />
      </MemoryRouter>
    );
    const img = screen.getByRole('img', { name: 'مكتبة النور' });
    expect(img.getAttribute('srcset')).toContain('-400.webp');
    expect(img.getAttribute('sizes')).toBe('40px');
    expect(img.getAttribute('width')).toBe('40');
  });

  it('reserves the wordmark box while identity is loading', () => {
    mocks.status.mockReturnValue('loading');
    mocks.identity.mockReturnValue(null);
    const { container } = render(<StoreBrand />);
    expect(container.firstChild.getAttribute('aria-hidden')).toBe('true');
  });
});
