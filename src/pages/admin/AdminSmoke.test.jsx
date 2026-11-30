import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = vi.fn();

vi.mock('../../lib/admin', () => ({
  ADMIN_LIST_PAGE_SIZE: 20,
  adminStats: vi.fn(async () => ({ books: 2, orders: 1, pending: 1, revenue: 100 })),
  adminGetBook: vi.fn(async () => null),
  adminGetOrderCounts: vi.fn(async () => ({ all: 1, new: 1, contacted: 0, delivered: 0, cancelled: 0 })),
  adminGetOrders: vi.fn(async () => [
    {
      id: 'o1',
      customer_name: 'زبون اختبار',
      phone: '0600000000',
      total: 140,
      status: 'new',
      created_at: '2026-01-01T10:00:00Z',
      order_items: [],
    },
  ]),
  adminGetBooks: vi.fn(async (opts = {}) => {
    if (mockState.outBooks) {
      let rows = opts.stock && opts.stock !== 'out' ? [] : mockState.outBooks;
      if (opts.page) {
        const total = rows.length;
        const size = opts.pageSize || 20;
        rows = rows.slice((opts.page - 1) * size, opts.page * size);
        Object.defineProperty(rows, 'total', { value: total, enumerable: false });
      }
      return rows;
    }
    let rows = [
      {
        id: 'b1',
        title_ar: 'كتاب متوفر',
        author_ar: 'مؤلف',
        category: 'الفقه وأصوله',
        price: 60,
        old_price: null,
        stock_qty: 3,
        is_active: true,
        is_featured: false,
        is_out_of_stock: false,
        cover_image: '',
      },
      {
        id: 'b2',
        title_ar: 'كتاب نافد',
        author_ar: '',
        category: 'الفقه وأصوله',
        price: 15,
        old_price: 20,
        stock_qty: 0,
        is_active: false,
        is_featured: true,
        is_out_of_stock: true,
        cover_image: '',
      },
    ];
    if (opts.stock === 'out') rows = rows.filter((b) => b.stock_qty <= 0 || b.is_out_of_stock);
    if (opts.stock === 'low') rows = rows.filter((b) => b.stock_qty > 0 && b.stock_qty <= 5);
    if (opts.stock === 'in') rows = rows.filter((b) => b.stock_qty > 5);
    if (opts.page) {
      const total = rows.length;
      const size = opts.pageSize || 20;
      rows = rows.slice((opts.page - 1) * size, opts.page * size);
      Object.defineProperty(rows, 'total', { value: total, enumerable: false });
    }
    return rows;
  }),
  adminCreateBook: vi.fn(),
  adminCreateBookImage: vi.fn(),
  adminDeleteBookImage: vi.fn(),
  adminGetBookImages: vi.fn(async () => []),
  adminUpdateBook: vi.fn(async () => ({})),
  adminUpdateBookImage: vi.fn(),
  adminDeleteBookWithImages: vi.fn(async () => ({})),
  adminGetCategories: vi.fn(async () => []),
  adminCreateCategory: vi.fn(),
  adminUpdateCategory: vi.fn(),
  adminDeleteCategory: vi.fn(),
  adminGetAttributeOptions: vi.fn(async () => []),
  adminCreateAttributeOption: vi.fn(),
  adminUpdateAttributeOption: vi.fn(),
  adminDeleteAttributeOption: vi.fn(),
  getCategoriesForForm: vi.fn(async () => [
    { id: 'c1', name_ar: 'العقيدة والتوحيد', parent_id: null, sort: 10 },
    { id: 'c2', name_ar: 'الفقه وأصوله', parent_id: null, sort: 20 },
  ]),
  getAuthorsForForm: vi.fn(async () => ['عبد الرحمن بن ناصر السعدي']),
  getPublishersForForm: vi.fn(async () => ['دار ابن حزم']),
  ensureAuthor: vi.fn(async (name) => name),
  ensurePublisher: vi.fn(async (name) => name),
  getAttributeOptionsForForm: vi.fn(async () => []),
  getAppSetting: vi.fn(async () => 'hide'),
  adminUpdateAppSetting: vi.fn(async () => ({})),
  adminUpdateOrderStatus: vi.fn(),
  uploadR2File: vi.fn(),
  adminGetDirectory: vi.fn(async (kind) => [
    {
      id: `${kind}-1`,
      name_ar: kind === 'publisher' ? 'دار ابن حزم' : 'ابن قيم الجوزية',
      normalized_name: 'x',
      bio: null,
      book_count: 2,
    },
  ]),
  adminUpdateDirectoryBio: vi.fn(async () => ({})),
  deleteR2Object: vi.fn(),
}));

