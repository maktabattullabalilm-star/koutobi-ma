import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import AnnouncementBar from './AnnouncementBar';

const { mocks } = vi.hoisted(() => ({
  mocks: { status: vi.fn(), announcement: vi.fn() },
}));

vi.mock('../hooks/useStoreIdentity', () => ({
  useStoreIdentity: () => ({ status: mocks.status() }),
}));
vi.mock('../hooks/useStorefrontContent', () => ({
  useStorefrontContent: () => ({ announcement: mocks.announcement() }),
}));

describe('AnnouncementBar geometry', () => {
  it('reserves its 40px slot while the boot read is still loading', () => {
    mocks.status.mockReturnValue('loading');
    mocks.announcement.mockReturnValue(null);
    const { container } = render(<AnnouncementBar />);
    expect(container.firstChild.className).toContain('h-10');
    expect(container.firstChild.getAttribute('aria-hidden')).toBe('true');
  });

  it('collapses once loaded with no visible announcements', () => {
    mocks.status.mockReturnValue('ready');
    mocks.announcement.mockReturnValue(null);
    const { container } = render(<AnnouncementBar />);
    expect(container.firstChild).toBeNull();
  });
});
