'use client';

import { useState } from 'react';
import { 
  Search, Ticket, ShieldCheck, CheckCircle2, Smile, Star,
  PlusCircle, SearchCheck, LayoutDashboard, Waves, TrendingUp,
  ArrowRight, Users, Briefcase
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useT } from '@/i18n/I18nProvider';

export default function WorkProcess() {
  const [activeView, setActiveView] = useState<'customer' | 'owner'>('customer');
  const t = useT();

  const customerSteps = [
    { title: t('how.c1Title'), sub: t('how.c1Sub'), desc: t('how.c1Desc'), icon: <Search /> },
    { title: t('how.c2Title'), sub: t('how.c2Sub'), desc: t('how.c2Desc'), icon: <Ticket /> },
    { title: t('how.c3Title'), sub: t('how.c3Sub'), desc: t('how.c3Desc'), icon: <ShieldCheck /> },
    { title: t('how.c4Title'), sub: t('how.c4Sub'), desc: t('how.c4Desc'), icon: <CheckCircle2 /> },
    { title: t('how.c5Title'), sub: t('how.c5Sub'), desc: t('how.c5Desc'), icon: <Smile /> },
    { title: t('how.c6Title'), sub: t('how.c6Sub'), desc: t('how.c6Desc'), icon: <Star /> },
  ];

  const ownerSteps = [
    { title: t('how.o1Title'), sub: t('how.o1Sub'), desc: t('how.o1Desc'), icon: <PlusCircle /> },
    { title: t('how.o2Title'), sub: t('how.o2Sub'), desc: t('how.o2Desc'), icon: <SearchCheck /> },
    { title: t('how.o3Title'), sub: t('how.o3Sub'), desc: t('how.o3Desc'), icon: <LayoutDashboard /> },
    { title: t('how.o4Title'), sub: t('how.o4Sub'), desc: t('how.o4Desc'), icon: <Waves /> },
    { title: t('how.o5Title'), sub: t('how.o5Sub'), desc: t('how.o5Desc'), icon: <TrendingUp /> },
  ];

  const currentSteps = activeView === 'customer' ? customerSteps : ownerSteps;

  return (
    <section className="py-12 bg-white relative overflow-hidden" aria-labelledby="how-it-works-heading">
      {/* Background Accent */}
      <div className="absolute top-0 right-0 w-1/3 h-full bg-slate-50/50 -z-10" aria-hidden="true" />
      
      <div className="container-max px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-16">
          
          {/* LEFT COLUMN: NAVIGATION & TITLE */}
          <div className="lg:col-span-4 space-y-8">
            <div className="space-y-4">
              <div className="h-1 w-12 bg-primary rounded-full" />
              <h2 id="how-it-works-heading" className="text-3xl md:text-5xl font-black text-slate-900 tracking-tighter leading-tight">
                {t('how.title1')} <br /> <span className="text-primary italic">{t('how.titleAccent')}</span>
              </h2>
              <p className="text-sm md:text-base text-slate-500 font-medium leading-relaxed max-w-xs">
                {t('how.lead')}
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <button 
                type="button"
                aria-pressed={activeView === 'customer'}
                aria-controls="how-it-works-steps"
                onClick={() => setActiveView('customer')}
                className={cn(
                  "flex items-center justify-between p-5 rounded-2xl border transition-all group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                  activeView === 'customer' ? "bg-white border-primary shadow-xl shadow-primary/5" : "bg-transparent border-slate-100 opacity-70 hover:opacity-100"
                )}
              >
                <div className="flex items-center gap-4">
                  <div className={cn("p-2.5 rounded-xl", activeView === 'customer' ? "bg-primary text-white" : "bg-slate-100 text-slate-400")}>
                    <Users size={20} aria-hidden="true" />
                  </div>
                  <span className="font-black text-xs uppercase tracking-widest">{t('how.forCustomers')}</span>
                </div>
                <ArrowRight aria-hidden="true" size={16} className={cn("transition-transform", activeView === 'customer' ? "translate-x-0" : "-translate-x-2")} />
              </button>

              <button 
                type="button"
                aria-pressed={activeView === 'owner'}
                aria-controls="how-it-works-steps"
                onClick={() => setActiveView('owner')}
                className={cn(
                  "flex items-center justify-between p-5 rounded-2xl border transition-all group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                  activeView === 'owner' ? "bg-white border-primary shadow-xl shadow-primary/5" : "bg-transparent border-slate-100 opacity-70 hover:opacity-100"
                )}
              >
                <div className="flex items-center gap-4">
                  <div className={cn("p-2.5 rounded-xl", activeView === 'owner' ? "bg-primary text-white" : "bg-slate-100 text-slate-400")}>
                    <Briefcase size={20} aria-hidden="true" />
                  </div>
                  <span className="font-black text-xs uppercase tracking-widest">{t('how.forOwners')}</span>
                </div>
                <ArrowRight aria-hidden="true" size={16} className={cn("transition-transform", activeView === 'owner' ? "translate-x-0" : "-translate-x-2")} />
              </button>
            </div>
          </div>

          {/* RIGHT COLUMN: THE STEPS TIMELINE */}
          <div className="lg:col-span-8">
            <div id="how-it-works-steps" aria-live="polite" className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-10 md:gap-y-16">
              {currentSteps.map((step, index) => (
                <div key={step.sub} className="relative group">
                  {/* Step Background Index */}
                  <span aria-hidden="true" className="absolute -top-6 left-0 text-5xl font-black text-slate-200 group-hover:text-primary/5 transition-colors select-none pointer-events-none">
                    0{index + 1}
                  </span>
                  
                  <div className="relative pt-2 space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 flex items-center justify-center rounded-xl bg-white border border-slate-100 text-primary shadow-sm transition-all group-hover:border-primary/30 group-hover:shadow-lg group-hover:shadow-primary/10">
                        {step.icon}
                      </div>
                      <p className="text-xs font-black uppercase tracking-[0.2em] text-primary">
                        {step.title}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-lg md:text-xl font-black text-slate-900 tracking-tight">
                        {step.sub}
                      </h3>
                      <p className="text-xs md:text-sm text-slate-500 font-medium leading-relaxed max-w-[240px]">
                        {step.desc}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}