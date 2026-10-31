import { useEffect, useState } from 'react';
import {
  ExternalLink,
  Eye,
  EyeOff,
  GripVertical,
  LayoutTemplate,
  Megaphone,
  Monitor,
  Plus,
  Save,
  Settings2,
  ShoppingBag,
  Star,
  Trash2,
} from 'lucide-react';
import { adminSaveStorefrontContent, getStorefrontContent } from '../../lib/storefrontContent';
import { normalizeHeroSlides, validateHeroContent } from '../../lib/hero';
import { useToast } from '../../components/Toast';
import PageHeader from '../../components/admin/PageHeader';
import HeroEditor from '../../components/admin/HeroEditor';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';

const PAGES = [
  {
    label: 'الصفحة الرئيسية',
    icon: LayoutTemplate,
    keys: [
      'home_hero',
      'home_categories',
      'home_newest',
      'home_featured',
      'home_how',
      'home_features',
      'home_testimonials',
      'home_cta',
    ],
  },
  { label: 'صفحة المنتج', icon: Monitor, keys: ['product_page'] },
  { label: 'نصوص الشراء', icon: ShoppingBag, keys: ['catalog', 'cart', 'checkout', 'thankyou'] },
  { label: 'عناصر عامة', icon: Megaphone, keys: ['announcement', 'footer'] },
];

const META = {
  home_hero: {
    title: 'واجهة الصفحة',
    hint: 'شرائح متعددة تتبدّل تلقائياً: النصوص والألوان والكتب المختارة لكل شريحة.',
  },
  home_categories: { title: 'التصنيفات الشائعة', hint: 'العنوان والوصف فوق بطاقات التصنيفات.' },
  home_newest: { title: 'أحدث الإصدارات', hint: 'عنوان ووصف قسم الكتب الجديدة.' },
  home_featured: { title: 'الأكثر مبيعاً', hint: 'عنوان ووصف قسم الكتب المميزة.' },
  home_how: { title: 'كيف أطلب؟', hint: 'عنوان القسم والخطوات الثلاث التي تشرح الشراء.' },
  home_features: { title: 'مزايا المتجر', hint: 'البطاقات الأربع: الدفع، التوصيل، الكتب، والدعم.' },
  home_testimonials: {
    title: 'آراء العملاء',
    hint: 'أضف آراء العملاء مع التقييم وشارة الشراء الموثّق. فعّل «القسم ظاهر للزوار» ليظهر في الصفحة الرئيسية.',
  },
  home_cta: { title: 'الدعوة الأخيرة', hint: 'الكتلة الخضراء في أسفل الصفحة الرئيسية.' },
  product_page: { title: 'صفحة المنتج', hint: 'الأزرار والعناوين والرسائل الثابتة بجانب كل كتاب.' },
  catalog: { title: 'صفحة الكتب', hint: 'الجملة التعريفية أعلى قائمة الكتب.' },
  cart: { title: 'سلة التسوق', hint: 'الجملة التعريفية أعلى السلة.' },
  checkout: {
    title: 'إتمام الطلب',
    hint: 'عنوان وملاحظات الدفع عند الاستلام ورسالة التوصيل.',
  },
  thankyou: { title: 'صفحة الشكر', hint: 'رسالة التأكيد والملاحظة بعد إتمام الطلب.' },
  announcement: { title: 'الشريط العلوي', hint: 'الرسائل المتحركة أعلى جميع صفحات المتجر.' },
  footer: { title: 'التذييل', hint: 'قسم التواصل والنبذة وملاحظة التوصيل في أسفل جميع الصفحات.' },
};

const FIELD_LABELS = {
  badge: 'النص القصير فوق العنوان',
  title: 'العنوان',
  description: 'الوصف',
  shop_label: 'نص زر التسوق',
  how_label: 'نص زر كيف أطلب',
  link_label: 'رابط عرض الكل',
  whatsapp_label: 'نص زر واتساب',
  note: 'النص الصغير أسفل الأزرار',
  price_badge: 'شارة السعر',
  tax_note: 'ملاحظة السعر والتوصيل',
  add_label: 'زر أضف للسلة',
  buy_label: 'زر اطلب الآن',
  support: 'رسالة الدعم',
  details_title: 'عنوان التفاصيل',
  specs_title: 'عنوان بيانات الطبعة',
  related_title: 'عنوان الكتب المشابهة',
  contact_title: 'عنوان التواصل',
  contact_description: 'وصف التواصل',
  about: 'نبذة عن المتجر',
  shipping_note: 'ملاحظة التوصيل',
  copyright: 'سطر حقوق النشر (اتركه فارغاً لاستخدام اسم المتجر)',
  tagline: 'الجملة التعريفية',
  cod_title: 'عنوان الدفع عند الاستلام',
  cod_note: 'ملاحظة الدفع عند الاستلام',
  delivery_note: 'رسالة التوصيل',
  message: 'رسالة التأكيد',
};

