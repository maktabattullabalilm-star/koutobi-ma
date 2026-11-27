import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import StatusPill from './StatusPill';
import AdminPagination from './AdminPagination';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

const PREVIEW_LIMIT = 3;
const DIALOG_PAGE_SIZE = 20;

const ROW_TONE = {
  red: 'bg-rose-50/60 ring-rose-200/60 hover:bg-rose-50',
  amber: 'bg-amber-50/50 ring-amber-200/60 hover:bg-amber-50',
  gray: 'bg-gray-50 ring-line hover:bg-gray-100',
};

function AttentionRow({ item, groupTone, onNavigate }) {
  const tone = item.tone || groupTone;
  return (
    <li>
      <Link
        to={item.to}
        onClick={onNavigate}
        className={`flex min-h-[44px] items-center justify-between gap-3 rounded-md px-3 py-2.5 text-ink ring-1 ring-inset transition-colors ${ROW_TONE[tone] || ROW_TONE.gray}`}
      >
        <span className="min-w-0 truncate">{item.label}</span>
        <StatusPill tone={tone} className="shrink-0">
          {item.pill}
        </StatusPill>
      </Link>
    </li>
  );
}

/**
 * One grouped tile in the dashboard's "يحتاج انتباهك" zone. Only three items
 * are loaded up front; the dialog fetches one server-side page at a time.
 */
export default function AttentionCard({
  title,
  description,
  tone = 'gray',
  Icon,
  items = [],
  count,
  loadPage,
}) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const loader = useRef(loadPage);
  loader.current = loadPage;

  const total = count ?? items.length;
  const totalPages = Math.max(1, Math.ceil(total / DIALOG_PAGE_SIZE));
  const more = total > PREVIEW_LIMIT;

  useEffect(() => {
    if (!open || !loader.current) return undefined;
    let alive = true;
    loader
      .current(page)
      .then((next) => alive && setRows(next))
      .catch(() => alive && setRows([]));
    return () => {
      alive = false;
    };
  }, [open, page]);

  const close = () => setOpen(false);
  const dialogRows = loader.current ? rows : items;

  return (
    <div className="rounded-xl border border-line/70 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex min-w-0 items-center gap-2 text-sm font-bold text-ink">
          {Icon && <Icon width={16} height={16} className="shrink-0 text-soft" />}
          <span className="truncate">{title}</span>
        </h3>
        <StatusPill tone={tone} className="shrink-0">
          {total}
        </StatusPill>
      </div>

      <ul className="mt-3 space-y-2 text-sm">
        {items.slice(0, PREVIEW_LIMIT).map((item) => (
          <AttentionRow key={item.id} item={item} groupTone={tone} />
        ))}
      </ul>

      {more && (
        <Dialog
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (next) setPage(1);
          }}
        >
          <DialogTrigger className="mt-3 text-sm font-semibold text-brand underline underline-offset-4">
            عرض الكل ({total}) ←
          </DialogTrigger>
          <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>{description || `${total} عنصر يحتاج متابعة.`}</DialogDescription>
            </DialogHeader>
            <ul className="space-y-2 text-sm">
              {dialogRows.map((item) => (
                <AttentionRow key={item.id} item={item} groupTone={tone} onNavigate={close} />
              ))}
            </ul>
            <AdminPagination
              page={page}
              totalPages={totalPages}
              onChange={setPage}
              label={`صفحات ${title}`}
            />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