vi.mock('../../lib/supabase', () => ({
  supabase: {
    auth: {
      mfa: { listFactors: async () => ({ data: { totp: [], phone: [] }, error: null }) },
      updateUser: async () => ({ data: {}, error: null }),
    },
  },
  SUPABASE_ENABLED: true,
  supabaseErrorHint: () => 'mock hint',
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: vi.fn(() => ({
    supabaseEnabled: true,
    session: { access_token: 'test-token' },
    profile: { email: 'admin@test.ma' },
    loading: false,
    isAdmin: true,
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
  })),
}));

const { mockNavigate, mockShow, mockState } = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
  mockShow: vi.fn(),
  mockState: { outBooks: null },
}));

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useParams: () => ({}),
    Link: ({ to, children, ...rest }) => (
      <a href={typeof to === 'string' ? to : '#'} {...rest}>
        {children}
      </a>
    ),
  };
});

vi.mock('../../components/Toast', () => ({
  useToast: () => ({ show: mockShow }),
}));

const { default: Dashboard } = await import('./Dashboard');
const { default: BooksAdmin } = await import('./BooksAdmin');
const { default: PageHeader } = await import('../../components/admin/PageHeader');
const { default: Settings } = await import('./Settings');
const { default: AdminLogin } = await import('./AdminLogin');
const { default: BookForm } = await import('./BookForm');
const { default: DirectoryAdmin } = await import('./DirectoryAdmin');

afterEach(() => {
  cleanup();
  mockState.outBooks = null;
});

describe('PageHeader', () => {
  it('renders Amiri title, crumbs and actions', () => {
    render(
      <PageHeader
        title="العنوان"
        description="الوصف"
        crumbs={[{ label: 'لوحة التحكم', to: '/admin/dashboard' }, { label: 'الحالية' }]}
        actions={<button>زر</button>}
      />
    );
    expect(screen.getByRole('heading', { name: 'العنوان' })).toBeTruthy();
    expect(screen.getByText('الوصف')).toBeTruthy();
    expect(screen.getByText('لوحة التحكم')).toBeTruthy();
    expect(screen.getByText('زر')).toBeTruthy();
  });
});

describe('Dashboard (reorganized)', () => {
  it('shows stats, attention zone and settings zone', async () => {
    render(<Dashboard />);
    // stats
    expect(await screen.findByText('إجمالي الكتب')).toBeTruthy();
    // attention zone: grouped cards keep the pending order, low-stock book and 2FA nudge
    expect(await screen.findByText('يحتاج انتباهك')).toBeTruthy();
    expect((await screen.findAllByText('طلبات قيد المعالجة')).length).toBeGreaterThan(1);
    expect(await screen.findByText('قارب على النفاد')).toBeTruthy();
    expect(await screen.findByText(/لديك 1 طلب قيد المعالجة/)).toBeTruthy();
    expect(await screen.findByText(/كتاب متوفر/)).toBeTruthy();
    // quick actions (settings lives on its own page now)
    expect(await screen.findByText('إجراءات سريعة')).toBeTruthy();
    expect(await screen.findByText('الإعدادات ⚙️')).toBeTruthy();
    // 2FA nudge in attention zone links to settings
    expect((await screen.findAllByText(/التحقق بخطوتين/)).length).toBeGreaterThanOrEqual(1);
    // recent orders
    expect(await screen.findByText('زبون اختبار')).toBeTruthy();
  });

  it('shows three items per group and the rest in a dialog', async () => {
    mockState.outBooks = Array.from({ length: 5 }, (_, i) => ({
      id: `out-${i}`,
      title_ar: `كتاب نافد ${i + 1}`,
      stock_qty: 0,
      is_active: true,
      is_out_of_stock: true,
    }));
    render(<Dashboard />);
    expect(await screen.findByText('نفد المخزون')).toBeTruthy();
    expect(screen.getAllByText(/كتاب نافد/)).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: /عرض الكل \(5\)/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByText(/كتاب نافد/)).toHaveLength(5);
  });
});

