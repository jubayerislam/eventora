'use client'
import { Gem, Heart, Leaf, ShieldCheck } from "lucide-react";
import { motion } from 'framer-motion';
const pillars = [
    {
        title: 'Verified Providers',
        desc: 'Every provider and listing is reviewed by our team before it appears on Eventora.',
        icon: ShieldCheck,
    },
    {
        title: 'Clear Information',
        desc: 'Prices, locations and remaining seats are shown up front, before you book.',
        icon: Gem,
    },
    {
        title: 'Respect the Coast',
        desc: 'We encourage hosts and guests to keep Cox’s Bazar’s beaches clean and protected.',
        icon: Leaf,
    },
    {
        title: 'Community Driven',
        desc: 'We help local hosts, guides and small businesses reach more travellers.',
        icon: Heart,
    }
];

const CorePiler = () => {
    const fadeIn = {
        initial: { opacity: 0, y: 20 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true },
        transition: { duration: 0.6 }
    };
    return (
        <section className="py-12 bg-slate-50">
            <div className="container-max px-6">
                <div className="text-center max-w-2xl mx-auto mb-12">
                    <h2 className="text-3xl md:text-5xl font-black text-slate-900 tracking-tighter leading-tight mb-4">
                        Our Core <span className="text-primary italic">Pillars.</span>
                    </h2>
                    <p className="text-sm md:text-base text-slate-500 font-medium">
                        The principles behind how we build Eventora.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                    {pillars.map((pillar, i) => (
                        <motion.div
                            key={i}
                            className="p-8 rounded-panel bg-white border border-slate-100 hover:shadow-2xl transition-all group"
                            {...fadeIn}
                        >
                            <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                                <pillar.icon className="w-6 h-6" aria-hidden="true" />
                            </div>
                            <h3 className="text-lg font-black text-slate-900 mb-3 tracking-tight">{pillar.title}</h3>
                            <p className="text-xs md:text-sm text-slate-500 leading-relaxed font-medium">
                                {pillar.desc}
                            </p>
                        </motion.div>
                    ))}
                </div>
            </div>
        </section>
    );
};

export default CorePiler;