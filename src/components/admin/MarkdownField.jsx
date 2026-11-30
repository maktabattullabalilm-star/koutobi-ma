import { useId, useState } from 'react';
import { CircleHelp, Eye } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import MarkdownPreview from '../MarkdownPreview';

/**
 * Markdown editor used by store pages, books and packs: a monospace RTL textarea
 * with a syntax tooltip and an edit/preview switch that renders through the same
 * component the storefront uses, so the preview matches the published page.
 */
export default function MarkdownField({
  id,
  label,
  hint = 'اكتب النص هنا، ثم عاينه قبل النشر.',
  value,
  onChange,
  placeholder,
  rows,
  className = 'min-h-[280px]',
  counter,
  'aria-label': ariaLabel,
}) {
  const [mode, setMode] = useState('edit');
  const generatedId = useId();
  const fieldId = id || generatedId;
  const groupLabel = `${ariaLabel || label}: وضع العرض`;

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div>
            <label htmlFor={fieldId} className="text-sm font-bold text-ink">
              {label}
            </label>
            {hint && <p className="mt-0.5 text-xs text-soft">{hint}</p>}
          </div>
          <span className="group relative inline-flex">
            <button
              type="button"
              aria-label="مساعدة تنسيق المحتوى"
              className="flex h-7 w-7 items-center justify-center rounded-full text-soft hover:bg-gray-100 hover:text-brand focus-visible:outline-2 focus-visible:outline-brand"
            >
              <CircleHelp size={17} />
            </button>
            <span
              role="tooltip"
              className="pointer-events-none invisible absolute start-0 top-full z-20 mt-2 w-64 rounded-lg border border-line bg-ink p-3 text-xs font-normal leading-6 text-white opacity-0 shadow-lg transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100"
            >
              تنسيق Markdown: <b>## عنوان</b> لعنوان، <b>**غامق**</b> للتأكيد، <b>- عنصر</b> لقائمة، و
              <b>[نص الرابط](https://...)</b> لإضافة رابط.
            </span>
          </span>
        </div>
        <div
          role="group"
          aria-label={groupLabel}
          className="inline-flex rounded-lg border border-line bg-gray-50 p-1"
        >
          <button
            type="button"
            onClick={() => setMode('edit')}
            aria-pressed={mode === 'edit'}
            className={`rounded-md px-3 py-1.5 text-xs font-bold transition ${mode === 'edit' ? 'bg-white text-brand shadow-sm' : 'text-soft hover:text-ink'}`}
          >
            تحرير
          </button>
          <button
            type="button"
            onClick={() => setMode('preview')}
            aria-pressed={mode === 'preview'}
            className={`rounded-md px-3 py-1.5 text-xs font-bold transition ${mode === 'preview' ? 'bg-white text-brand shadow-sm' : 'text-soft hover:text-ink'}`}
          >
            <Eye size={14} className="me-1 inline" /> معاينة
          </button>
        </div>
      </div>
      {mode === 'edit' ? (
        <Textarea
          id={fieldId}
          dir="rtl"
          value={value || ''}
          onChange={(event) => onChange(event.target.value)}
          rows={rows}
          className={`resize-y border-line bg-white p-4 font-mono text-sm leading-7 ${className}`}
          placeholder={placeholder}
          aria-label={ariaLabel}
        />
      ) : (
        <div
          className={`rounded-lg border border-line bg-white p-5 sm:p-8 ${className}`}
          aria-label={`${ariaLabel || label}: معاينة`}
        >
          <MarkdownPreview source={value || ''} />
        </div>
      )}
      {counter && <span className="mt-1 block text-end text-[11px] text-soft">{counter}</span>}
    </div>
  );
}