describe('Settings (sensitive area, separate page)', () => {
  it('groups password, 2FA and store settings away from the overview', async () => {
    render(<Settings />);
    expect(await screen.findByText('الإعدادات ⚙️')).toBeTruthy();
    expect(await screen.findByText('أمان الحساب')).toBeTruthy();
    expect(await screen.findByText(/تغيير كلمة المرور/)).toBeTruthy();
    // Store settings live on their own tab now.
    fireEvent.mouseDown(await screen.findByRole('tab', { name: 'إعدادات المتجر' }));
    expect(await screen.findByText(/إظهار الكمية \(افتراضي\)/)).toBeTruthy();
    expect(await screen.findByText(/عدد الكتب في الصف/)).toBeTruthy();
    expect(await screen.findByRole('heading', { name: 'إعدادات المتجر' })).toBeTruthy();
    // Identity moved here from the content editor.
    fireEvent.mouseDown(await screen.findByRole('tab', { name: 'الهوية والعلامة' }));
    expect(await screen.findByText('هوية المتجر')).toBeTruthy();
    // 2FA enroll CTA (no factor enrolled in mock)
    fireEvent.mouseDown(await screen.findByRole('tab', { name: 'الحساب والأمان' }));
    expect(await screen.findByText(/تفعيل بخطوتين/)).toBeTruthy();
  });
});

describe('AdminLogin', () => {
  it('renders the login form for logged-out admins', async () => {
    const { useAuth } = await import('../../context/AuthContext');
    useAuth.mockReturnValue({
      supabaseEnabled: true,
      session: null,
      profile: null,
      loading: false,
      isAdmin: false,
      signIn: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn(),
    });
    render(<AdminLogin />);
    expect(await screen.findByText('تسجيل الدخول')).toBeTruthy();
    expect(await screen.findByText('نسيت كلمة المرور؟')).toBeTruthy();
  });

  it('renders a logout button for logged-in non-admins', async () => {
    const { useAuth } = await import('../../context/AuthContext');
    useAuth.mockReturnValue({
      supabaseEnabled: true,
      session: { access_token: 't' },
      profile: { email: 'user@test.ma' },
      loading: false,
      isAdmin: false,
      signIn: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn(),
    });
    render(<AdminLogin />);
    expect(await screen.findByText('تسجيل الخروج')).toBeTruthy();
  });
});

describe('BookForm (new book)', () => {
  it('renders all sections without crashing', async () => {
    render(<BookForm />);
    expect(await screen.findByText('إضافة كتاب جديد 📚')).toBeTruthy();
    expect(await screen.findByText('معلومات الكتاب')).toBeTruthy();
    expect((await screen.findAllByText('بيانات الطبعة')).length).toBeGreaterThanOrEqual(1);
    expect(await screen.findByText(/إخفاء «بيانات الطبعة» من صفحة الكتاب/)).toBeTruthy();
    expect(screen.queryByLabelText('المخزون (عدد النسخ)')).toBeNull();
    expect(await screen.findByText(/صور الكتاب/)).toBeTruthy();
    expect(await screen.findByText('الحالة والعرض')).toBeTruthy();
    expect(await screen.findByText('نشر الكتاب')).toBeTruthy();
  });
});

describe('DirectoryAdmin', () => {
  it('lists authors with their book counts and opens the bio editor', async () => {
    render(<DirectoryAdmin />);
    expect((await screen.findAllByText('المؤلفون والناشرون')).length).toBeGreaterThanOrEqual(1);
    expect((await screen.findAllByText('ابن قيم الجوزية')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByLabelText('نبذة')).toBeTruthy();
  });
});

describe('BooksAdmin (responsive + filters)', () => {
  it('renders search, filters, badges and links stock management separately', async () => {
    render(<BooksAdmin />);
    expect(await screen.findByPlaceholderText(/ابحث بالعنوان/)).toBeTruthy();
    expect(await screen.findByText('كل التصنيفات')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('التصنيف'));
    expect(await screen.findByText('العقيدة والتوحيد')).toBeTruthy();
    expect(await screen.findAllByText('كتاب متوفر')).not.toHaveLength(0);
    expect(await screen.findAllByText('كتاب نافد')).not.toHaveLength(0);
    // low-stock + out-of-stock badges
    expect(await screen.findAllByText('3')).not.toHaveLength(0);
    expect(await screen.findAllByText('نفد')).not.toHaveLength(0);
    expect(screen.queryByLabelText('زيادة المخزون')).toBeNull();
    expect(screen.queryByLabelText('نقص المخزون')).toBeNull();
    expect(await screen.findAllByText('إدارة')).not.toHaveLength(0);
    // match count line
    expect(await screen.findByText('2 كتاب')).toBeTruthy();
  });
});