function isLong(name, value) {
  return /description|support|about|note|tax|text/.test(name) || String(value || '').length > 70;
}

function CopyField({ name, value, onChange }) {
  const isUrl = name === 'logo_url';
  const props = {
    value: value || '',
    dir: isUrl ? 'ltr' : 'rtl',
    onChange: (event) => onChange(event.target.value),
    className: `mt-1.5 bg-white ${isUrl ? 'text-left' : ''}`,
  };
  return (
    <label className="block">
      <span className="text-sm font-semibold text-ink">{FIELD_LABELS[name] || name}</span>
      {isLong(name, value) ? <Textarea {...props} rows={3} /> : <Input {...props} />}
    </label>
  );
}

function itemSchema(sectionKey, listKey) {
  if (listKey === 'stats')
    return [
      ['value', 'الرقم أو القيمة'],
      ['label', 'الوصف'],
    ];
  if (listKey === 'messages') return [['message', 'الرسالة']];
  if (sectionKey === 'home_testimonials')
    return [
      ['name', 'اسم العميل'],
      ['rating', 'التقييم'],
      ['text', 'نص الرأي'],
      ['verified', 'شراء موثّق'],
    ];
  return [
    ['title', 'العنوان'],
    ['description', 'الوصف'],
  ];
}

function emptyItem(sectionKey, schema) {
  if (sectionKey === 'home_testimonials') return { name: '', rating: 5, text: '', verified: false };
  return Object.fromEntries(schema.map(([key]) => [key, '']));
}

function RatingPicker({ value, onChange }) {
  const rating = Math.min(5, Math.max(1, Number(value) || 5));
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1" role="group" aria-label="التقييم">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          aria-label={`${star} من 5`}
          aria-pressed={rating === star}
          onClick={() => onChange(star)}
          className="rounded p-0.5 transition hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          <Star
            size={22}
            aria-hidden="true"
            className={star <= rating ? 'fill-amber-400 text-amber-400' : 'text-gray-300'}
          />
        </button>
      ))}
      <span className="ms-1 text-xs font-bold text-soft">{rating} من 5</span>
    </div>
  );
}

function ListEditor({ sectionKey, listKey, value, onChange }) {
  const schema = itemSchema(sectionKey, listKey);
  const items = listKey === 'messages' ? value.map((message) => ({ message })) : value;
  const update = (next) => onChange(listKey === 'messages' ? next.map((item) => item.message) : next);
  const title = {
    stats: 'الأرقام الظاهرة',
    items: sectionKey === 'home_testimonials' ? 'آراء العملاء' : 'البطاقات الظاهرة',
    messages: 'رسائل الشريط',
  }[listKey];
  return (
    <div className="rounded-lg border border-line bg-gray-50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h3 className="font-bold text-ink">{title}</h3>
          <p className="mt-0.5 text-xs text-soft">اسحب الترتيب بالأسهم أو أضف واحذف العناصر.</p>
        </div>
        <span className="rounded-full bg-white px-2 py-1 text-xs font-bold text-soft">{items.length}</span>
      </div>
      <div className="space-y-3">
        {items.map((item, index) => (
          <div key={index} className="rounded-md border border-line bg-white p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-bold text-soft">
              <GripVertical size={16} /> عنصر {index + 1}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {schema.map(([key, label]) => {
                if (key === 'rating') {
                  return (
                    <div key={key}>
                      <span className="text-xs font-semibold text-soft">{label}</span>
                      <RatingPicker
                        value={item.rating}
                        onChange={(rating) => {
                          const next = [...items];
                          next[index] = { ...item, rating };
                          update(next);
                        }}
                      />
                    </div>
                  );
                }
                if (key === 'verified') {
                  return (
                    <div key={key} className="flex items-center gap-2 pt-5">
                      <Switch
                        id={`testimonial-verified-${index}`}
                        aria-label={label}
                        checked={Boolean(item.verified)}
                        onCheckedChange={(verified) => {
                          const next = [...items];
                          next[index] = { ...item, verified };
                          update(next);
                        }}
                      />
                      <label
                        htmlFor={`testimonial-verified-${index}`}
                        className="cursor-pointer text-sm font-semibold text-ink"
                      >
                        {label}
                      </label>
                    </div>
                  );
                }
                return (
                  <label key={key} className={key === 'text' || key === 'description' ? 'sm:col-span-2' : ''}>
                    <span className="text-xs font-semibold text-soft">{label}</span>
                    {isLong(key, item[key]) ? (
                      <Textarea
                        dir={listKey === 'stats' && key === 'value' ? 'ltr' : 'rtl'}
                        value={item[key] || ''}
                        onChange={(e) => {
                          const next = [...items];
                          next[index] = { ...item, [key]: e.target.value };
                          update(next);
                        }}
                        rows={3}
                        className="mt-1 bg-gray-50"
                      />
                    ) : (
                      <Input
                        dir={listKey === 'stats' && key === 'value' ? 'ltr' : 'rtl'}
                        value={item[key] || ''}
                        onChange={(e) => {
                          const next = [...items];
                          next[index] = { ...item, [key]: e.target.value };
                          update(next);
                        }}
                        className="mt-1 bg-gray-50"
                      />
                    )}
                  </label>
                );
              })}
            </div>
            <div className="mt-3 flex items-center gap-1 border-t border-line pt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={index === 0}
                onClick={() => {
                  const next = [...items];
                  [next[index - 1], next[index]] = [next[index], next[index - 1]];
                  update(next);
                }}
              >
                تحريك لأعلى
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={index === items.length - 1}
                onClick={() => {
                  const next = [...items];
                  [next[index], next[index + 1]] = [next[index + 1], next[index]];
                  update(next);
                }}
              >
                تحريك لأسفل
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="ms-auto text-danger hover:text-danger"
                onClick={() => update(items.filter((_, i) => i !== index))}
              >
                <Trash2 size={15} /> حذف
              </Button>
            </div>
          </div>
        ))}
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-3"
        onClick={() => update([...items, emptyItem(sectionKey, schema)])}
      >
        <Plus size={15} /> إضافة عنصر
      </Button>
    </div>
  );
}

