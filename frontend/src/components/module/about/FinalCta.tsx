import { Button } from "@/components/ui/button";
import Link from "next/link";


const FinalCta = () => {
    return (
        <section className="py-12 bg-white relative overflow-hidden">
            <div className="container-max px-6">
                <div className="relative bg-slate-50 rounded-panel p-12  text-center space-y-6 overflow-hidden shadow-sm border border-slate-100">
                    <div className="absolute top-0 right-0 w-1/3 h-full bg-primary/5 -z-10 blur-3xl" aria-hidden="true" />
                    <div className="space-y-4 relative z-10">
                        <h2 className="text-3xl md:text-5xl font-black text-slate-900 tracking-tighter leading-tight">
                            Ready to Experience <br /> the <span className="text-primary italic">Next Wave?</span>
                        </h2>
                        <p className="text-base md:text-lg text-slate-500 font-medium leading-relaxed max-w-2xl mx-auto">
                            Whether you&apos;re looking for an adventure or want to host one, Eventora helps you get started.
                        </p>
                    </div>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-4 relative z-10">
                        <Button asChild className="w-full sm:w-auto hover:bg-primary-dark h-12 px-10 rounded-full font-black text-sm uppercase tracking-widest shadow-xl shadow-primary/20 transition-all">
                            <Link href="/event">Explore Experiences</Link>
                        </Button>
                        <Button asChild variant="outline" className="w-full sm:w-auto h-12 px-10 rounded-full border-slate-200 text-slate-700 hover:bg-slate-50 font-black text-sm uppercase tracking-widest transition-all">
                            <Link href="/contact">Contact Support</Link>
                        </Button>
                    </div>
                </div>
            </div>
        </section>
    )
}

export default FinalCta;