import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminGetOrders } from '../../lib/admin';
import { formatPrice, formatDate } from '../../lib/format';
import { ORDER_STATUS } from '../../lib/constants';
import StatusPill from './StatusPill';
import AdminPagination from './AdminPagination';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

const PREVIEW_LIMIT = 3;
const DIALOG_PAGE_SIZE = 10;

function OrderRow({ order, to, onNavigate }) {
  const content = (
    <>
      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-brand" />
      <div className="min-w-0 flex-1">
        <div dir="auto" className="truncate text-sm font-semibold text-ink">
          {order.customer_name}
        </div>
        <div className="text-xs tabular-nums text-soft" dir="ltr">
          {order.phone}
        </div>
      </div>
      <span className="text-xs text-soft">{formatDate(order.created_at)}</span>
      <span className="text-sm font-bold tabular-nums text-brand">{formatPrice(order.total)}</span>
      <StatusPill tone={ORDER_STATUS[order.status]?.tone || 'gray'}>
        {ORDER_STATUS[order.status]?.label || order.status}
      </StatusPill>
    </>
  );
  return (
    <li>
      {to ? (
        <Link
          to={to}
          onClick={onNavigate}
          className="flex flex-wrap items-center gap-3 rounded-md px-2 py-3 transition hover:bg-muted"
        >
          {content}
        </Link>
      ) : (
        <div className="flex flex-wrap items-center gap-3 py-3">{content}</div>
      )}
    </li>
  );
}

/** Recent orders: three rows up front, the rest fetched one page at a time. */
export default function RecentOrdersCard({ orders = [], total = 0 }) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const fetchRef = useRef(adminGetOrders);
  fetchRef.current = adminGetOrders;

  const count = total || orders.length;
  const totalPages = Math.max(1, Math.ceil(count / DIALOG_PAGE_SIZE));

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    fetchRef
      .current({ page, pageSize: DIALOG_PAGE_SIZE })
      .then((next) => alive && setRows(next))
      .catch(() => alive && setRows([]));
    return () => {
      alive = false;
    };
  }, [open, page]);

  const close = () => setOpen(false);

  return (
    <Card className="border-line/60 p-5 lg:col-span-2">
      <div className="flex items-center justify-between">
        <h2 className="admin-section-title">أحدث الطلبات</h2>
        <Button variant="link" asChild className="h-auto p-0 text-sm font-semibold text-brand">
          <Link to="/admin/orders">إدارة الطلبات ←</Link>
        </Button>
      </div>
      {orders.length === 0 ? (
        <p className="mt-4 rounded-md bg-gray-50 px-4 py-8 text-center text-sm text-soft">
          لا توجد طلبات بعد — شارك عنوان متجرك مع عملائك.
        </p>
      ) : (
        <>
          <ul className="mt-4 divide-y divide-line/70">
            {orders.slice(0, PREVIEW_LIMIT).map((order) => (
              <OrderRow key={order.id} order={order} />
            ))}
          </ul>
          {count > PREVIEW_LIMIT && (
            <Dialog
              open={open}
              onOpenChange={(next) => {
                setOpen(next);
                if (next) setPage(1);
              }}
            >
              <DialogTrigger className="mt-3 text-sm font-semibold text-brand underline underline-offset-4">
                عرض الكل ({count}) ←
              </DialogTrigger>
              <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle>أحدث الطلبات</DialogTitle>
                  <DialogDescription>آخر {count} طلبات — اضغط على الطلب لفتح لوحة الطلبات.</DialogDescription>
                </DialogHeader>
                <ul className="divide-y divide-line/70">
                  {rows.map((order) => (
                    <OrderRow key={order.id} order={order} to="/admin/orders" onNavigate={close} />
                  ))}
                </ul>
                <AdminPagination
                  page={page}
                  totalPages={totalPages}
                  onChange={setPage}
                  label="صفحات الطلبات"
                />
              </DialogContent>
            </Dialog>
          )}
        </>
      )}
    </Card>
  );
}
