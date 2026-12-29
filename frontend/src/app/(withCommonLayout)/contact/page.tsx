import type { Metadata } from 'next';
import Image from 'next/image';
import { Mail, Phone, MapPin } from 'lucide-react';
import ContactForm from '@/components/module/contact/ContactForm';
import { siteConfig } from '@/config/site';
import { getPublicSiteSettings } from '@/lib/siteSettings';
import { phoneHref } from '@/lib/siteSettings.shared';

export const metadata: Metadata = {
  title: 'Contact',
  description: "Questions about a booking, or want to list your experiences on Eventora? Get in touch with our team in Cox's Bazar.",
  alternates: { canonical: '/contact' },
};

export default async function ContactPage() {
  // C2: phone / e-mail come from the admin's site settings (offices stay in src/config/site.ts)
  const settings = await getPublicSiteSettings();
  const phone = settings.contact_phone || siteConfig.contact.phone;
  const email = settings.contact_email || siteConfig.contact.email;
  return (
    <div className="relative min-h-[100dvh] flex items-center justify-center py-12 overflow-hidden">
      <div className="absolute inset-0 z-0" aria-hidden="true">
        <Image
          src="/images/places/himchari-2.webp"
          alt=""
          fill
          sizes="100vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-slate-900/80 backdrop-blur-[4px]" />
      </div>

      <div className="container-max px-6 relative z-10 max-w-6xl">
        <div className="text-center text-white mb-10 space-y-2">
          <h1 className="text-3xl md:text-4xl font-black tracking-tight">
            Contact <span className="text-primary-light">Us</span>
          </h1>
          <p className="max-w-xl mx-auto text-sm text-slate-200 font-medium leading-relaxed">
            Have a question about a booking, or want to list your experiences as an owner? Send us a message and our team will
            get back to you.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white/5 backdrop-blur-2xl border border-white/10 p-8 md:p-12 flex flex-col justify-between space-y-8 rounded-panel">
            <address className="not-italic space-y-8">
              {siteConfig.offices.map((office) => (
                <div key={office.label} className="flex gap-4">
                  <div className="h-10 w-10 rounded-full bg-secondary flex items-center justify-center shrink-0 shadow-lg shadow-secondary/20">
                    <MapPin size={18} className="text-white" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-secondary-light text-xs font-black uppercase tracking-[0.2em]">{office.label}</h2>
                    <p className="text-slate-100 text-sm leading-relaxed max-w-[280px]">{office.address}</p>
                  </div>
                </div>
              ))}

              <div className="space-y-4 border-t border-white/10 pt-8">
                <a
                  href={phoneHref(phone)}
                  className="flex items-center gap-4 text-slate-100 hover:text-white w-fit rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-light"
                >
                  <span className="h-9 w-9 rounded-full bg-primary/20 flex items-center justify-center shrink-0 border border-primary/30">
                    <Phone size={14} className="text-primary-light" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-bold">{phone}</span>
                </a>
                <a
                  href={`mailto:${email}`}
                  className="flex items-center gap-4 text-slate-100 hover:text-white w-fit rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-light"
                >
                  <span className="h-9 w-9 rounded-full bg-primary/20 flex items-center justify-center shrink-0 border border-primary/30">
                    <Mail size={14} className="text-primary-light" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-bold">{email}</span>
                </a>
              </div>
            </address>
          </div>

          <div className="bg-white p-8 md:p-12 flex flex-col justify-center rounded-panel shadow-xl border border-slate-100">
            <h2 className="text-2xl font-black text-slate-900 mb-6">
              Get in <span className="text-primary">Touch</span>
            </h2>
            <ContactForm />
          </div>
        </div>
      </div>
    </div>
  );
}
