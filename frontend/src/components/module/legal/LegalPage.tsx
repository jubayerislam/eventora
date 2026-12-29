import type { LucideIcon } from 'lucide-react';
import { CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface LegalSection {
  title: string;
  content: string;
}

interface LegalPageProps {
  eyebrow: string;
  title: string;
  highlight: string;
  intro: string;
  icon: LucideIcon;
  sections: LegalSection[];
  updatedLabel: string;
  accent?: 'primary' | 'secondary';
}

/** Server-rendered layout shared by the policy pages (no client JS needed). */
export default function LegalPage({
  eyebrow,
  title,
  highlight,
  intro,
  icon: Icon,
  sections,
  updatedLabel,
  accent = 'primary',
}: LegalPageProps) {
  const accentText = accent === 'primary' ? 'text-primary' : 'text-secondary-dark';
  const accentBg = accent === 'primary' ? 'bg-primary' : 'bg-secondary';

  return (
    <div className="bg-white min-h-[100dvh]">
      <header className="bg-slate-50 py-12 border-b border-slate-100 flex items-center justify-center">
        <div className="container-max px-6 flex flex-col items-center text-center">
          <div className="max-w-3xl">
            <div className="flex items-center justify-center gap-2 mb-4">
              <Icon size={18} className={accentText} aria-hidden="true" />
              <span className="text-xs font-black uppercase tracking-[0.4em] text-slate-500">{eyebrow}</span>
            </div>
            <h1 className="text-4xl md:text-6xl font-black text-slate-900 tracking-tighter leading-none mb-6">
              {title} <span className={cn('italic', accentText)}>{highlight}</span>
            </h1>
            <p className="text-slate-600 font-medium text-sm md:text-base max-w-xl mx-auto">{intro}</p>
          </div>
        </div>
      </header>

      <section className="container-max px-6 py-12 flex flex-col items-center">
        <div className="max-w-3xl w-full space-y-12">
          {sections.map((section) => (
            <article key={section.title} className="space-y-4">
              <h2 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-3">
                <span className={cn('h-1.5 w-1.5 rounded-full hidden md:block', accentBg)} aria-hidden="true" />
                {section.title}
              </h2>
              <p className="text-slate-600 text-sm md:text-base leading-relaxed font-medium">{section.content}</p>
            </article>
          ))}

          <div className="pt-12 border-t border-slate-100 flex flex-col items-center">
            <div className="flex items-center gap-3 text-slate-500">
              <CheckCircle2 size={16} className={accentText} aria-hidden="true" />
              <p className="text-xs font-black uppercase tracking-widest">{updatedLabel}</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
