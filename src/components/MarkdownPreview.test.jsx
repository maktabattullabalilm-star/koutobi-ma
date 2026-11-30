import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import MarkdownPreview from './MarkdownPreview';

afterEach(cleanup);

describe('MarkdownPreview', () => {
  it('renders headings and lists as elements', () => {
    const { container } = render(
      <MarkdownPreview source={'## محتوى الكتاب\n\n- الباب الأول\n- الباب الثاني'} />
    );
    expect(container.querySelector('h2')?.textContent).toBe('محتوى الكتاب');
    expect(container.querySelectorAll('ul li')).toHaveLength(2);
  });

  it('keeps single newlines as line breaks', () => {
    const { container } = render(<MarkdownPreview source={'السطر الأول\nالسطر الثاني'} />);
    expect(container.querySelectorAll('br')).toHaveLength(1);
  });

  it('keeps real paragraphs apart', () => {
    const { container } = render(<MarkdownPreview source={'فقرة\n\nفقرة ثانية'} />);
    expect(container.querySelectorAll('p')).toHaveLength(2);
  });

  it('renders emphasis and links', () => {
    const { container } = render(<MarkdownPreview source={'كتاب **مهم** و[رابط](/catalog)'} />);
    expect(container.querySelector('strong')?.textContent).toBe('مهم');
    expect(container.querySelector('a')?.getAttribute('href')).toBe('/catalog');
  });

  it('escapes raw HTML instead of rendering it', () => {
    const { container } = render(<MarkdownPreview source={'<img src=x onerror="alert(1)"><b>خطر</b>'} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('b')).toBeNull();
  });

  it('shows a placeholder for empty content', () => {
    const { container } = render(<MarkdownPreview source="   " />);
    expect(container.textContent).toContain('ستظهر معاينة المحتوى هنا.');
  });
});
