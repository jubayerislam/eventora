import Link from 'next/link';
import { Mail, Phone, MapPin, ArrowUpRight, Facebook, Instagram, Youtube, MessageCircle, Globe } from 'lucide-react';
import NewsletterForm from './NewsletterForm';
import BrandLogo from './BrandLogo';
import { DEFAULT_SITE_SETTINGS, phoneHref, splitBrandName } from '@/lib/siteSettings.shared';
import type { IPublicSiteSettings, SocialKey } from '@/types/settings.types';
import type { DictKey } from '@/i18n';
import { getDictionary } from '@/i18n/server';

const SOCIAL_ICON: Record<SocialKey, typeof Facebook> = {
  facebook: Facebook,
  instagram: Instagram,
  youtube: Youtube,
  whatsapp: MessageCircle,
  website: Globe,
};

const footerLinks: { title: DictKey; links: { label: DictKey; path: string; marketplaceOnly?: boolean }[] }[] = [
  {
    title: 'footer.company',
    links: [
      { label: 'nav.about', path: '/about' },
      { label: 'nav.faq', path: '/faq' },
      { label: 'nav.contact', path: '/contact' },
      { label: 'footer.photoCredits', path: '/photo-credits' },
    ],
  },
  {
    title: 'footer.experiences',
    links: [
      { label: 'footer.allEvents', path: '/event' },
      { label: 'footer.inani', path: '/destinations/inani' },
      { label: 'footer.marineDrive', path: '/destinations/marine-drive' },
      // C3: hidden in single-business mode
      { label: 'footer.becomeOwner', path: '/contact', marketplaceOnly: true },
    ],
  },
  {
    title: 'footer.support',
    links: [
      { label: 'footer.helpCenter', path: '/contact' },
      { label: 'footer.terms', path: '/terms-and-conditions' },
      { label: 'footer.refund', path: '/refund-policy' },
      { label: 'footer.privacy', path: '/privacy-policy' },
    ],
  },
];

const linkClass =
  'rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-light focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900';

/** `settings` (C2 white-label) is read on the server by the common layout. */
export default async function Footer({ settings = DEFAULT_SITE_SETTINGS }: { settings?: IPublicSiteSettings }) {
  const { t } = await getDictionary();
  const currentYear = new Date().getFullYear();
  const [brandMain, brandAccent] = splitBrandName(settings.site_name);
  const single = settings.mode === 'SINGLE_BUSINESS';
  const groups = footerLinks.map((group) => ({
    ...group,
    title: t(group.title),
    links: group.links.filter((l) => !(single && l.marketplaceOnly)).map((l) => ({ ...l, label: t(l.label) })),
  }));
  const socials = (Object.entries(settings.social_links ?? {}) as [SocialKey, string][]).filter(([key, url]) => url && key in SOCIAL_ICON);

  return (
    <footer className="bg-slate-900 text-white pt-20 pb-10 overflow-hidden">
      <div className="container-max px-6">
        {/* TOP SECTION: NEWSLETTER & BRAND */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 pb-16 border-b border-white/10">
          <div className="space-y-6">
            <Link href="/" aria-label={`${settings.site_name} home`} className={`flex items-center gap-2.5 group w-fit ${linkClass}`}>
              <div className="flex aspect-square size-10 items-center justify-center rounded-xl shadow-lg shadow-primary/20">
                <BrandLogo src={settings.logo_url} size={40} />
              </div>
              <span className="text-2xl font-black tracking-tight text-white leading-none">
                {brandMain}
                {brandAccent && <span className="text-primary-light italic">{brandAccent}</span>}
              </span>
            </Link>
            <p className="text-slate-400 max-w-sm text-sm md:text-base leading-relaxed">
              {settings.footer_text ||
                settings.tagline ||
                t('footer.blurb')}
            </p>
            {socials.length > 0 && (
              <ul className="flex flex-wrap gap-2" aria-label="Social media">
                {socials.map(([key, url]) => {
                  const Icon = SOCIAL_ICON[key];
                  return (
                    <li key={key}>
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={key.charAt(0).toUpperCase() + key.slice(1)}
                        className={`flex h-9 w-9 items-center justify-center rounded-xl bg-white/5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white ${linkClass}`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <NewsletterForm />
        </div>

        {/* MIDDLE SECTION: LINKS */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-10 py-16">
          {groups.map((group) => (
            <nav key={group.title} aria-labelledby={`footer-${group.title}`} className="space-y-6">
              <h2 id={`footer-${group.title}`} className="text-xs font-black uppercase tracking-[0.2em] text-primary-light">
                {group.title}
              </h2>
              <ul className="space-y-4">
                {group.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.path}
                      className={`text-sm md:text-base text-slate-400 hover:text-white transition-colors inline-flex items-center gap-1 group ${linkClass}`}
                    >
                      {link.label}
                      <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 -translate-y-1 transition-all" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          <div className="space-y-6 col-span-2 md:col-span-1">
            <h2 className="text-xs font-black uppercase tracking-[0.2em] text-primary-light">{t('footer.contactUs')}</h2>
            <address className="not-italic">
              <ul className="space-y-4">
                {settings.contact_address && (
                  <li className="flex items-start gap-3 text-slate-400 text-sm md:text-base">
                    <MapPin className="w-5 h-5 text-primary-light shrink-0" aria-hidden="true" />
                    <span>{settings.contact_address}</span>
                  </li>
                )}
                {settings.contact_phone && (
                  <li className="flex items-center gap-3 text-slate-400 text-sm md:text-base">
                    <Phone className="w-5 h-5 text-primary-light shrink-0" aria-hidden="true" />
                    <a href={phoneHref(settings.contact_phone)} className={`hover:text-white transition-colors ${linkClass}`}>
                      {settings.contact_phone}
                    </a>
                  </li>
                )}
                {settings.contact_email && (
                  <li className="flex items-center gap-3 text-slate-400 text-sm md:text-base">
                    <Mail className="w-5 h-5 text-primary-light shrink-0" aria-hidden="true" />
                    <a href={`mailto:${settings.contact_email}`} className={`hover:text-white transition-colors break-all ${linkClass}`}>
                      {settings.contact_email}
                    </a>
                  </li>
                )}
              </ul>
            </address>
          </div>
        </div>

        {/* BOTTOM SECTION: COPYRIGHT */}
        <div className="pt-10 border-t border-white/10 flex flex-col md:flex-row justify-between items-center gap-6">
          <p className="text-xs md:text-sm text-slate-400 font-medium">
            © {currentYear} {settings.site_name}. {t('footer.rights')}
          </p>
          <p className="text-xs md:text-sm text-slate-400">{t('footer.madeIn')}</p>
        </div>
      </div>
    </footer>
  );
}
