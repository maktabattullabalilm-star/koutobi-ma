import { useEffect, useRef, useState } from 'react';
import { adminUpdateAppSetting, getAppSetting, uploadR2File } from '../../lib/admin';
import { supabase } from '../../lib/supabase';
import {
  challengeFactor,
  enrollTotpFactor,
  getVerifiedTotpFactor,
  unenrollFactor,
  verifyFactorCode,
} from '../../lib/mfa';
import { useAuth } from '../../context/AuthContext';
import { useStoreIdentity } from '../../hooks/useStoreIdentity';
import { useToast } from '../../components/Toast';
import { PASSWORD_MIN } from '../../lib/constants';
import { isValidMaPhone, normalizePhoneDigits } from '../../lib/validators';
import {
  BOOKS_PER_ROW_KEY,
  DEFAULT_BOOKS_PER_ROW,
  PHONE_SETTING_KEY,
  WHATSAPP_SETTING_KEY,
  formatPhoneDisplay,
  parseBooksPerRow,
  telHref,
} from '../../lib/siteSettings';
import { IDENTITY_SHAPE, NEUTRAL_PALETTE, mergeIdentity, validateIdentity } from '../../lib/identity';
import { adminSaveStorefrontContent, getBrandRow } from '../../lib/storefrontContent';
import { buildIconVariants } from '../../lib/iconGen';
import { blobToBase64 } from '../../lib/images';
import { verifySocialUrl } from '../../lib/socialLinks';
import PageHeader from '../../components/admin/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Trash2, Upload } from 'lucide-react';

const TABS = [
  { value: 'account', label: 'الحساب والأمان' },
  { value: 'identity', label: 'الهوية والعلامة' },
  { value: 'seo', label: 'الظهور في البحث' },
  { value: 'icons', label: 'الأيقونات' },
  { value: 'legal', label: 'البيانات القانونية' },
  { value: 'store', label: 'إعدادات المتجر' },
];

function Field({ label, hint, error, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-ink">{label}</span>
      {children}
      {error ? (
        <span role="alert" className="mt-1 block text-xs font-medium text-danger">
          {error}
        </span>
      ) : (
        hint && <span className="mt-1 block text-xs leading-5 text-soft">{hint}</span>
      )}
    </label>
  );
}

function UploadButton({ label, hint, value, onFile, busy }) {
  const ref = useRef(null);
  return (
    <div className="rounded-md border border-line bg-white p-3">
      <span className="text-sm font-semibold text-ink">{label}</span>
      {hint && <p className="mt-1 text-xs leading-5 text-soft">{hint}</p>}
      <div className="mt-2 flex items-center gap-3">
        {value ? (
          <img src={value} alt="" className="h-12 w-12 rounded-md border border-line object-contain" />
        ) : (
          <span className="flex h-12 w-12 items-center justify-center rounded-md border border-dashed border-line text-soft">
            <Upload size={18} />
          </span>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => ref.current?.click()}
        >
          {busy ? 'جارٍ الرفع…' : value ? 'تغيير الصورة' : 'رفع صورة'}
        </Button>
        <input
          ref={ref}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) onFile(file);
          }}
        />
      </div>
      {value && (
        <p className="mt-2 break-all text-[11px] text-soft" dir="ltr">
          {value}
        </p>
      )}
    </div>
  );
}

