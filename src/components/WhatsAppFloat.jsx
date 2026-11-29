import { useLocation } from 'react-router-dom';
import { generalInquiryLink } from '../lib/whatsapp';
import { useSiteContact } from '../hooks/useSiteContact';
import { IconWhatsApp } from './icons';

/**
 * Hidden on checkout/thank-you: those pages already expose a WhatsApp action,
 * and the fixed bubble would sit on top of the full-width confirm button.
 */
const HIDDEN_PATHS = ['/checkout', '/thank-you'];

export default function WhatsAppFloat() {
  const { whatsapp } = useSiteContact();
  const { pathname } = useLocation();
  if (!whatsapp || HIDDEN_PATHS.some((path) => pathname.startsWith(path))) return null;
  return (
    <div role="region" aria-label="تواصل سريع">
      <a
        href={generalInquiryLink('question', whatsapp)}
        target="_blank"
        rel="noreferrer noopener"
        aria-label="تواصل عبر واتساب"
        className="fixed bottom-5 end-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lift transition hover:scale-105"
      >
        <IconWhatsApp width={28} height={28} />
        <span
          aria-hidden="true"
          className="absolute inset-0 -z-10 animate-ping rounded-full bg-[#25D366]/40 motion-reduce:animate-none"
        />
      </a>
    </div>
  );
}
