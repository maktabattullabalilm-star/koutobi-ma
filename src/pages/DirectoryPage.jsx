import { Link, useParams } from 'react-router-dom';
import { useBooks, useDirectoryProfile, useWorkEditionCounts } from '../hooks/useCatalog';
import { useHead } from '../hooks/useHead';
import { useBooksPerRow } from '../hooks/useBooksPerRow';
import { booksGridClass, booksGridSizes } from '../lib/booksGrid';
import { DIRECTORY_KINDS, isDirectoryKind } from '../lib/directory';
import ProductCard from '../components/ProductCard';
import MarkdownPreview from '../components/MarkdownPreview';
import { IconBook } from '../components/icons';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';

/** React Router already decodes the segment; a literal `%` must not throw. */
function safeDecode(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw;
  }
}

/**
 * Author / publisher hub page.
 *
 * Lists every active book that shares one stored author (or publisher) name. The name is
 * carried in the URL, so the page is shareable and every product page can link straight to
 * it. The intro blurb is optional — read from the canonical directory and shown only when
 * an admin has written one.
 */
export default function DirectoryPage({ kind }) {
  const { name: rawName } = useParams();
  const name = safeDecode(rawName);
  const meta = isDirectoryKind(kind) ? DIRECTORY_KINDS[kind] : DIRECTORY_KINDS.author;
  const booksPerRow = useBooksPerRow();
  const gridSizes = booksGridSizes(booksPerRow);
  const editionCounts = useWorkEditionCounts();
  const { books, error, loading } = useBooks({ [kind]: name, enabled: Boolean(name) });
  const { profile } = useDirectoryProfile(kind, name);
  const bio = String(profile?.bio || '').trim();
  const path = `/${kind}/${encodeURIComponent(name)}`;

  useHead({
    title: name ? `${meta.label}: ${name}` : meta.plural,
    description: bio ? bio.slice(0, 160) : `${meta.label} ${name} — كل كتبه المتوفرة في المتجر.`,
    path,
    type: 'website',
  });

  return (
    <div className="container-x py-8">
      <nav aria-label="مسار التصفح" className="mb-4 text-sm text-soft">
        <ol className="flex flex-wrap items-center gap-1">
          <li>
            <Link to="/" className="hover:text-brand">
              الرئيسية
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link to="/catalog" className="hover:text-brand">
              الكتب
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li className="font-semibold text-ink">
            <bdi dir="auto">{name}</bdi>
          </li>
        </ol>
      </nav>

      <header className="mb-6">
        <p className="text-xs font-bold tracking-wide text-brand">{meta.label}</p>
        <h1 dir="auto" className="mt-1 text-2xl font-bold text-ink sm:text-3xl">
          {name}
        </h1>
        <p className="mt-1.5 text-sm text-soft">
          {loading ? (
            'جارٍ التحميل…'
          ) : (
            <>
              <bdi dir="ltr">{books.length}</bdi> {books.length === 1 ? 'كتاب' : 'كتب'} متاحة
            </>
          )}
        </p>
        {bio && (
          <div className="mt-4 rounded-lg border border-line/60 bg-gray-50 px-4 py-3">
            <MarkdownPreview source={bio} />
          </div>
        )}
      </header>

      {loading ? (
        <div className={booksGridClass(booksPerRow)}>
          {Array.from({ length: booksPerRow }).map((_, i) => (
            <div key={i} className="card aspect-4/5 animate-pulse bg-gray-100" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-md bg-rose-50 px-4 py-3 text-sm text-danger">{error}</div>
      ) : books.length === 0 ? (
        <Empty className="border border-line/70 bg-gray-50 px-6 py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <IconBook width={20} height={20} />
            </EmptyMedia>
            <EmptyTitle>لا توجد كتب متاحة</EmptyTitle>
            <EmptyDescription>
              لا توجد حالياً كتب منشورة لهذا {meta.label} — قد تكون نُفدت أو أُخفيت.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className={booksGridClass(booksPerRow)}>
          {books.map((b) => (
            <ProductCard key={b.id} book={b} sizes={gridSizes} editionCount={editionCounts[b.work_id]} />
          ))}
        </div>
      )}
    </div>
  );
}
