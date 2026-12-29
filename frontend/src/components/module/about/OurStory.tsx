'use client'
import { motion } from 'framer-motion';
import { Clock, Gem, Leaf, ShieldCheck } from 'lucide-react';
import Image from 'next/image';
const fadeIn = {
    initial: { opacity: 0, y: 20 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true },
    transition: { duration: 0.6 }
};
const OurStory = () => {

    return (
        <section className="py-12 bg-white overflow-hidden relative">
            <div className="absolute top-0 right-0 w-1/3 h-full bg-slate-50/50 -z-10" aria-hidden="true" />
            <div className="container-max px-6 grid grid-cols-1 lg:grid-cols-12 gap-16 items-center">

                <motion.div className="lg:col-span-5 space-y-8" {...fadeIn}>
                    <div className="space-y-4">
                        <div className="h-1 w-12 bg-primary rounded-full" />
                        <h2 className="text-3xl md:text-5xl font-black text-slate-900 tracking-tighter leading-tight">
                            Crafting the <br /> <span className="text-primary italic">Perfect Wave.</span>
                        </h2>
                        <p className="text-base md:text-lg text-slate-500 font-medium leading-relaxed">
                            Eventora was built to make it simple to find and book local experiences on the world&apos;s longest natural sea beach — and to help local providers reach more guests.
                        </p>
                    </div>

                    <div className="space-y-6">
                        <p className="text-sm md:text-base text-slate-600 leading-relaxed">
                            Travellers browse events, check availability and pay online. Providers apply to join, get verified by our team, and manage their listings and bookings from a dashboard.
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
                            {[
                                { label: 'Verified Partners', icon: ShieldCheck },
                                { label: 'Online Booking', icon: Clock },
                                { label: 'Secure Payment', icon: Gem },
                                { label: 'Local Providers', icon: Leaf }
                            ].map((item, i) => (
                                <div key={i} className="flex items-center gap-3">
                                    <div className="h-6 w-6 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                                        <item.icon className="w-3.5 h-3.5" aria-hidden="true" />
                                    </div>
                                    <span className="text-xs font-black text-slate-800 uppercase tracking-tight">{item.label}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </motion.div>

                {/* Right Side Image - Fixed Rounding */}
                <motion.div className="lg:col-span-7 relative" {...fadeIn}>
                    <div className="relative aspect-video rounded-panel md:rounded-[3rem] overflow-hidden shadow-2xl border-4 border-white shadow-primary/10">
                        <Image
                            src="/images/places/inani-2.webp"
                            alt=""
                            sizes="(min-width: 1024px) 58vw, 100vw"
                            fill
                            className="object-cover"
                        />
                    </div>
                    {/* Decorative element */}
                    <div className="absolute -bottom-6 -right-6 h-32 w-32 bg-primary/10 rounded-full blur-3xl -z-10" />
                </motion.div>
            </div>
        </section>
    );
};

export default OurStory;