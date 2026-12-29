'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Waves, Menu, ChevronDown, ArrowRight, FileQuestion } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import UserDropdown from './UserDropDown';
import LanguageToggle from './LanguageToggle';
import { useT } from '@/i18n/I18nProvider';
import type { DictKey } from '@/i18n';
import BrandLogo from './BrandLogo';
import { DEFAULT_SITE_SETTINGS, splitBrandName } from '@/lib/siteSettings.shared';
import type { IPublicSiteSettings } from '@/types/settings.types';

type NavLink =
  | { path: string; label: DictKey; submenu?: undefined }
  | { path: string; label: DictKey; submenu: { path: string; label: DictKey; icon: React.ReactNode }[] };

const links: NavLink[] = [
  {
    path: '/explore',
    label: 'nav.explore',
    submenu: [
      { path: '/about', label: 'nav.about', icon: <Waves className="w-4 h-4" aria-hidden="true" /> },
      { path: '/faq', label: 'nav.faq', icon: <FileQuestion className="w-4 h-4" aria-hidden="true" /> },
    ],
  },
  { path: '/destinations', label: 'nav.destinations' },
  { path: '/event', label: 'nav.events' },
  { path: '/contact', label: 'nav.contact' },
];

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';

/** `settings` (C2 white-label) is read on the server by the common layout. */
export default function Navbar({ settings = DEFAULT_SITE_SETTINGS }: { settings?: IPublicSiteSettings }) {
  const [brandMain, brandAccent] = splitBrandName(settings.site_name);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();
  const t = useT();

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const isActive = (path: string) => pathname === path || pathname.startsWith(`${path}/`);
  const isSubmenuActive = (link: NavLink) => !!link.submenu?.some((sub) => isActive(sub.path));

  return (
    // z-40 keeps the header below Radix overlays (Sheet / Dialog / Dropdown use z-50).
    <div className="fixed top-0 left-0 right-0 z-40">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary focus:shadow-lg"
      >
        {t('nav.skip')}
      </a>
      <header
        className={cn(
          'w-full mx-auto transition-all duration-500 ease-in-out border-b lg:border',
          isScrolled
            ? 'bg-white/80 backdrop-blur-2xl border-slate-200/50 shadow-sm py-3 px-4 md:px-6'
            : 'bg-white border-transparent py-4 px-5 md:py-5 md:px-8'
        )}
      >
        <div className="container-max px-0 sm:px-8 flex items-center justify-between gap-2 md:gap-4 relative">
          {/* BRAND IDENTITY */}
          <Link href="/" aria-label={`${settings.site_name} home`} className={cn('flex items-center gap-2 md:gap-2.5 group shrink-0 rounded-xl', focusRing)}>
            <div className="flex aspect-square size-10 items-center justify-center rounded-xl shadow-lg shadow-primary/20">
              <BrandLogo src={settings.logo_url} size={40} priority />
            </div>
            <div className="flex flex-col">
              <span className="text-lg md:text-xl font-black tracking-tight text-slate-900 leading-none">
                {brandMain}
                {brandAccent && <span className="text-primary italic">{brandAccent}</span>}
              </span>
              <div className="flex items-center gap-1">
                <span className="h-[1px] w-2 md:w-3 bg-secondary" aria-hidden="true" />
                <span className="text-[9px] font-bold md:font-black uppercase tracking-[0.2em] md:tracking-[0.3em] text-slate-500">
                  {t('nav.coxsBazar')}
                </span>
              </div>
            </div>
          </Link>

          {/* DESKTOP NAV */}
          <nav aria-label="Main" className="hidden lg:flex items-center bg-slate-100/50 p-1.5 rounded-full border border-slate-200/50">
            {links.map((link) => (
              <div key={link.path} className="relative group">
                {link.submenu ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      className={cn(
                        'flex items-center gap-1.5 px-5 py-2 text-[13px] font-bold transition-all rounded-full [&[data-state=open]>svg]:rotate-180',
                        focusRing,
                        isSubmenuActive(link)
                          ? 'text-primary-foreground bg-primary shadow-md shadow-primary/20'
                          : 'text-slate-600 hover:text-primary'
                      )}
                    >
                      {t(link.label)}
                      <ChevronDown className="w-3.5 h-3.5 opacity-60 transition-transform duration-300" aria-hidden="true" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="center" className="w-64 p-3 mt-4 rounded-2xl bg-white/95 backdrop-blur-xl border-slate-100 shadow-2xl">
                      {link.submenu.map((sub) => (
                        <DropdownMenuItem key={sub.path} asChild>
                          <Link
                            href={sub.path}
                            aria-current={isActive(sub.path) ? 'page' : undefined}
                            className="flex items-center gap-3 w-full cursor-pointer rounded-xl p-3 font-bold text-slate-600 hover:text-primary hover:bg-primary/5 focus:bg-primary/5 focus:text-primary transition-all"
                          >
                            <div className="bg-white shadow-sm p-1.5 rounded-lg border border-slate-100">{sub.icon}</div>
                            {t(sub.label)}
                          </Link>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <Link
                    href={link.path}
                    aria-current={isActive(link.path) ? 'page' : undefined}
                    className={cn(
                      'block px-5 py-2 text-[13px] font-bold transition-all rounded-full relative',
                      focusRing,
                      isActive(link.path)
                        ? 'text-primary-foreground bg-primary shadow-md shadow-primary/20'
                        : 'text-slate-600 hover:text-slate-900'
                    )}
                  >
                    {t(link.label)}
                  </Link>
                )}
              </div>
            ))}
          </nav>

          {/* CTA & PROFILE */}
          <div className="flex shrink-0 items-center gap-2 md:gap-3">
            <LanguageToggle />
            <UserDropdown />

            <div className="h-6 md:h-8 w-[1px] bg-slate-200 mx-0.5 md:mx-1 hidden sm:block" aria-hidden="true" />

            {/* Desktop CTA */}
            <Button
              asChild
              variant="secondary"
              className="hidden md:inline-flex relative overflow-hidden hover:bg-secondary-dark px-7 h-11 rounded-full font-black text-xs uppercase tracking-widest shadow-xl shadow-secondary/20 transition-all hover:-translate-y-0.5 active:scale-95 group"
            >
              <Link href="/event">
                <span className="relative z-10 flex items-center gap-2">
                  {t('nav.bookExperience')} <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" aria-hidden="true" />
                </span>
              </Link>
            </Button>

            {/* MOBILE MENU TRIGGER */}
            <Sheet open={isOpen} onOpenChange={setIsOpen}>
              <SheetTrigger asChild>
                <button
                  type="button"
                  aria-label={isOpen ? t('nav.closeMenu') : t('nav.openMenu')}
                  className={cn(
                    'lg:hidden h-10 w-10 shrink-0 flex items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-lg active:scale-90 transition-all',
                    focusRing
                  )}
                >
                  <Menu className="w-5 h-5" aria-hidden="true" />
                </button>
              </SheetTrigger>
              <SheetContent side="right" className="w-full sm:max-w-sm border-none bg-white p-0 flex flex-col">
                <SheetHeader className="p-6 text-left border-b border-slate-100">
                  <SheetTitle className="flex items-center gap-3">
                    <BrandLogo src={settings.logo_url} size={36} className="rounded-xl" />
                    <span className="font-bold text-xl tracking-tight">{settings.site_name}</span>
                  </SheetTitle>
                </SheetHeader>

                <nav aria-label="Mobile" className="p-6 flex flex-col gap-4 overflow-y-auto flex-1">
                  {links.map((link) => (
                    <div key={link.path}>
                      {link.submenu ? (
                        <div className="space-y-3">
                          <p className="text-xs font-bold uppercase tracking-widest text-slate-500 px-1">{t(link.label)}</p>
                          <div className="grid grid-cols-1 gap-2">
                            {link.submenu.map((sub) => (
                              <Link
                                key={sub.path}
                                href={sub.path}
                                onClick={() => setIsOpen(false)}
                                aria-current={isActive(sub.path) ? 'page' : undefined}
                                className={cn(
                                  'flex items-center gap-3 p-3 rounded-xl font-medium text-sm',
                                  focusRing,
                                  isActive(sub.path) ? 'bg-primary/10 text-primary' : 'bg-slate-50 text-slate-700'
                                )}
                              >
                                {sub.icon} {t(sub.label)}
                              </Link>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <Link
                          href={link.path}
                          onClick={() => setIsOpen(false)}
                          aria-current={isActive(link.path) ? 'page' : undefined}
                          className={cn(
                            'flex items-center justify-between py-3 px-1 border-b border-slate-100 font-semibold text-lg rounded-sm',
                            focusRing,
                            isActive(link.path) ? 'text-primary' : 'text-slate-800'
                          )}
                        >
                          {t(link.label)}
                          <ArrowRight className="w-4 h-4 text-primary/60" aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  ))}
                </nav>

                <div className="p-6 pt-0">
                  <Button asChild className="w-full h-14 rounded-2xl font-bold text-base shadow-xl shadow-primary/20">
                    <Link href="/event" onClick={() => setIsOpen(false)}>
                      {t('nav.bookNow')}
                    </Link>
                  </Button>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>
    </div>
  );
}
