import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import MarkdownField from './MarkdownField';

vi.mock('../MarkdownPreview', () => ({
  default: ({ source }) => <div data-testid="preview">{source}</div>,
}));

afterEach(cleanup);

function renderField(value = '') {
  const onChange = vi.fn();
  render(
    <MarkdownField
      id="description_ar"
      label="الوصف"
      value={value}
      onChange={onChange}
      aria-label="وصف الكتاب"
    />
  );
  return { onChange };
}

describe('MarkdownField', () => {
  it('shows a textarea with the accessible name in edit mode', () => {
    renderField('نص');
    const textarea = screen.getByLabelText('وصف الكتاب');
    expect(textarea.tagName).toBe('TEXTAREA');
    expect(textarea.value).toBe('نص');
    expect(textarea.getAttribute('dir')).toBe('rtl');
  });

  it('passes the raw Markdown up unchanged, newlines and all', () => {
    const { onChange } = renderField('');
    fireEvent.change(screen.getByLabelText('وصف الكتاب'), { target: { value: '## عنوان\n- عنصر' } });
    expect(onChange).toHaveBeenCalledWith('## عنوان\n- عنصر');
  });

  it('switches to the preview tab and renders the same source', () => {
    renderField('## عنوان');
    expect(screen.queryByTestId('preview')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /معاينة/ }));
    expect(screen.getByTestId('preview').textContent).toBe('## عنوان');
  });

  it('exposes the writing help tooltip', () => {
    renderField('');
    expect(screen.getByRole('button', { name: 'مساعدة تنسيق المحتوى' })).toBeTruthy();
    expect(screen.getByRole('tooltip').textContent).toContain('## عنوان');
  });
});
