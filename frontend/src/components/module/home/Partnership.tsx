
import { 
  BarChart3, 
  Globe, 
  ShieldCheck, 
  Zap, 
  MessageCircle, 
  Plus
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import type { DictKey } from '@/i18n';
import { getDictionary } from '@/i18n/server';

const BENEFITS: { title: DictKey; desc: DictKey; icon: React.ReactNode }[] = [
  {
    title: 'partner.b1Title',
    desc: 'partner.b1Desc',
    icon: <Globe className="w-5 h-5 text-primary" aria-hidden="true" />,
  },
  {
    title: 'partner.b2Title',
    desc: 'partner.b2Desc',
    icon: <ShieldCheck className="w-5 h-5 text-emerald-400" aria-hidden="true" />,
  },
  {
    title: 'partner.b3Title',
    desc: 'partner.b3Desc',
    icon: <BarChart3 className="w-5 h-5 text-secondary" aria-hidden="true" />,
  },
  {
    title: 'partner.b4Title',
    desc: 'partner.b4Desc',
    icon: <Zap className="w-5 h-5 text-secondary-light" aria-hidden="true" />,
  },
];

export default async function Partnership() {
  const { t } = await getDictionary();
  return (
    <section className="py-12 bg-slate-900 overflow-hidden relative" aria-labelledby="partnership-heading">
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary/10 blur-[120px] rounded-full -z-0 translate-x-1/2 -translate-y-1/2" aria-hidden="true" />

      <div className="container-max px-6 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
          <div className="space-y-8">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 bg-white/5 border border-white/10 px-4 py-1.5 rounded-full">
                <Plus className="w-3 h-3 text-primary-light" aria-hidden="true" />
                <span className="text-xs font-black uppercase tracking-widest text-white/80">{t('partner.badge')}</span>
              </div>
              <h2 id="partnership-heading" className="text-4xl md:text-6xl font-bold text-white tracking-tighter leading-[1.1]">
                {t('partner.title1')} <br />
                <span className="text-primary-light italic">{t('partner.titleAccent')}</span> {t('partner.title2')}
              </h2>
              <p className="text-base md:text-lg text-slate-300 font-medium leading-relaxed max-w-lg">
                {t('partner.lead')}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4">
              <Button asChild className="w-full sm:w-auto hover:bg-primary-dark h-14 px-10 rounded-full font-black text-xs uppercase tracking-widest shadow-2xl shadow-primary/20 transition-all active:scale-95">
                <Link href="/contact">{t('partner.becomeOwner')}</Link>
              </Button>
              <Link
                href="/contact"
                className="flex items-center gap-3 px-6 py-3 text-sm font-semibold group text-primary-light hover:text-white transition-colors rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-light"
              >
                <span className="h-10 w-10 rounded-full border border-white/10 flex items-center justify-center bg-white/5 group-hover:border-primary transition-all" aria-hidden="true">
                  <MessageCircle className="w-4 h-4" />
                </span>
                {t('partner.contactSupport')}
              </Link>
            </div>
          </div>

          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {BENEFITS.map((benefit) => (
              <li
                key={benefit.title}
                className="p-6 md:p-8 rounded-panel bg-white/5 border border-white/10 backdrop-blur-sm transition-all hover:bg-white/10 hover:border-white/20 group"
              >
                <div className="h-12 w-12 rounded-2xl bg-white/5 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                  {benefit.icon}
                </div>
                <h3 className="text-lg font-black text-white mb-3 tracking-tight">{t(benefit.title)}</h3>
                <p className="text-sm text-slate-300 font-medium leading-relaxed">{t(benefit.desc)}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
