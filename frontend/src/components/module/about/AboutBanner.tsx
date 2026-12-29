'use client';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';

const AboutBanner = () => {
  return (
    <section className="relative py-16 md:py-24 w-full flex items-center justify-center overflow-hidden">
      <div className="absolute inset-0 z-0">
        <Image
          src="/images/places/moon-boats.webp"
          alt=""
          fill
          sizes="100vw"
          className="object-cover"
          priority
        />
        <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" aria-hidden="true" />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-900 via-slate-900/60 to-transparent" aria-hidden="true" />
      </div>

      <div className="container-max w-full px-6 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
          className="space-y-8"
        >
          <div className="inline-flex items-center gap-3 bg-primary/20 backdrop-blur-md border border-white/20 px-5 py-2 rounded-full">
            <div className="h-2 w-2 rounded-full bg-primary-light motion-safe:animate-pulse" aria-hidden="true" />
            <span className="text-xs font-black uppercase tracking-[0.3em] text-white">About Eventora</span>
          </div>

          <h1 className="text-4xl md:text-7xl font-black text-white leading-[0.95] tracking-tighter">
            Experiences in Cox&apos;s Bazar,{' '}
            <span className="text-primary-light italic block">made easy to book.</span>
          </h1>

          <p className="text-lg md:text-xl text-slate-200 max-w-2xl leading-relaxed font-medium">
            Eventora is an online marketplace that connects travellers with local providers of tours, water sports and
            events — so you can discover, compare and book in one place.
          </p>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 pt-4">
            <Button
              asChild
              className="h-14 px-6 rounded-2xl bg-white text-slate-900 hover:bg-slate-100 font-black uppercase tracking-widest text-xs transition-all shadow-2xl hover:-translate-y-1"
            >
              <Link href="/event">Explore Experiences</Link>
            </Button>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

export default AboutBanner;
