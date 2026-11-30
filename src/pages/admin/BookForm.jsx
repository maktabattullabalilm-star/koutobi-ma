import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  adminCreateBook,
  adminCreateBookImage,
  adminCreateWork,
  adminDeleteBookImage,
  adminGetBook,
  adminGetBookImages,
  adminGetBooks,
  adminGetWorkEditions,
  adminLinkBooks,
  adminUnlinkBook,
  adminUpdateBook,
  adminUpdateBookImage,
  deleteR2Object,
  ensureAuthor,
  ensurePublisher,
  getAttributeOptionsForForm,
  getAuthorsForForm,
  getCategoriesForForm,
  getPublishersForForm,
  uploadR2File,
} from '../../lib/admin';
import { buildCategoryTree, flattenCategoryTree, normalizeCategoryRows } from '../../lib/catalog';
import { blobToBase64, IMAGE_MAX_COUNT, coverVariantKeys } from '../../lib/images';
import { validateBook } from '../../lib/validators';
import { pluralImg, useGallery } from '../../hooks/useGallery';
import { useToast } from '../../components/Toast';
import { Spinner } from '@/components/ui/spinner';
import {
  IconBook,
  IconCamera,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconCopy,
  IconEye,
  IconImage,
  IconLayers,
  IconStar,
  IconTrash,
} from '../../components/icons';
import PageHeader from '../../components/admin/PageHeader';
import BookCover from '../../components/BookCover';
import BookSearchPicker from '../../components/admin/BookSearchPicker';
import MarkdownField from '../../components/admin/MarkdownField';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const EMPTY = {
  title_ar: '',
  subtitle_ar: '',
  author_ar: '',
  publisher_ar: '',
  category: '',
  categories: [],
  price: '',
  old_price: '',
  description_ar: '',
  pages: '',
  size_ar: '',
  binding_ar: '',
  paper_ar: '',
  edition_ar: '',
  isbn: '',
  cover_image: '',
  work_id: null,
  show_quantity: 'inherit',
  hide_specs: false,
  is_new: true,
  is_featured: false,
  is_active: true,
};

const FORM_TABS = [
  { id: 'sec-info', label: 'المعلومات' },
  { id: 'sec-edition', label: 'بيانات الطبعة' },
  { id: 'sec-gallery', label: 'الصور' },
  { id: 'sec-works', label: 'الطبعات' },
  { id: 'sec-status', label: 'النشر' },
];

