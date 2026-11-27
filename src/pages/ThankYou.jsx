import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatPrice } from '../lib/format';
import { STORAGE_KEYS } from '../lib/constants';
import { thankYouConfirmLink } from '../lib/whatsapp';
import { useSiteContact } from '../hooks/useSiteContact';
import { useStorefrontContent } from '../hooks/useStorefrontContent';
import { useHead } from '../hooks/useHead';
import { IconWhatsApp } from '../components/icons';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export default function ThankYou() {
  useHead({ title: 'تم استلام الطلب', path: '/thank-you' });
  const [order, setOrder] = useState(null);
  const { whatsapp } = useSiteContact();
  const thanksSection = useStorefrontContent()?.thankyou;
  const thanksCopy = thanksSection?.visible ? thanksSection.content : null;

  useEffect(() => {
    // Session-scoped receipt: survive a refresh (and an accidental re-open),
    // but disappear when the browsing session ends.
    try {
      const raw = sessionStorage.getItem(STORAGE_KEYS.lastOrder);
      if (raw) setOrder(JSON.parse(raw));
    } catch {
      /* ignore */
    }
    // Scroll + focus reset is handled by <ScrollToTop /> on route change.
  }, []);

  const orderId = order?.id;

  return (
    <div className="container-x py-14 text-center">
      <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-brand-light text-brand">
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width={44}
          height={44}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M20 6L9 17l-5-5" />
        </svg>
      </span>

      <h1 className="mt-5 text-2xl font-bold text-ink sm:text-3xl">
        {orderId ? 'شكراً لك! تم استلام طلبك' : 'شكراً لزيارتك'}
      </h1>
      <p dir="auto" className="mx-auto mt-2 max-w-md text-sm leading-7 text-soft">
        {orderId
          ? thanksCopy?.message || 'سيصلك اتصال من فريقنا لتأكيد الطلب وتحديد التفاصيل.'
          : 'لا يوجد طلب حديث في هذه الجلسة. تصفّح الكتب أو تواصل معنا للاستفسار عن طلبك.'}
      </p>

      {thanksCopy?.note && (
        <p dir="auto" className="mx-auto mt-2 max-w-md text-xs leading-6 text-soft">
          {thanksCopy.note}
        </p>
      )}

      {orderId && (
        <Card className="mx-auto mt-6 inline-flex flex-row items-center gap-2 border-line/70 bg-gray-50 px-5 py-3 text-sm">
          <span className="text-soft">رقم الطلب: </span>
          <span className="font-bold tabular-nums text-brand" dir="ltr">
            {orderId}
          </span>
        </Card>
      )}

      {order?.total != null && (
        <p className="mt-3 text-sm text-soft">
          الإجمالي المطلوب عند الاستلام:{' '}
          <span className="font-bold text-ink">{formatPrice(order.total)}</span>
        </p>
      )}

      <div className="mx-auto mt-8 flex max-w-md flex-col gap-3 sm:flex-row sm:justify-center">
        {whatsapp && orderId && (
          <Button asChild className="bg-[#25D366] hover:bg-[#1eb856] sm:flex-1">
            <a
              href={thankYouConfirmLink({ orderId, name: order?.name, phone: order?.phone }, whatsapp)}
              target="_blank"
              rel="noreferrer noopener"
            >
              <IconWhatsApp /> تأكيد أسرع عبر واتساب
            </a>
          </Button>
        )}
        <Button asChild variant="outline" className="sm:flex-1">
          <Link to="/catalog">متابعة التسوق</Link>
        </Button>
      </div>

      <div className="mx-auto mt-10 grid max-w-lg gap-3 text-start sm:grid-cols-3">
        {[
          { t: 'اتصال تأكيدي', d: 'سنتصل بك قريباً' },
          { t: 'التوصيل', d: 'لكل المدن المغربية' },
          { t: 'الدفع عند الاستلام', d: 'بدون بطاقة بنكية' },
        ].map((s) => (
          <Card key={s.t} className="border-line/60 bg-gray-50 p-4">
            <div className="text-sm font-bold text-ink">{s.t}</div>
            <div className="mt-0.5 text-xs text-soft">{s.d}</div>
          </Card>
        ))}
      </div>
    </div>
  );
}
