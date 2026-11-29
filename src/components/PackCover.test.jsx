import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import PackCover from './PackCover';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const PACK = {
  books: [1, 2, 3].map((n) => ({
    book_id: `b${n}`,
    books: { cover_image: `https://example.com/covers/b${n}.jpg` },
  })),
};

function wrappers(container) {
  return [...container.querySelectorAll('img')].map((img) => img.parentElement.parentElement);
}

describe('PackCover', () => {
  it('uses the small stacked sizes and keeps eager/high on the first book only', () => {
    const { container } = render(
      <PackCover pack={PACK} alt="باقة" sizes="43vw" eager fetchPriority="high" />
    );
    const images = [...container.querySelectorAll('img')];
    expect(images.map((img) => img.getAttribute('sizes'))).toEqual(['43vw', '43vw', '43vw']);
    expect(images[0].getAttribute('loading')).toBe('eager');
    expect(images[0].getAttribute('fetchpriority')).toBe('high');
    expect(images.slice(1).map((img) => img.getAttribute('loading'))).toEqual(['lazy', 'lazy']);
    expect(images.slice(1).map((img) => img.getAttribute('fetchpriority'))).toEqual([null, null]);
  });

  it('animates only composited properties from a fixed anchor', () => {
    const { container } = render(<PackCover pack={PACK} alt="باقة" />);
    const classes = wrappers(container).map((el) => el.className);
    expect(classes[0]).toContain('start-1/2 top-[6%]');
    for (const name of classes) {
      expect(name).toContain('transition-[translate,rotate,scale,opacity]');
      expect(name).toContain('motion-reduce:transition-none');
      expect(name).not.toContain('transition-[inset');
      expect(name).not.toContain('start-[');
      expect(name).not.toContain('end-[');
    }
  });

  it('rotates books through the stack on the one-second ticker', () => {
    vi.useFakeTimers();
    const { container } = render(<PackCover pack={PACK} alt="باقة" />);
    const first = () => wrappers(container)[0].className;
    expect(first()).toContain('translate-x-[82%]');
    act(() => vi.advanceTimersByTime(1000));
    expect(first()).toContain('translate-x-[17%]');
    act(() => vi.advanceTimersByTime(1000));
    expect(first()).toContain('-translate-x-1/2');
  });

  it('uses the full-card sizes for a legacy pack without stacked books', () => {
    const { container } = render(
      <PackCover
        pack={{ cover_image: 'https://example.com/covers/pack.jpg', books: [] }}
        alt="باقة"
        sizes="43vw"
        coverSizes="50vw"
      />
    );
    const img = container.querySelector('img');
    expect(img.getAttribute('sizes')).toBe('50vw');
  });
});