export default function StorefrontContent({ initialSection = '' }) {
  const { show } = useToast();
  const [sections, setSections] = useState(null);
  const initialPageIndex = Math.max(
    0,
    PAGES.findIndex((item) => item.keys.includes(initialSection))
  );
  const [pageIndex, setPageIndex] = useState(initialPageIndex);
  const [activeKey, setActiveKey] = useState(initialSection || PAGES[initialPageIndex].keys[0]);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  useEffect(() => {
    getStorefrontContent()
      .then(setSections)
      .catch((error) => setLoadError(error?.message || 'تعذّر تحميل محتوى المتجر'));
  }, []);
  if (loadError) {
    return (
      <div
        role="alert"
        className="rounded-md border border-danger/30 bg-rose-50 px-4 py-3 text-sm text-danger"
      >
        {loadError}
        <button type="button" onClick={() => window.location.reload()} className="ms-2 font-bold underline">
          إعادة المحاولة
        </button>
      </div>
    );
  }
  if (!sections) return <div className="py-16 text-center text-sm text-soft">جارٍ تحميل محتوى المتجر…</div>;

  const isReviewsPage = initialSection === 'home_testimonials' && activeKey === 'home_testimonials';
  const page = PAGES[pageIndex];
  const section = sections[activeKey];
  const meta = META[activeKey];
  const change = (patch) =>
    setSections((current) => ({ ...current, [activeKey]: { ...current[activeKey], ...patch } }));
  const changeContent = (name, value) => change({ content: { ...section.content, [name]: value } });
  const selectPage = (index) => {
    setPageIndex(index);
    setActiveKey(PAGES[index].keys[0]);
  };
  const save = async () => {
    if (activeKey === 'home_hero') {
      const heroError = validateHeroContent(section.content);
      if (heroError) {
        show(heroError, 'error');
        return;
      }
    }
    if (activeKey === 'home_hero') {
      const heroError = validateHeroContent(section.content);
      if (heroError) {
        show(heroError, 'error');
        return;
      }
    }
    setSaving(true);
    try {
      const payload =
        activeKey === 'home_hero' ? { slides: normalizeHeroSlides(section.content) } : section.content;
      await adminSaveStorefrontContent(activeKey, payload, section.visible);
      show('تم حفظ هذا القسم — التغيير ظاهر في المتجر الآن ✓');
    } catch (error) {
      show(error.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title={isReviewsPage ? 'آراء العملاء' : 'محتوى المتجر'}
        description={
          isReviewsPage
            ? 'أضف آراء العملاء وعدّلها، ثم فعّل ظهور القسم في الصفحة الرئيسية.'
            : 'اختر مكاناً في المتجر، عدّل النصوص الظاهرة فيه، ثم احفظ.'
        }
        crumbs={[
          { label: 'لوحة التحكم', to: '/admin/dashboard' },
          ...(isReviewsPage ? [{ label: 'آراء العملاء' }] : [{ label: 'محتوى المتجر' }]),
        ]}
        actions={
          <Button asChild variant="outline">
            <a href="/" target="_blank" rel="noreferrer noopener">
              <ExternalLink size={16} /> معاينة المتجر
            </a>
          </Button>
        }
      />
      <div className="overflow-hidden rounded-xl border border-line bg-white shadow-card">
        <div className="border-b border-line bg-brand-pale/50 p-4">
          <p className="text-xs font-bold tracking-wide text-brand">خريطة المحتوى</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {PAGES.map((item, index) => {
              const Icon = item.icon;
              return (
                <Button
                  key={item.label}
                  variant={index === pageIndex ? 'default' : 'outline'}
                  onClick={() => selectPage(index)}
                >
                  <Icon size={16} /> {item.label}
                </Button>
              );
            })}
          </div>
          <div className="mt-4 flex flex-col gap-3 rounded-lg border border-brand/20 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs leading-6 text-soft">
              اسم المتجر والشعار والألوان وروابط التواصل صارت في{' '}
              <b className="text-ink">الإعدادات ← الهوية والعلامة</b>، مع بيانات البحث والقانونية.
            </p>
            <Button asChild variant="outline" size="sm" className="shrink-0">
              <a href="/admin/settings">
                <Settings2 size={15} /> فتح الإعدادات
              </a>
            </Button>
          </div>
        </div>
        <div className="grid lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="border-b border-line bg-gray-50/70 p-3 lg:border-b-0 lg:border-e">
            {page.keys.map((key) => {
              const item = sections[key];
              const active = key === activeKey;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveKey(key)}
                  className={`mb-1 w-full rounded-lg p-3 text-start transition ${active ? 'bg-white shadow-sm ring-1 ring-brand/20' : 'hover:bg-white'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-sm font-bold ${active ? 'text-brand' : 'text-ink'}`}>
                      {META[key].title}
                    </span>
                    {item.visible ? (
                      <Eye size={15} className="text-brand" />
                    ) : (
                      <EyeOff size={15} className="text-soft" />
                    )}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-5 text-soft">{META[key].hint}</p>
                </button>
              );
            })}
          </aside>
          <section className="min-w-0 p-5 sm:p-7">
            <div className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-xs font-bold tracking-wide text-brand">{page.label}</p>
                <h2 className="mt-1 font-display text-2xl font-bold text-ink">{meta.title}</h2>
                <p className="mt-1 max-w-xl text-sm leading-6 text-soft">{meta.hint}</p>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-line bg-gray-50 px-3 py-2">
                <Switch
                  checked={section.visible}
                  onCheckedChange={(visible) => change({ visible })}
                  id="section-visible"
                />
                <label htmlFor="section-visible" className="cursor-pointer text-sm font-semibold text-ink">
                  {section.visible ? 'القسم ظاهر للزوار' : 'القسم مخفي عن الزوار'}
                </label>
              </div>
            </div>
            <div className="mt-6 space-y-5">
              {activeKey === 'home_hero' ? (
                <HeroEditor content={section.content} onChange={(content) => change({ content })} />
              ) : (
                <>
                  {Object.entries(section.content)
                    .filter(([key]) => !['items', 'stats', 'messages'].includes(key))
                    .map(([key, value]) => (
                      <CopyField
                        key={key}
                        name={key}
                        value={value}
                        onChange={(value) => changeContent(key, value)}
                      />
                    ))}
                  {['stats', 'items', 'messages']
                    .filter((key) => Array.isArray(section.content[key]))
                    .map((key) => (
                      <ListEditor
                        key={key}
                        sectionKey={activeKey}
                        listKey={key}
                        value={section.content[key]}
                        onChange={(value) => changeContent(key, value)}
                      />
                    ))}
                </>
              )}
            </div>
            <div className="sticky bottom-0 -mx-5 mt-8 border-t border-line bg-white/95 px-5 py-4 backdrop-blur sm:-mx-7 sm:px-7">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-soft">التغييرات غير منشورة حتى تضغط حفظ.</p>
                <Button onClick={save} disabled={saving}>
                  <Save size={16} /> {saving ? 'جارٍ الحفظ…' : 'حفظ هذا القسم'}
                </Button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
