import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';

/**
 * Markdown renderer shared by store pages and product descriptions.
 *
 * `remark-breaks` keeps single newlines as real line breaks, so a description
 * typed in a plain textarea keeps its paragraphs without a blank line between
 * every one. Raw HTML is escaped by react-markdown (no `rehype-raw`), so the
 * DB-backed description can never inject markup.
 */
export default function MarkdownPreview({ source = '', className = '' }) {
  if (!source.trim()) return <p className="text-sm text-soft">ستظهر معاينة المحتوى هنا.</p>;
  return (
    <div
      dir="auto"
      className={`markdown-content space-y-3 break-words text-sm leading-7 text-ink ${className}`}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]}>{source}</ReactMarkdown>
    </div>
  );
}
