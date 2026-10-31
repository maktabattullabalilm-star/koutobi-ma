import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = vi.fn();

vi.mock('../../lib/admin', () => ({
  adminStats: vi.fn(async () => ({ books: 2, orders: 1, pending: 1, revenue: 100 })),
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
  adminGetBooks: vi.fn(async () => [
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
  ]),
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

const { mockNavigate, mockShow } = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
  mockShow: vi.fn(),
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

afterEach(cleanup);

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
    // attention zone: pending order + low-stock book + 2FA nudge
    expect(await screen.findByText('يحتاج انتباهك')).toBeTruthy();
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
    expect(screen.queryByLabelText('المخزون (عدد النسخ)')).toBeNull();
    expect(await screen.findByText(/صور الكتاب/)).toBeTruthy();
    expect(await screen.findByText('الحالة والعرض')).toBeTruthy();
    expect(await screen.findByText('نشر الكتاب')).toBeTruthy();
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
