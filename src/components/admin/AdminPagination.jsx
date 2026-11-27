import { Button } from '@/components/ui/button';
import { IconChevronLeft, IconChevronRight } from '../icons';

export function pageItems(current, total) {
  if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1);
  if (current <= 3) return [1, 2, 3, 'start-ellipsis', total];
  if (current >= total - 2) return [1, 'end-ellipsis', total - 2, total - 1, total];
  return [1, 'start-ellipsis', current - 1, current, current + 1, 'end-ellipsis', total];
}

/** Shared server-side pagination controls for admin tables. */
export default function AdminPagination({ page, totalPages, onChange, label = 'صفحات' }) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label={label} className="mt-4 flex flex-wrap items-center justify-center gap-1">
      <Button
        variant="outline"
        size="icon-sm"
        aria-label="الصفحة السابقة"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        <IconChevronRight />
      </Button>
      {pageItems(page, totalPages).map((item) =>
        typeof item === 'number' ? (
          <Button
            key={item}
            variant={item === page ? 'default' : 'outline'}
            size="icon-sm"
            aria-current={item === page ? 'page' : undefined}
            aria-label={`الصفحة ${item}`}
            onClick={() => onChange(item)}
          >
            {item}
          </Button>
        ) : (
          <span key={item} className="px-1 text-xs text-soft">
            …
          </span>
        )
      )}
      <Button
        variant="outline"
        size="icon-sm"
        aria-label="الصفحة التالية"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
      >
        <IconChevronLeft />
      </Button>
    </nav>
  );
}
