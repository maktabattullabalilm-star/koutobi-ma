import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminGetBooks, adminGetOrders, adminStats } from '../../lib/admin';
import { supabase } from '../../lib/supabase';
import { getVerifiedTotpFactor } from '../../lib/mfa';
import { formatPrice } from '../../lib/format';
import { ShieldAlert } from 'lucide-react';
import { IconBook, IconCart, IconInbox, IconCash } from '../../components/icons';
import PageHeader from '../../components/admin/PageHeader';
import StatusPill from '../../components/admin/StatusPill';
import AttentionCard from '../../components/admin/AttentionCard';
import RecentOrdersCard from '../../components/admin/RecentOrdersCard';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [orders, setOrders] = useState([]);
  const [ordersTotal, setOrdersTotal] = useState(0);
  const [outOfStock, setOutOfStock] = useState([]);
  const [runningLow, setRunningLow] = useState([]);
  const [outTotal, setOutTotal] = useState(0);
  const [lowTotal, setLowTotal] = useState(0);
  const [error, setError] = useState('');
  const [mfaOff, setMfaOff] = useState(false);

  useEffect(() => {
    Promise.all([
      adminStats(),
      adminGetOrders({ page: 1, pageSize: 3 }),
      adminGetBooks({ page: 1, pageSize: 3, stock: 'out' }),
      adminGetBooks({ page: 1, pageSize: 3, stock: 'low' }),
    ])
      .then(([s, list, out, low]) => {
        setStats(s);
        setOrders(list);
        setOrdersTotal(list.total ?? list.length);
        setOutOfStock(out);
        setRunningLow(low);
        setOutTotal(out.total ?? out.length);
        setLowTotal(low.total ?? low.length);
      })
      .catch((e) => setError(e.message));
    getVerifiedTotpFactor(supabase)
      .then((f) => setMfaOff(!f))
      .catch(() => {});
  }, []);

  const cards = stats
    ? [
        {
          label: 'إجمالي الكتب',
          value: String(stats.books),
          Icon: IconBook,
          color: 'bg-brand-light text-brand',
          to: '/admin/books',
        },
        {
          label: 'إجمالي الطلبات',
          value: String(stats.orders),
          Icon: IconCart,
          color: 'bg-sky-100 text-sky-700',
          to: '/admin/orders',
        },
        {
          label: 'طلبات قيد المعالجة',
          value: String(stats.pending),
          Icon: IconInbox,
          color: 'bg-amber-100 text-amber-700',
          to: '/admin/orders',
        },
        {
          label: 'إيرادات (تم التوصيل)',
          value: formatPrice(stats.revenue),
          Icon: IconCash,
          color: 'bg-rose-100 text-rose-700',
          to: '/admin/orders',
        },
      ]
    : [];

  // Triage order: fully out of stock (red) → pending orders → low stock → security nudge.
  const bookItem = (book, soldOut) => ({
    id: book.id,
    label: soldOut ? (
      `«${book.title_ar}» — نفد المخزون`
    ) : (
      <>
        «{book.title_ar}» — المخزون <bdi dir="ltr">{book.stock_qty ?? 0}</bdi>
      </>
    ),
    to: `/admin/stock?book=${book.id}`,
    tone: soldOut ? 'red' : 'amber',
    pill: soldOut ? 'نفد ←' : 'قارب ←',
  });

  const attentionGroups = [
    {
      id: 'out',
      title: 'نفد المخزون',
      description: 'كتب نفدت كميتها — حدّث المخزون أو أوقفها من البيع.',
      tone: 'red',
      Icon: IconBook,
      count: outTotal,
      items: outOfStock.map((b) => bookItem(b, true)),
      loadPage: (p) =>
        adminGetBooks({ page: p, pageSize: 20, stock: 'out' }).then((rows) =>
          rows.map((b) => bookItem(b, true))
        ),
    },
    ...(stats?.pending > 0
      ? [
          {
            id: 'orders',
            title: 'طلبات قيد المعالجة',
            description: 'طلبات بانتظار تأكيدك للعملاء.',
            tone: 'amber',
            Icon: IconInbox,
            items: [
              {
                id: 'orders',
                label: `لديك ${stats.pending} طلب قيد المعالجة — اتصل بالعملاء للتأكيد`,
                to: '/admin/orders',
                tone: 'amber',
                pill: 'طلبات ←',
              },
            ],
          },
        ]
      : []),
    {
      id: 'low',
      title: 'قارب على النفاد',
      description: 'كتب اقتربت كميتها من الحد الأدنى.',
      tone: 'amber',
      Icon: IconBook,
      count: lowTotal,
      items: runningLow.map((b) => bookItem(b, false)),
      loadPage: (p) =>
        adminGetBooks({ page: p, pageSize: 20, stock: 'low' }).then((rows) =>
          rows.map((b) => bookItem(b, false))
        ),
    },
    ...(mfaOff
      ? [
          {
            id: 'security',
            title: 'أمان الحساب',
            description: 'خطوات بسيطة لحماية لوحة التحكم.',
            tone: 'gray',
            Icon: ShieldAlert,
            items: [
              {
                id: 'security',
                label: 'الحساب محمي بكلمة المرور فقط — فعّل التحقق بخطوتين من الإعدادات',
                to: '/admin/settings',
                tone: 'gray',
                pill: 'أمان ←',
              },
            ],
          },
        ]
      : []),
  ].filter((group) => (group.count ?? group.items.length) > 0);

  const attentionCount = outTotal + lowTotal + (stats?.pending || 0) + (mfaOff ? 1 : 0);

  return (
    <div>
      <PageHeader
        title="نظرة عامة 👋"
        description="ملخص أداء مكتبتك وطلبات «الدفع عند الاستلام»."
        actions={
          <Button asChild>
            <Link to="/admin/books/new">＋ إضافة كتاب</Link>
          </Button>
        }
      />

      {error && <div className="mb-4 rounded-md bg-rose-50 px-4 py-3 text-sm text-danger">{error}</div>}

      {/* stats */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((c) => (
          <Link key={c.label} to={c.to}>
            <Card className="border-line/60 p-5 transition hover:border-brand/40 hover:shadow-lift">
              <span className={`flex h-11 w-11 items-center justify-center rounded-lg ${c.color}`}>
                <c.Icon width={22} height={22} />
              </span>
              <div className="mt-3 text-xl font-bold tabular-nums text-ink">{c.value}</div>
              <div className="mt-0.5 text-xs text-soft">{c.label}</div>
            </Card>
          </Link>
        ))}
      </section>

      {/* needs attention */}
      <Card className="mt-6 border-line/60 p-5">
        <div className="flex items-center justify-between">
          <h2 className="admin-section-title">يحتاج انتباهك</h2>
          {attentionCount > 0 ? (
            <StatusPill tone="amber">{attentionCount}</StatusPill>
          ) : (
            <StatusPill tone="green">كل شيء تمام ✓</StatusPill>
          )}
        </div>
        {attentionGroups.length === 0 ? (
          <p className="mt-3 rounded-md bg-gray-50 px-3 py-2.5 text-xs text-soft">
            لا طلبات معلقة، ولا نقص مخزون، والحماية مفعّلة.
          </p>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {attentionGroups.map((group) => (
              <AttentionCard key={group.id} {...group} />
            ))}
          </div>
        )}
      </Card>

      <section className="mt-6 grid gap-6 lg:grid-cols-3">
        {/* recent orders */}
        <RecentOrdersCard orders={orders} total={ordersTotal} />

        {/* quick actions */}
        <Card className="border-line/60 p-5">
          <h2 className="admin-section-title">إجراءات سريعة</h2>
          <CardContent className="mt-4 space-y-2.5 p-0">
            <Button asChild className="w-full">
              <Link to="/admin/books/new">＋ إضافة كتاب جديد</Link>
            </Button>
            <Button asChild variant="outline" className="w-full">
              <Link to="/admin/books">إدارة الكتب</Link>
            </Button>
            <Button asChild variant="outline" className="w-full">
              <Link to="/admin/catalog">التصنيفات والخيارات</Link>
            </Button>
            <Button asChild variant="outline" className="w-full">
              <Link to="/admin/orders">متابعة الطلبات</Link>
            </Button>
            <Button asChild variant="outline" className="w-full">
              <Link to="/admin/settings">الإعدادات ⚙️</Link>
            </Button>
            <Button asChild variant="outline" className="w-full">
              <a href="/" target="_blank" rel="noreferrer noopener">
                معاينة المتجر ↗
              </a>
            </Button>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