export default function BookForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const { session } = useAuth();
  const { show } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState(EMPTY);
  // Gallery working set lives in a hook (images, staging, drop/paste/URL).
  const {
    images,
    originalImages,
    urlInput,
    setUrlInput,
    staging,
    dragging,
    setDragging,
    fileRef,
    cameraRef,
    resetGallery,
    markPrimary,
    moveImage,
    removeImage,
    copyUrl,
    stageFiles,
    onDropImages,
    onPasteImages,
    addUrlImage,
  } = useGallery();
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [cats, setCats] = useState([]);
  const [paperOpts, setPaperOpts] = useState([]);
  const [bindingOpts, setBindingOpts] = useState([]);
  const [sizeOpts, setSizeOpts] = useState([]);
  const [authors, setAuthors] = useState([]);
  const [publishers, setPublishers] = useState([]);
  // Linked editions: the siblings of this book's work. Bounded by the work, never the whole
  // catalogue — the picker searches server-side, one page at a time.
  const [editions, setEditions] = useState([]);
  const [workTitle, setWorkTitle] = useState('');
  const [workBusy, setWorkBusy] = useState(false);

  // Depth-first category list with indentation — works for any tree depth.
  const catOptions = useMemo(() => {
    const options = flattenCategoryTree(buildCategoryTree(cats)).map((c) => ({
      value: c.name_ar,
      label: `${'— '.repeat(c.depth || 0)}${c.name_ar}`,
    }));
    if (form.category && !options.some((o) => o.value === form.category)) {
      options.push({ value: form.category, label: form.category });
    }
    return options;
  }, [cats, form.category]);

  useEffect(() => {
    // Fetch dropdown options (public reads — no admin check needed)
    Promise.all([
      getCategoriesForForm(),
      getAttributeOptionsForForm('paper'),
      getAttributeOptionsForForm('binding'),
      getAttributeOptionsForForm('size'),
      getAuthorsForForm(),
      getPublishersForForm(),
    ])
      .then(([c, p, b, s, a, publishersList]) => {
        const categoryRows = normalizeCategoryRows(c);
        setCats(categoryRows);
        setPaperOpts(p);
        setBindingOpts(b);
        setSizeOpts(s);
        setAuthors(a);
        setPublishers(publishersList);
      })
      .catch((err) => {
        // No invented option lists: the form stays usable with free text and
        // tells the admin the database read failed.
        setCats([]);
        setPaperOpts([]);
        setBindingOpts([]);
        setSizeOpts([]);
        setAuthors([]);
        setPublishers([]);
        show(err?.message || 'تعذّر تحميل خيارات الكتاب — تحقّق من الاتصال وأعد المحاولة', 'error');
      });

    if (!isEdit) {
      setForm({ ...EMPTY, cover_image: '' });
      return;
    }
    Promise.all([adminGetBook(id), adminGetBookImages(id)])
      .then(async ([b, imgs]) => {
        if (!b) {
          show('الكتاب غير موجود', 'error');
          navigate('/admin/books');
          return;
        }
        const { stock_qty: _stockQty, is_out_of_stock: _outOfStock, ...bookFields } = b;
        setForm({
          ...EMPTY,
          ...bookFields,
          price: b.price ?? '',
          old_price: b.old_price ?? '',
          pages: b.pages ?? '',
          categories:
            Array.isArray(b.categories) && b.categories.length
              ? b.categories
              : b.category
                ? [b.category]
                : [],
        });
        const rows = imgs || [];
        resetGallery(rows);
        if (b.work_id) {
          setWorkTitle(b.title_ar || '');
          // Bounded: only this work's siblings, never the whole catalogue.
          setEditions(await adminGetWorkEditions(b.work_id, b.id));
        }
      })
      .catch((e) => show(e.message, 'error'))
      .finally(() => setLoading(false));
  }, [id, isEdit, navigate, resetGallery, show]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  // One page of books for the editions picker — never the whole catalogue (461 rows today).
  const searchBooksPage = useCallback(async ({ q, page, pageSize }) => {
    const rows = (await adminGetBooks({ page, pageSize, q })) || [];
    return { rows, total: rows.total ?? rows.length };
  }, []);

  // ---- Linked editions ----------------------------------------------------
  // Linking writes immediately rather than waiting for Save: it is a relationship between
  // existing rows, not a field of this book, and a new book must be saved before it has an id.
  const linkEdition = async (otherId) => {
    if (!id) {
      show('احفظ الكتاب أولاً ثم اربط طبعاته', 'error');
      return;
    }
    setWorkBusy(true);
    try {
      let workId = form.work_id;
      if (!workId) {
        const work = await adminCreateWork(form.title_ar || 'مجموعة طبعات');
        workId = work.id;
        await adminLinkBooks(workId, [id]);
        setForm((f) => ({ ...f, work_id: workId }));
        setWorkTitle(work.title_ar);
      }
      await adminLinkBooks(workId, [otherId]);
      setEditions(await adminGetWorkEditions(workId, id));
      show('تم ربط الطبعة ✓');
    } catch (err) {
      show(err.message, 'error');
    } finally {
      setWorkBusy(false);
    }
  };

  const unlinkEdition = async (otherId) => {
    setWorkBusy(true);
    try {
      await adminUnlinkBook(otherId);
      // Unlinking may dissolve the work (fewer than two members left).
      const fresh = await adminGetBook(id);
      const workId = fresh?.work_id || null;
      setForm((f) => ({ ...f, work_id: workId }));
      if (!workId) setWorkTitle('');
      setEditions(workId ? await adminGetWorkEditions(workId, id) : []);
      show('تم فصل الطبعة ✓');
    } catch (err) {
      show(err.message, 'error');
    } finally {
      setWorkBusy(false);
    }
  };

  const save = async (e) => {
    e.preventDefault();
    // key → [message, section anchor] so the summary can jump to the field.
    const errs = validateBook(form, { categories: catOptions.map((c) => c.value) });
    setErrors(errs);
    if (Object.keys(errs).length) {
      show('تحقق من الحقول الناقصة', 'error');
      return;
    }

    setSaving(true);
    const price = Number(form.price);
    // R2 keys uploaded during THIS save — deleted again if the save fails (no orphans).
    const uploadedKeys = [];
    try {
      // 1. Upload staged blobs to R2.
      const finalImages = [];
      let n = 0;
      for (const img of images) {
        if (img.blob) {
          const base64 = await blobToBase64(img.blob);
          // Responsive 400/800/1200 WebP variants generated at staging time.
          const variants = [];
          for (const v of img.variants || []) {
            try {
              variants.push({ width: v.width, type: 'image/webp', base64: await blobToBase64(v.blob) });
            } catch {
              /* skip an unreadable variant — the original still uploads */
            }
          }
          const up = await uploadR2File(
            {
              name: `book-${Date.now()}-${n++}.${img.ext || 'jpg'}`,
              type: img.blob.type || 'image/jpeg',
              base64,
            },
            session?.access_token,
            variants
          );
          uploadedKeys.push(up.key, ...(up.variants || []).map((v) => v.key));
          if (img.preview) URL.revokeObjectURL(img.preview);
          finalImages.push({ ...img, url: up.url, r2_key: up.key, blob: undefined, preview: undefined });
        } else {
          finalImages.push(img);
        }
      }
      if (finalImages.length && !finalImages.some((i) => i.is_primary)) {
        finalImages[0] = { ...finalImages[0], is_primary: true };
      }
      const primary = finalImages.find((i) => i.is_primary) || null;

      // 2. Save the book (primary URL mirrored into legacy cover_image).
      // `work_id` is deliberately NOT part of the payload: editions are linked and unlinked
      // from the «الطبعات» section, which writes immediately. Sending the form's copy would
      // overwrite a newer link (or clear it, if the form was opened before a link was made).
      const {
        id: _id,
        created_at: _createdAt,
        updated_at: _updatedAt,
        categories: _categories,
        work_id: _workId,
        ...editableForm
      } = form;
      const categories = Array.from(
        new Set([form.category, ...(Array.isArray(form.categories) ? form.categories : [])].filter(Boolean))
      );
      const payload = {
        ...editableForm,
        categories,
        author_ar: await ensureAuthor(form.author_ar),
        publisher_ar: await ensurePublisher(form.publisher_ar),
        price,
        old_price: form.old_price === '' ? null : Number(form.old_price),
        pages: form.pages === '' ? null : Number(form.pages),
        show_quantity: form.show_quantity,
        hide_specs: !!form.hide_specs,
        cover_image: primary?.url || '',
        is_new: !!form.is_new,
        is_featured: !!form.is_featured,
        is_active: !!form.is_active,
      };

      let bookId = id;
      if (isEdit) {
        await adminUpdateBook(id, payload);
      } else {
        const created = await adminCreateBook(payload);
        bookId = created.id;
      }

      // 3. Sync gallery rows.
      if (isEdit) {
        const currIds = new Set(finalImages.filter((i) => i.id).map((i) => i.id));
        const r2Failures = [];
        for (const orig of originalImages) {
          if (!orig.id || currIds.has(orig.id)) continue;
          await adminDeleteBookImage(orig.id);
          if (orig.r2_key) {
            // Remove the original AND its derived variants (1.3.5) — otherwise
            // R2 keeps three orphaned WebPs for every removed cover.
            for (const key of [orig.r2_key, ...coverVariantKeys(orig.r2_key)]) {
              try {
                await deleteR2Object(key, session?.access_token);
              } catch {
                r2Failures.push(key);
              }
            }
          }
        }
        let pos = 0;
        for (const img of finalImages) {
          if (!img.id) {
            await adminCreateBookImage({
              book_id: bookId,
              url: img.url,
              r2_key: img.r2_key,
              position: pos,
              is_primary: !!img.is_primary,
            });
          } else {
            await adminUpdateBookImage(img.id, { position: pos, is_primary: !!img.is_primary });
          }
          pos += 1;
        }
        if (r2Failures.length) {
          show(`تم الحفظ، لكن تعذّر حذف ${r2Failures.length} صورة قديمة من التخزين`, 'error');
        }
      } else {
        let pos = 0;
        for (const img of finalImages) {
          await adminCreateBookImage({
            book_id: bookId,
            url: img.url,
            r2_key: img.r2_key,
            position: pos,
            is_primary: !!img.is_primary,
          });
          pos += 1;
        }
      }

      show(isEdit ? 'تم حفظ التعديلات ✓' : 'تمت إضافة الكتاب ✓');
      navigate('/admin/books');
    } catch (err) {
      for (const key of uploadedKeys) {
        try {
          await deleteR2Object(key, session?.access_token);
        } catch {
          /* orphan-sweep procedure covers leftovers */
        }
      }
      show(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggle = (k) => () => setForm((f) => ({ ...f, [k]: !f[k] }));
  const check = (k, label) => (
    <label
      className={`flex flex-1 cursor-pointer items-center gap-2 rounded-md border px-3 py-2.5 text-sm font-medium transition ${form[k] ? 'border-brand bg-brand-light text-brand' : 'border-line bg-white text-soft'}`}
    >
      <input type="checkbox" checked={form[k]} onChange={toggle(k)} className="sr-only" />
      <span
        className={`h-3 w-3 rounded-xs border ${form[k] ? 'border-brand bg-brand' : 'border-gray-300 bg-white'}`}
      />
      {label}
    </label>
  );

  const field = (label, name, extra = {}) => {
    const dir = extra.dir || (extra.type === 'number' ? 'ltr' : 'rtl');
    return (
      <Field>
        <FieldLabel htmlFor={name}>{label}</FieldLabel>
        <Input id={name} dir={dir} value={form[name]} onChange={set(name)} {...extra} />
        {errors[name] && <FieldError>{errors[name][0]}</FieldError>}
      </Field>
    );
  };

  const selectField = (label, name, options) => (
    <div>
      <Label htmlFor={name} className="mb-1.5 block">
        {label}
      </Label>
      <Select value={form[name]} onValueChange={(v) => setForm((f) => ({ ...f, [name]: v }))}>
        <SelectTrigger id={name}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={typeof o === 'string' ? o : o.value} value={typeof o === 'string' ? o : o.value}>
              {typeof o === 'string' ? o : o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  const toggleExtraCategory = (name, checked) =>
    setForm((f) => {
      const current = new Set(Array.isArray(f.categories) ? f.categories : []);
      if (checked) current.add(name);
      else current.delete(name);
      if (f.category) current.add(f.category);
      return { ...f, categories: [...current] };
    });

  const extraCategoryOptions = catOptions.filter((o) => o.value !== form.category);

  const directoryField = (label, name, options, listId, placeholder) => (
    <Field>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <Input
        id={name}
        dir="rtl"
        value={form[name]}
        onChange={set(name)}
        list={listId}
        placeholder={placeholder}
      />
      <datalist id={listId}>
        {options.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>
    </Field>
  );

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl py-16 text-center">
        <Spinner className="mx-auto size-10 text-brand" />
        <p className="mt-3 text-sm text-soft">جارٍ تحميل الكتاب…</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={isEdit ? 'تعديل الكتاب ✏️' : 'إضافة كتاب جديد 📚'}
        description="املأ بيانات الكتاب وارفعه ليكون جاهزاً للبيع."
        crumbs={[
          { label: 'لوحة التحكم', to: '/admin/dashboard' },
          { label: 'الكتب', to: '/admin/books' },
          { label: isEdit ? 'تعديل' : 'جديد' },
        ]}
      />

      {/* sticky section tabs */}
      <nav
        className="sticky top-0 z-10 -mx-1 mb-5 flex gap-1 overflow-x-auto bg-gray-50/95 px-1 py-2 backdrop-blur-sm"
        aria-label="أقسام النموذج"
      >
        {FORM_TABS.map((t) => (
          <a
            key={t.id}
            href={`#${t.id}`}
            className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-soft ring-1 ring-inset ring-line transition hover:text-brand hover:ring-brand/40"
          >
            {t.label}
          </a>
        ))}
      </nav>

      <form onSubmit={save} className="mt-6 space-y-6" noValidate>
        {Object.keys(errors).length > 0 && (
          <div className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3" role="alert">
            <p className="text-sm font-bold text-danger">تحقق من الحقول الناقصة:</p>
            <ul className="mt-1.5 space-y-1 text-sm text-danger">
              {Object.entries(errors).map(([key, [msg, section]]) => (
                <li key={key}>
                  <a href={`#${section}`} className="underline decoration-dotted hover:no-underline">
                    {msg} ←
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
        {/* قسم البيانات */}
        <section id="sec-info" className="card scroll-mt-24 border border-line/70 p-5">
          <div className="mb-1 flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-light text-brand">
              <IconBook width={15} height={15} />
            </span>
            <h2 className="admin-section-title">معلومات الكتاب</h2>
          </div>
          <p className="mb-4 text-xs text-soft">البيانات الأساسية التي تظهر في بطاقة الكتاب بالمتجر.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {field('العنوان *', 'title_ar', { placeholder: 'مثال: الداء والدواء' })}
            {field('العنوان الفرعي', 'subtitle_ar', { placeholder: 'اختياري' })}
            {directoryField('المؤلف', 'author_ar', authors, 'author-suggestions', 'مثال: ابن القيم الجوزية')}
            {directoryField(
              'الناشر',
              'publisher_ar',
              publishers,
              'publisher-suggestions',
              'مثال: دار ابن كثير'
            )}
            {selectField('التصنيف *', 'category', catOptions)}
            <div className="sm:col-span-2">
              <Label className="mb-1.5 block">تصنيفات إضافية</Label>
              <p className="mb-2 text-xs text-soft">
                يمكن أن يظهر الكتاب في أكثر من تصنيف. التصنيف الأساسي أعلاه هو المعروض في بطاقة الكتاب.
              </p>
              <div className="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-line bg-gray-50 p-3">
                {extraCategoryOptions.length === 0 ? (
                  <p className="text-xs text-soft">لا توجد تصنيفات أخرى متاحة.</p>
                ) : (
                  extraCategoryOptions.map((o) => (
                    <label key={o.value} className="flex items-center gap-2 text-sm text-ink">
                      <input
                        type="checkbox"
                        checked={(form.categories || []).includes(o.value)}
                        onChange={(e) => toggleExtraCategory(o.value, e.target.checked)}
                        className="h-4 w-4 shrink-0 accent-brand"
                      />
                      <span className="truncate">{o.label}</span>
                    </label>
                  ))
                )}
              </div>
              {errors.categories && <FieldError>{errors.categories[0]}</FieldError>}
            </div>
            {field('السعر (درهم) *', 'price', {
              type: 'number',
              min: 0,
              step: '0.01',
              placeholder: 'مثال: 80',
            })}
            {field('السعر قبل الخصم (اختياري)', 'old_price', {
              type: 'number',
              min: 0,
              step: '0.01',
              placeholder: 'اتركه فارغاً إن لم يوجد خصم',
            })}
            <div className="sm:col-span-2">
              <MarkdownField
                id="description_ar"
                label="الوصف"
                hint="يدعم Markdown: العناوين والقوائم والسطور — كما في صفحة الكتاب."
                value={form.description_ar}
                onChange={set('description_ar')}
                rows={8}
                placeholder={'نبذة عن الكتاب ومحتواه…\n\n## محتوى الكتاب\n- الباب الأول\n- الباب الثاني'}
                aria-label="وصف الكتاب"
              />
            </div>
          </div>
        </section>

        {/* قسم بيانات الطبعة */}
        <section id="sec-edition" className="card scroll-mt-24 border border-line/70 p-5">
          <div className="mb-1 flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-light text-brand">
              <IconLayers width={15} height={15} />
            </span>
            <h2 className="admin-section-title">بيانات الطبعة</h2>
          </div>
          <p className="mb-4 text-xs text-soft">
            مواصفات النسخة المعروضة. إدارة الكميات وسجل الحركات من صفحة إدارة المخزون.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {field('عدد الصفحات', 'pages', {
              type: 'number',
              min: 0,
              max: 1000000,
              placeholder: 'مثال: 480',
            })}
            {field('رقم ISBN', 'isbn', {
              dir: 'ltr',
              className: 'text-left font-mono',
              placeholder: 'مثال: 978-2-7451-...',
            })}
            {field('الطبعة', 'edition_ar', { placeholder: 'مثال: الطبعة الخامسة' })}
            {selectField('الورق', 'paper_ar', paperOpts)}
            {selectField('التجليد', 'binding_ar', bindingOpts)}
            {selectField('المقاس', 'size_ar', sizeOpts)}
            {selectField('إظهار الكمية في المتجر', 'show_quantity', [
              { value: 'inherit', label: 'مثل الإعداد العام للمتجر' },
              { value: 'show', label: 'إظهار الكمية الدقيقة' },
              { value: 'hide', label: 'إخفاء الكمية' },
            ])}
          </div>
          <div className="mt-4 flex flex-wrap gap-3 border-t border-line/70 pt-4">
            {check(
              'hide_specs',
              <span className="flex items-center gap-1.5">
                <IconEye width={14} height={14} /> إخفاء «بيانات الطبعة» من صفحة الكتاب
              </span>
            )}
          </div>
          <p className="mt-2 text-[11px] leading-5 text-soft">
            عند التفعيل لا تظهر بطاقة بيانات الطبعة في صفحة المنتج العامة. الحقول تبقى محفوظة وتظهر هنا وفي
            نموذج التعديل.
          </p>
        </section>

        {/* قسم الصور */}
        <section id="sec-gallery" className="card scroll-mt-24 border border-line/70 p-5">
          <div className="mb-1 flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-light text-brand">
              <IconImage width={15} height={15} />
            </span>
            <h2 className="admin-section-title">صور الكتاب (حتى {IMAGE_MAX_COUNT})</h2>
            {images.length > 0 && (
              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-soft">
                {pluralImg(images.length)}
              </span>
            )}
          </div>
          <p className="mb-4 mt-1 text-xs leading-5 text-soft">
            الصور المختارة من جهازك تُصغَّر تلقائياً ثم تُحفظ في تخزين المتجر عند الحفظ. الصورة الرئيسية تظهر
            في بطاقات المتجر.
          </p>

          {images.length > 0 && (
            <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {images.map((img, ix) => (
                <figure
                  key={img.uid}
                  className={`w-full max-w-[190px] overflow-hidden rounded-md border bg-white ${img.is_primary ? 'border-brand ring-1 ring-brand' : 'border-line'}`}
                >
                  <div className="relative">
                    {img.preview || img.url ? (
                      <img
                        src={img.preview || img.url}
                        alt={`صورة ${ix + 1}`}
                        className="aspect-[3/4] w-full object-cover"
                      />
                    ) : (
                      <div className="flex aspect-[3/4] w-full items-center justify-center bg-gray-50 text-gray-300">
                        <IconBook width={24} height={24} />
                      </div>
                    )}
                    {img.is_primary && (
                      <span className="absolute end-1.5 top-1.5 flex items-center gap-1 rounded-sm bg-brand px-1.5 py-0.5 text-[10px] font-bold text-white">
                        <IconStar filled width={10} height={10} /> الرئيسية
                      </span>
                    )}
                    {img.blob && (
                      <span className="absolute start-1.5 top-1.5 rounded-sm bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-brand-dark">
                        ستُرفع عند الحفظ
                      </span>
                    )}
                  </div>
                  <figcaption className="space-y-1.5 p-2">
                    {img.url ? (
                      <button
                        type="button"
                        onClick={() => copyUrl(img.url)}
                        dir="ltr"
                        title="اضغط لنسخ الرابط"
                        className="flex w-full items-center gap-1 text-left text-[10px] text-soft underline decoration-dotted hover:text-brand"
                      >
                        <IconCopy width={10} height={10} className="shrink-0" />
                        <span className="min-w-0 flex-1 truncate">{img.url}</span>
                      </button>
                    ) : (
                      <span className="block text-[10px] text-soft">معاينة محلية — لم تُرفع بعد</span>
                    )}
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => markPrimary(img.uid)}
                        disabled={img.is_primary}
                        title="اجعلها الصورة الرئيسية"
                        className={`flex h-9 w-9 items-center justify-center rounded-md transition ${img.is_primary ? 'text-brand' : 'text-gray-300 hover:bg-amber-50 hover:text-amber-500'}`}
                        aria-label="صورة رئيسية"
                      >
                        <IconStar filled={img.is_primary} width={16} height={16} />
                      </button>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveImage(img.uid, -1)}
                          disabled={ix === 0}
                          title="تقديم"
                          className="flex h-9 w-9 items-center justify-center rounded-md text-gray-500 transition hover:bg-gray-100 hover:text-ink disabled:opacity-30"
                          aria-label="تقديم"
                        >
                          <IconChevronRight width={14} height={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveImage(img.uid, 1)}
                          disabled={ix === images.length - 1}
                          title="تأخير"
                          className="flex h-9 w-9 items-center justify-center rounded-md text-gray-500 transition hover:bg-gray-100 hover:text-ink disabled:opacity-30"
                          aria-label="تأخير"
                        >
                          <IconChevronLeft width={14} height={14} />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeImage(img.uid)}
                        title="حذف الصورة"
                        className="flex h-9 w-9 items-center justify-center rounded-md text-gray-300 transition hover:bg-rose-50 hover:text-danger"
                        aria-label="حذف الصورة"
                      >
                        <IconTrash width={16} height={16} />
                      </button>
                    </div>
                  </figcaption>
                </figure>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-3">
            {/* Dropzone: click, drag-drop, or paste — no links needed */}
            <div
              role="button"
              tabIndex={0}
              aria-label="أضف صوراً: اختر من جهازك، اسحبها هنا، أو الصقها"
              onClick={() => {
                if (!staging && !saving && images.length < IMAGE_MAX_COUNT) fileRef.current?.click();
              }}
              onKeyDown={(e) => {
                if (
                  (e.key === 'Enter' || e.key === ' ') &&
                  !staging &&
                  !saving &&
                  images.length < IMAGE_MAX_COUNT
                )
                  fileRef.current?.click();
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDropImages}
              onPaste={onPasteImages}
              className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed px-4 py-6 text-center transition ${
                dragging
                  ? 'border-brand bg-brand-pale'
                  : 'border-line bg-gray-50 hover:border-brand/50 hover:bg-brand-pale/50'
              }`}
            >
              <span
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-light text-brand"
                aria-hidden
              >
                <IconImage width={20} height={20} />
              </span>
              <span className="text-sm font-bold text-ink">
                {staging
                  ? 'جارٍ التجهيز…'
                  : images.length >= IMAGE_MAX_COUNT
                    ? `اكتمل العدد (${IMAGE_MAX_COUNT})`
                    : 'اسحب الصور إلى هنا، أو الصقها (Ctrl+V)، أو اضغط للاختيار من جهازك'}
              </span>
              <span className="text-[11px] text-soft">
                تُصغَّر تلقائياً إلى أقل من 180 ك.ب — لا حاجة لأي روابط
              </span>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => stageFiles(e.target.files)}
              className="hidden"
            />
            <Button
              type="button"
              onClick={() => cameraRef.current?.click()}
              disabled={staging || saving || images.length >= IMAGE_MAX_COUNT}
              variant="outline"
              className="w-full"
            >
              <IconCamera width={16} height={16} /> التقط صورة بالكاميرا
            </Button>
            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => stageFiles(e.target.files)}
              className="hidden"
            />
            <details className="rounded-md border border-line/70 bg-white px-3 py-2">
              <summary className="cursor-pointer text-xs font-semibold text-soft hover:text-brand">
                إضافة برابط صورة (خيار متقدم)
              </summary>
              <div className="flex gap-2 pt-2">
                <Input
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  dir="ltr"
                  placeholder="https://…/cover.jpg"
                  className="flex-1 text-left"
                  aria-label="رابط صورة"
                />
                <Button
                  type="button"
                  onClick={addUrlImage}
                  disabled={saving || images.length >= IMAGE_MAX_COUNT}
                  variant="outline"
                  className="shrink-0"
                >
                  <IconCheck width={16} height={16} /> إضافة
                </Button>
              </div>
            </details>
          </div>
        </section>

        {/* قسم الطبعات المرتبطة */}
        <section id="sec-works" className="card scroll-mt-24 border border-line/70 p-5">
          <div className="mb-1 flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-light text-brand">
              <IconLayers width={15} height={15} />
            </span>
            <h2 className="font-bold text-ink">الطبعات المرتبطة</h2>
            {workTitle && (
              <span
                dir="auto"
                className="rounded-full bg-brand-pale px-2 py-0.5 text-xs font-bold text-brand"
              >
                {workTitle}
              </span>
            )}
          </div>
          <p className="mb-4 text-sm text-soft">
            اربط الطبعات الأخرى من نفس الكتاب حتى يتنقّل العميل بينها من صفحة الكتاب. لا يتغيّر سعر ولا مخزون
            أي طبعة — العلاقة فقط.
          </p>

          {!id && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800">
              احفظ الكتاب أولاً، ثم عد إلى هذا القسم لربط طبعاته.
            </p>
          )}

          {id && (
            <>
              {editions.length > 0 ? (
                <ul className="mb-4 space-y-2">
                  {editions.map((b) => (
                    <li
                      key={b.id}
                      className="flex items-center gap-3 rounded-md border border-line bg-white p-2"
                    >
                      <BookCover
                        src={b.cover_image}
                        alt={b.title_ar}
                        className="h-12 w-9 shrink-0 overflow-hidden rounded"
                      />
                      <div className="min-w-0 flex-1">
                        <p dir="auto" className="truncate text-sm font-semibold text-ink">
                          {b.publisher_ar || b.edition_ar || b.title_ar}
                        </p>
                        <p className="truncate text-xs text-soft">
                          {b.pages ? `${b.pages} صفحة · ` : ''}
                          {b.price != null ? `${b.price} درهم` : ''}
                        </p>
                      </div>
                      <Link
                        to={`/admin/books/${b.id}/edit`}
                        className="text-xs font-semibold text-brand hover:underline"
                      >
                        تعديل
                      </Link>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="text-danger hover:text-danger"
                        aria-label={`فصل ${b.title_ar}`}
                        disabled={workBusy}
                        onClick={() => unlinkEdition(b.id)}
                      >
                        <IconTrash width={15} height={15} />
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mb-4 rounded-lg bg-gray-50 px-3 py-2 text-sm text-soft">
                  لا توجد طبعات مرتبطة بعد. ابحث عن طبعة أخرى وأضفها.
                </p>
              )}

              <BookSearchPicker
                fetchPage={searchBooksPage}
                excludeIds={[id, ...editions.map((b) => b.id)]}
                onPick={linkEdition}
                disabled={workBusy}
                inputLabel="ابحث عن طبعة أخرى من نفس الكتاب"
                emptyLabel="لا توجد كتب مطابقة."
              />
            </>
          )}
        </section>

        {/* قسم الحالة */}
        <section id="sec-status" className="card scroll-mt-24 border border-line/70 p-5">
          <div className="mb-1 flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-light text-brand">
              <IconEye width={15} height={15} />
            </span>
            <h2 className="admin-section-title">الحالة والعرض</h2>
          </div>
          <p className="mb-4 text-xs text-soft">التحكم في ظهور الكتاب وتمييزه في المتجر.</p>
          <div className="flex flex-wrap gap-3">
            {check('is_new', 'كتاب جديد')}
            {check(
              'is_featured',
              <span className="flex items-center gap-1.5">
                <IconStar filled width={14} height={14} className="text-amber-500" /> كتاب مميز
              </span>
            )}
            {check('is_active', 'منشور في المتجر')}
          </div>
        </section>

        {/* sticky save bar */}
        <div className="sticky bottom-0 z-10 -mx-1 bg-gray-50/95 px-1 py-3 backdrop-blur-sm">
          <div className="card flex flex-col-reverse gap-3 border border-line/70 p-3 shadow-lift sm:flex-row sm:items-center sm:justify-between">
            <Button asChild variant="outline">
              <Link to="/admin/books">إلغاء</Link>
            </Button>
            <div className="flex items-center gap-3">
              {images.length > 0 && (
                <span className="text-xs text-soft">
                  {pluralImg(images.length)}
                  {' · '}
                  {images.filter((i) => i.blob).length > 0
                    ? `${pluralImg(images.filter((i) => i.blob).length)} بانتظار الرفع`
                    : 'كل الصور مرفوعة'}
                </span>
              )}
              <Button type="submit" disabled={saving || staging} className="flex-1 px-8 sm:flex-none">
                {saving ? 'جارٍ الحفظ…' : isEdit ? 'حفظ التعديلات' : 'نشر الكتاب'}
              </Button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