export default function Settings() {
  const { show } = useToast();
  const { session } = useAuth();
  const { identity: contextIdentity, hasContact, status: storeStatus, reload } = useStoreIdentity();
  const token = session?.access_token;

  const [tab, setTab] = useState('account');
  const [draft, setDraft] = useState({ ...IDENTITY_SHAPE });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState('');

  // account security
  const [newPass, setNewPass] = useState('');
  const [passMsg, setPassMsg] = useState('');
  const [passBusy, setPassBusy] = useState(false);

  // store settings
  const [qtyDefault, setQtyDefault] = useState('hide');
  const [qtyBusy, setQtyBusy] = useState(false);
  const [booksPerRow, setBooksPerRow] = useState(DEFAULT_BOOKS_PER_ROW);
  const [booksBusy, setBooksBusy] = useState(false);
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [contactBusy, setContactBusy] = useState(false);
  const [contactMsg, setContactMsg] = useState('');

  // 2FA state: 'unknown' | 'off' | 'on' | 'enrolling'
  const [mfaState, setMfaState] = useState('unknown');
  const [mfaFactorId, setMfaFactorId] = useState(null);
  const [enroll, setEnroll] = useState(null);
  const [enrollCode, setEnrollCode] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaMsg, setMfaMsg] = useState('');

  useEffect(() => {
    if (contextIdentity) setDraft({ ...IDENTITY_SHAPE, ...contextIdentity });
  }, [contextIdentity]);

  useEffect(() => {
    getAppSetting('show_quantity_default')
      .then((v) => {
        if (v === 'show' || v === 'hide') setQtyDefault(v);
      })
      .catch(() => {});
    getAppSetting(PHONE_SETTING_KEY)
      .then((v) => {
        if (v && /[0-9]/.test(String(v))) setPhone(String(v));
      })
      .catch(() => {});
    getAppSetting(WHATSAPP_SETTING_KEY)
      .then((v) => {
        if (v && /[0-9]/.test(String(v))) setWhatsapp(String(v));
      })
      .catch(() => {});
    getAppSetting(BOOKS_PER_ROW_KEY)
      .then((v) => setBooksPerRow(parseBooksPerRow(v)))
      .catch(() => {});
    refreshMfa();
  }, []);

  const set = (key, value) => setDraft((current) => ({ ...current, [key]: value }));

  const saveIdentity = async () => {
    setErrors({});
    const socialErrors = (draft.socials || [])
      .map((social) => verifySocialUrl(social.network, social.url))
      .filter((result) => !result.valid && !result.empty);
    if (socialErrors.length) {
      setErrors({ socials: socialErrors[0].message });
      show('تحقق من روابط التواصل غير الصالحة قبل الحفظ', 'error');
      return;
    }

    setSaving(true);
    try {
      const row = await getBrandRow();
      // Merge-on-save: keep fields written by another tab/editor.
      const merged = mergeIdentity({ ...IDENTITY_SHAPE, ...(row.content || {}) }, draft);
      const { valid, errors: nextErrors } = validateIdentity(merged, { hasContact });
      if (!valid) {
        setErrors(nextErrors);
        show('أكمل الحقول المطلوبة قبل الحفظ', 'error');
        return;
      }
      await adminSaveStorefrontContent('brand', merged, row.visible);
      setDraft(merged);
      await reload();
      show('تم حفظ هوية المتجر — التغيير ظاهر الآن ✓');
    } catch (error) {
      show(error.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const uploadSingle = async (field, file) => {
    setUploading(field);
    try {
      const base64 = await blobToBase64(file);
      const ext = (file.type.split('/')[1] || 'png').replace('svg+xml', 'svg');
      const up = await uploadR2File(
        { name: `identity-${field}-${Date.now()}.${ext}`, type: file.type, base64 },
        token
      );
      setDraft((current) => ({ ...current, [field]: up.url }));
      show('تم رفع الصورة — اضغط حفظ لتطبيقها ✓');
    } catch (error) {
      show(error.message, 'error');
    } finally {
      setUploading('');
    }
  };

  const uploadIcons = async (file) => {
    setUploading('icons');
    try {
      const variants = await buildIconVariants(file, {
        background: draft.primary_color || NEUTRAL_PALETTE.primary_color,
      });
      const next = {};
      for (const variant of variants) {
        const base64 = await blobToBase64(variant.blob);
        const up = await uploadR2File(
          { name: `identity-${variant.name}-${Date.now()}.png`, type: 'image/png', base64 },
          token
        );
        next[variant.field] = up.url;
      }
      setDraft((current) => ({ ...current, ...next }));
      show('تم إنشاء جميع الأيقونات — اضغط حفظ لتطبيقها ✓');
    } catch (error) {
      show(error.message, 'error');
    } finally {
      setUploading('');
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setPassMsg('');
    if (newPass.length < PASSWORD_MIN) {
      setPassMsg(`كلمة المرور يجب أن تكون ${PASSWORD_MIN} حرفًا على الأقل`);
      return;
    }
    setPassBusy(true);
    try {
      const { error: upErr } = await supabase.auth.updateUser({ password: newPass });
      if (upErr) throw upErr;
      setNewPass('');
      setPassMsg('تم تغيير كلمة المرور بنجاح ✓');
      show('تم تغيير كلمة المرور ✓');
    } catch (err) {
      setPassMsg(err?.message || 'تعذّر تغيير كلمة المرور');
    } finally {
      setPassBusy(false);
    }
  };

  const refreshMfa = async () => {
    try {
      const factor = await getVerifiedTotpFactor(supabase);
      if (factor) {
        setMfaState('on');
        setMfaFactorId(factor.id);
      } else {
        setMfaState('off');
        setMfaFactorId(null);
      }
    } catch {
      setMfaState('off');
    }
  };

  const startEnroll = async () => {
    setMfaMsg('');
    setMfaBusy(true);
    try {
      const data = await enrollTotpFactor(supabase);
      const challenge = await challengeFactor(supabase, data.id);
      setEnroll({
        factorId: data.id,
        challengeId: challenge.id,
        qr_code: data.totp?.qr_code,
        secret: data.totp?.secret,
      });
      setMfaState('enrolling');
    } catch (err) {
      setMfaMsg(err?.message || 'تعذّر بدء التفعيل');
    } finally {
      setMfaBusy(false);
    }
  };

  const confirmEnroll = async (e) => {
    e.preventDefault();
    setMfaMsg('');
    setMfaBusy(true);
    try {
      await verifyFactorCode(supabase, {
        factorId: enroll.factorId,
        challengeId: enroll.challengeId,
        code: enrollCode,
      });
      setEnroll(null);
      setEnrollCode('');
      await refreshMfa();
      show('تم تفعيل التحقق بخطوتين ✓');
    } catch (err) {
      setMfaMsg(err?.message || 'رمز غير صحيح');
    } finally {
      setMfaBusy(false);
    }
  };

  const disableMfa = async () => {
    setMfaBusy(true);
    setMfaMsg('');
    try {
      await unenrollFactor(supabase, mfaFactorId);
      await refreshMfa();
      show('تم إلغاء التحقق بخطوتين');
    } catch (err) {
      setMfaMsg(err?.message || 'تعذّر إلغاء التفعيل');
    } finally {
      setMfaBusy(false);
    }
  };

  const saveContacts = async (e) => {
    e.preventDefault();
    if (phone && !isValidMaPhone(phone)) {
      setContactMsg('رقم الهاتف غير صحيح — استخدم رقماً مغربياً مثل 0612345678');
      return;
    }
    if (whatsapp && !isValidMaPhone(whatsapp)) {
      setContactMsg('رقم واتساب غير صحيح — استخدم رقماً مغربياً مثل 0612345678');
      return;
    }
    setContactBusy(true);
    setContactMsg('');
    try {
      await adminUpdateAppSetting(PHONE_SETTING_KEY, normalizePhoneDigits(phone) || '');
      await adminUpdateAppSetting(WHATSAPP_SETTING_KEY, normalizePhoneDigits(whatsapp) || '');
      await reload();
      setContactMsg('تم حفظ أرقام التواصل ✓');
      show('تم حفظ أرقام التواصل ✓');
    } catch (err) {
      setContactMsg(err.message);
    } finally {
      setContactBusy(false);
    }
  };

  const saveQtyDefault = async (value) => {
    setQtyDefault(value);
    setQtyBusy(true);
    try {
      await adminUpdateAppSetting('show_quantity_default', value);
      show('تم حفظ الإعداد الافتراضي ✓');
    } catch (err) {
      show(err.message, 'error');
    } finally {
      setQtyBusy(false);
    }
  };

  const saveBooksPerRow = async (value) => {
    const next = parseBooksPerRow(value);
    setBooksPerRow(next);
    setBooksBusy(true);
    try {
      await adminUpdateAppSetting(BOOKS_PER_ROW_KEY, String(next));
      await reload();
      show('تم حفظ عدد الكتب في الصف ✓');
    } catch (err) {
      show(err.message, 'error');
    } finally {
      setBooksBusy(false);
    }
  };

  const emptyState = (
    <div className="rounded-md border border-danger/30 bg-rose-50 px-4 py-3 text-sm text-danger">
      تعذّر تحميل معلومات المتجر. تحقّق من الاتصال ثم أعد المحاولة.
      <Button variant="link" className="ms-2 h-auto p-0 text-sm" onClick={reload}>
        إعادة المحاولة
      </Button>
    </div>
  );

  const socials = draft.socials || [];
  const updateSocial = (index, key, value) =>
    set(
      'socials',
      socials.map((social, i) => (i === index ? { ...social, [key]: value } : social))
    );

  const identityFooter = (
    <div className="flex flex-col items-start justify-between gap-3 border-t border-line pt-4 sm:flex-row sm:items-center">
      <p className="text-xs text-soft">
        الحقول المعلَّمة بـ <span className="text-danger">*</span> مطلوبة ليظهر المتجر للزوار.
      </p>
      <Button onClick={saveIdentity} disabled={saving}>
        {saving ? 'جارٍ الحفظ…' : 'حفظ المعلومات'}
      </Button>
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="الإعدادات ⚙️"
        description="هوية المتجر وظهوره في البحث وبياناته القانونية — في مكان واحد."
        crumbs={[{ label: 'لوحة التحكم', to: '/admin/dashboard' }, { label: 'الإعدادات' }]}
      />

      {storeStatus === 'error' && emptyState}

      <Tabs value={tab} onValueChange={setTab} className="gap-4">
        <TabsList variant="line" className="flex !h-auto w-full flex-wrap justify-start gap-x-1 gap-y-0">
          {TABS.map((item) => (
            <TabsTrigger key={item.value} value={item.value} className="flex-none">
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {/* ---------------- account ---------------- */}
        <TabsContent value="account">
          <Card className="border-line/70 p-5">
            <h2 className="admin-section-title">أمان الحساب</h2>

            <form onSubmit={changePassword} className="mt-4">
              <h3 className="text-sm font-bold text-ink">تغيير كلمة المرور 🔒</h3>
              <p className="mt-1 text-xs leading-5 text-soft">
                {PASSWORD_MIN} أحرف على الأقل — عبارة مرور طويلة أفضل.
              </p>
              <div className="mt-2 flex gap-2">
                <Input
                  type="password"
                  dir="ltr"
                  autoComplete="new-password"
                  minLength={PASSWORD_MIN}
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  placeholder="••••••••••••"
                  className="flex-1 py-2 text-left"
                />
                <Button type="submit" variant="outline" disabled={passBusy} className="shrink-0 px-4 py-2">
                  {passBusy ? '…' : 'حفظ'}
                </Button>
              </div>
              {passMsg && <p className="mt-1.5 text-xs text-soft">{passMsg}</p>}
            </form>

            <div id="mfa-security" className="mt-5 scroll-mt-24 border-t border-line pt-4">
              <h3 className="text-sm font-bold text-ink">التحقق بخطوتين 🔐</h3>
              {mfaState === 'unknown' && <p className="mt-2 text-xs text-soft">جارٍ التحقق…</p>}
              {mfaState === 'on' && (
                <div className="mt-2">
                  <p className="rounded-md bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                    مفعّل ✓ — الدخول يتطلب رمز المصادقة
                  </p>
                  <Button
                    variant="link"
                    onClick={disableMfa}
                    disabled={mfaBusy}
                    className="mt-1 h-auto p-0 text-xs font-medium text-danger"
                  >
                    {mfaBusy ? '…' : 'إلغاء التفعيل'}
                  </Button>
                </div>
              )}
              {mfaState === 'off' && (
                <div className="mt-2">
                  <p className="text-xs leading-5 text-soft">
                    حماية إضافية لحسابك: رمز متغير من تطبيق في هاتفك عند كل دخول. حمّل تطبيق Google
                    Authenticator من متجر التطبيقات أولاً.
                  </p>
                  <Button
                    onClick={startEnroll}
                    variant="outline"
                    disabled={mfaBusy}
                    className="mt-2 w-full py-2 text-xs"
                  >
                    {mfaBusy ? '…' : 'تفعيل بخطوتين'}
                  </Button>
                </div>
              )}
              {mfaState === 'enrolling' && enroll && (
                <form onSubmit={confirmEnroll} className="mt-2 space-y-2">
                  <p className="text-xs leading-5 text-soft">
                    افتح تطبيق المصادقة في هاتفك، امسح رمز المربعات أعلاه، ثم أدخل الأرقام الستة الظاهرة فيه:
                  </p>
                  {enroll.qr_code && (
                    <div className="mx-auto w-fit rounded-md border border-line bg-white p-2">
                      <img
                        src={`data:image/svg+xml;utf8,${encodeURIComponent(enroll.qr_code)}`}
                        alt="رمز الاستجابة السريعة للتفعيل"
                        className="block h-40 w-40"
                      />
                    </div>
                  )}
                  {enroll.secret && (
                    <p
                      className="break-all rounded-sm bg-gray-50 px-2 py-1.5 text-center font-mono text-[11px] text-soft"
                      dir="ltr"
                    >
                      {enroll.secret}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <Input
                      value={enrollCode}
                      onChange={(e) => setEnrollCode(e.target.value)}
                      dir="ltr"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={8}
                      placeholder="123456"
                      className="flex-1 py-2 text-center font-bold tracking-[0.4em]"
                    />
                    <Button type="submit" disabled={mfaBusy} className="shrink-0 px-4 py-2 text-xs">
                      {mfaBusy ? '…' : 'تأكيد'}
                    </Button>
                  </div>
                  <Button
                    type="button"
                    variant="link"
                    onClick={() => {
                      setEnroll(null);
                      setMfaState('off');
                    }}
                    className="h-auto w-full p-0 text-xs text-soft hover:text-danger"
                  >
                    إلغاء
                  </Button>
                </form>
              )}
              {mfaMsg && <p className="mt-1.5 text-xs text-danger">{mfaMsg}</p>}
              <p className="mt-3 text-[11px] leading-5 text-soft">
                فقدت هاتفك؟ ادخل إلى لوحة تحكم Supabase ← قسم الدخول (Authentication) ← المستخدمون (Users) ←
                احذف عامل المصادقة الخاص بحسابك، ثم ادخل بكلمة المرور فقط.
              </p>
            </div>
          </Card>
        </TabsContent>

        {/* ---------------- identity ---------------- */}
        <TabsContent value="identity">
          <Card className="space-y-5 border-line/70 p-5">
            <div>
              <h2 className="admin-section-title">هوية المتجر</h2>
              <p className="mt-1 text-xs leading-5 text-soft">
                الاسم والشعار والألوان التي يراها الزائر. تعرض المتصفحات والصفحة الرئيسية هذه القيم مباشرة.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="اسم المتجر *" error={errors.site_name} hint="العنوان الرسمي في المتصفح والبحث.">
                <Input value={draft.site_name} onChange={(e) => set('site_name', e.target.value)} />
              </Field>
              <Field
                label="لاحقة العنوان"
                error={errors.title_suffix}
                hint="تظهر بعد عنوان الصفحة: «اسم الصفحة | اللاحقة»."
              >
                <Input value={draft.title_suffix} onChange={(e) => set('title_suffix', e.target.value)} />
              </Field>
            </div>

            <div className="rounded-lg border border-brand/20 bg-brand-pale/40 p-4">
              <h3 className="font-bold text-ink">الشعار</h3>
              <div className="mt-3 space-y-3">
                <UploadButton
                  label="صورة الشعار"
                  hint="صورة مربعة شفافة (PNG/WebP). تظهر في الترويسة والتذييل."
                  value={draft.logo_url}
                  busy={uploading === 'logo_url'}
                  onFile={(file) => uploadSingle('logo_url', file)}
                />
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="اسم العلامة">
                    <Input value={draft.logo_name} onChange={(e) => set('logo_name', e.target.value)} />
                  </Field>
                  <Field label="الحرف داخل المربع">
                    <Input value={draft.logo_mark} onChange={(e) => set('logo_mark', e.target.value)} />
                  </Field>
                  <Field label="اللاحقة بجانب الاسم">
                    <Input value={draft.logo_suffix} onChange={(e) => set('logo_suffix', e.target.value)} />
                  </Field>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-line bg-gray-50 p-4">
              <h3 className="font-bold text-ink">ألوان الهوية</h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {[
                  ['primary_color', 'اللون الرئيسي'],
                  ['primary_dark', 'الرئيسي الداكن'],
                  ['primary_darker', 'الرئيسي الأغمق'],
                  ['primary_light', 'الخلفية الفاتحة'],
                  ['primary_pale', 'الخلفية الشاحبة'],
                ].map(([key, label]) => (
                  <Field key={key} label={label} error={errors[key]}>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={/^#[0-9a-fA-F]{6}$/.test(draft[key]) ? draft[key] : '#35724e'}
                        onChange={(event) => set(key, event.target.value)}
                        className="h-9 w-11 cursor-pointer rounded border border-line bg-white p-1"
                        aria-label={label}
                      />
                      <Input
                        dir="ltr"
                        value={draft[key]}
                        onChange={(event) => set(key, event.target.value)}
                        className="font-mono text-left"
                      />
                    </div>
                  </Field>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-line bg-gray-50 p-4">
              <h3 className="font-bold text-ink">التواصل ومواقع التواصل</h3>
              <Field
                label="البريد الإلكتروني"
                error={errors.contact_email}
                hint="يظهر في التذييل. مطلوب بريد أو رقم هاتف واحد على الأقل."
              >
                <Input
                  dir="ltr"
                  type="email"
                  inputMode="email"
                  value={draft.contact_email}
                  onChange={(e) => set('contact_email', e.target.value)}
                  className="text-left"
                />
              </Field>

              <div className="mt-3 space-y-2">
                {socials.map((social, index) => (
                  <div key={index} className="grid gap-2 sm:grid-cols-[150px_minmax(0,1fr)_auto]">
                    <Input
                      value={social.network}
                      onChange={(event) => updateSocial(index, 'network', event.target.value)}
                      aria-label="اسم المنصة"
                    />
                    <Input
                      dir="ltr"
                      type="url"
                      placeholder="https://..."
                      value={social.url}
                      onChange={(event) => updateSocial(index, 'url', event.target.value)}
                      className="text-left"
                      aria-label={`رابط ${social.network}`}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="text-danger"
                      onClick={() =>
                        set(
                          'socials',
                          socials.filter((_, i) => i !== index)
                        )
                      }
                      aria-label={`حذف ${social.network}`}
                    >
                      <Trash2 size={16} />
                    </Button>
                  </div>
                ))}
              </div>
              {errors.socials && (
                <p role="alert" className="mt-2 text-xs text-danger">
                  {errors.socials}
                </p>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => set('socials', [...socials, { network: '', url: '' }])}
              >
                <Plus size={15} /> إضافة رابط
              </Button>
            </div>

            {identityFooter}
          </Card>
        </TabsContent>

        {/* ---------------- SEO ---------------- */}
        <TabsContent value="seo">
          <Card className="space-y-5 border-line/70 p-5">
            <div>
              <h2 className="admin-section-title">الظهور في البحث</h2>
              <p className="mt-1 text-xs leading-5 text-soft">
                العنوان والوصف والصور التي تظهر في Google وواتساب وفيسبوك عند مشاركة رابط المتجر.
              </p>
            </div>
            <Field
              label="وصف المتجر *"
              error={errors.meta_description}
              hint={`${String(draft.meta_description || '').length}/300 حرف — اكتب جملة واضحة عن المتجر.`}
            >
              <Textarea
                rows={3}
                value={draft.meta_description}
                onChange={(e) => set('meta_description', e.target.value)}
              />
            </Field>
            <UploadButton
              label="صورة المشاركة (Open Graph)"
              hint="تظهر عند مشاركة الرابط في واتساب وفيسبوك. المقاس المفضل 1200×630."
              value={draft.og_image_url}
              busy={uploading === 'og_image_url'}
              onFile={(file) => uploadSingle('og_image_url', file)}
            />
            <Field label="رابط صورة المشاركة" error={errors.og_image_url}>
              <Input
                dir="ltr"
                value={draft.og_image_url}
                onChange={(e) => set('og_image_url', e.target.value)}
                className="text-left"
              />
            </Field>
            {identityFooter}
          </Card>
        </TabsContent>

        {/* ---------------- icons ---------------- */}
        <TabsContent value="icons">
          <Card className="space-y-5 border-line/70 p-5">
            <div>
              <h2 className="admin-section-title">الأيقونات</h2>
              <p className="mt-1 text-xs leading-5 text-soft">
                ارفع صورة واحدة مربعة، وسنُنشئ منها أيقونة المتصفح وأيقونات تطبيق الهاتف.
              </p>
            </div>
            <UploadButton
              label="صورة الأيقونة الأصلية"
              hint="PNG مربعة 512×512 أو أكبر. تُستخدم الألوان الحالية كخلفية للأيقونة المقصوصة."
              value={draft.icon_512_url}
              busy={uploading === 'icons'}
              onFile={uploadIcons}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                ['favicon_url', 'أيقونة المتصفح'],
                ['apple_touch_icon_url', 'أيقونة آيفون'],
                ['icon_192_url', 'أيقونة 192'],
                ['icon_512_url', 'أيقونة 512'],
                ['maskable_512_url', 'أيقونة مقصوصة 512'],
              ].map(([field, label]) => (
                <UploadButton
                  key={field}
                  label={label}
                  value={draft[field]}
                  busy={uploading === field}
                  onFile={(file) => uploadSingle(field, file)}
                />
              ))}
            </div>
            {identityFooter}
          </Card>
        </TabsContent>

        {/* ---------------- legal ---------------- */}
        <TabsContent value="legal">
          <Card className="space-y-5 border-line/70 p-5">
            <div>
              <h2 className="admin-section-title">البيانات القانونية</h2>
              <p className="mt-1 text-xs leading-5 text-soft">
                تظهر في صفحة «من نحن» وبيانات المتجر المنظمة لمحركات البحث. املأ ما ينطبق على نشاطك.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="الاسم القانوني">
                <Input value={draft.legal_name} onChange={(e) => set('legal_name', e.target.value)} />
              </Field>
              <Field label="المدينة">
                <Input value={draft.city} onChange={(e) => set('city', e.target.value)} />
              </Field>
              <Field label="رقم ICE">
                <Input
                  dir="ltr"
                  value={draft.ice}
                  onChange={(e) => set('ice', e.target.value)}
                  className="text-left"
                />
              </Field>
              <Field label="المعرّف الضريبي">
                <Input
                  dir="ltr"
                  value={draft.tax_id}
                  onChange={(e) => set('tax_id', e.target.value)}
                  className="text-left"
                />
              </Field>
            </div>
            <Field label="العنوان">
              <Textarea rows={2} value={draft.address} onChange={(e) => set('address', e.target.value)} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="ساعات العمل">
                <Input value={draft.opening_hours} onChange={(e) => set('opening_hours', e.target.value)} />
              </Field>
              <Field label="رابط الموقع على الخريطة" error={errors.map_url}>
                <Input
                  dir="ltr"
                  value={draft.map_url}
                  onChange={(e) => set('map_url', e.target.value)}
                  className="text-left"
                  placeholder="https://maps.google.com/..."
                />
              </Field>
            </div>
            {identityFooter}
          </Card>
        </TabsContent>

        {/* ---------------- store ---------------- */}
        <TabsContent value="store">
          <Card className="border-line/70 p-5">
            <h2 className="admin-section-title">إعدادات المتجر</h2>
            <form onSubmit={saveContacts} className="mt-4 border-b border-line pb-5">
              <h3 className="text-sm font-bold text-ink">أرقام التواصل 📞</h3>
              <p className="mt-1 text-xs leading-5 text-soft">
                رقم الهاتف يظهر في الموقع وزر الاتصال، ورقم واتساب يُستخدم لجميع أزرار واتساب. التغيير يظهر
                مباشرة في الموقع.
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="رقم الهاتف (للاتصال)">
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    dir="ltr"
                    inputMode="tel"
                    placeholder="0612345678"
                    className="py-2 text-left font-mono tabular-nums"
                  />
                </Field>
                <Field label="رقم واتساب">
                  <Input
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    dir="ltr"
                    inputMode="tel"
                    placeholder="0612345678"
                    className="py-2 text-left font-mono tabular-nums"
                  />
                </Field>
              </div>
              {(phone || whatsapp) && (
                <p className="mt-2 text-xs text-soft">
                  المعاينة:{' '}
                  <span
                    dir="ltr"
                    className="inline-block font-mono tabular-nums"
                    style={{ unicodeBidi: 'isolate' }}
                  >
                    {formatPhoneDisplay(phone || whatsapp)}
                  </span>{' '}
                  {telHref(phone || whatsapp) && (
                    <>
                      ·{' '}
                      <a href={telHref(phone || whatsapp)} className="text-brand hover:underline" dir="ltr">
                        تجربة الاتصال
                      </a>
                    </>
                  )}
                </p>
              )}
              <Button
                type="submit"
                variant="outline"
                disabled={contactBusy}
                className="mt-3 px-4 py-2 text-xs"
              >
                {contactBusy ? 'جارٍ الحفظ…' : 'حفظ الأرقام'}
              </Button>
              {contactMsg && <p className="mt-1.5 text-xs text-soft">{contactMsg}</p>}
            </form>
            <div className="mt-4">
              <h3 className="text-sm font-bold text-ink">إظهار الكمية (افتراضي) 🔢</h3>
              <p className="mt-1 text-xs leading-5 text-soft">
                يُطبَّق على الكتب المضبوطة على «وراثة الإعداد العام».
              </p>
              <Select value={qtyDefault} onValueChange={saveQtyDefault} disabled={qtyBusy}>
                <SelectTrigger className="mt-2 max-w-xs" aria-label="إظهار الكمية">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="hide">إخفاء الكمية</SelectItem>
                  <SelectItem value="show">إظهار الكمية الدقيقة</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="mt-4 border-t border-line pt-4">
              <h3 className="text-sm font-bold text-ink">عدد الكتب في الصف 🧱</h3>
              <p className="mt-1 text-xs leading-5 text-soft">
                على الشاشات الكبيرة: 4 أو 6 أو 8 كتب في الصف. الهاتف يبقى عمودين.
              </p>
              <Select value={String(booksPerRow)} onValueChange={saveBooksPerRow} disabled={booksBusy}>
                <SelectTrigger className="mt-2 max-w-xs" aria-label="عدد الكتب في الصف">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="4">4 كتب</SelectItem>
                  <SelectItem value="6">6 كتب</SelectItem>
                  <SelectItem value="8">8 كتب</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
