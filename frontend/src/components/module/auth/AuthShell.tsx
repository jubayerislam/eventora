"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import LanguageToggle from "@/components/Common/LanguageToggle";

interface AuthAside {
  icon: LucideIcon;
  heading: ReactNode;
  text: string;
  ctaHint: string;
  ctaLabel: string;
  ctaHref: string;
}

interface AuthShellProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** Optional brand panel shown on md+ screens. */
  aside?: AuthAside;
  asideSide?: "left" | "right";
  /** Small footer under the form (e.g. "Don't have an account?" on mobile). */
  footer?: ReactNode;
}

/**
 * Shared layout for login / register / forgot / reset pages so they look the
 * same. The background is a silent, looping tour of Cox's Bazar made from the photos
 * listed on /photo-credits. The poster stays visible while the video loads, and is
 * the only thing shown to users who prefer reduced motion.
 */
export default function AuthShell({
  title,
  subtitle,
  children,
  aside,
  asideSide = "left",
  footer,
}: AuthShellProps) {
  const reduceMotion = useReducedMotion();
  const AsideIcon = aside?.icon;

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden p-4 sm:p-6">
      <LanguageToggle className="absolute right-4 top-4 z-10" />
      <div className="fixed inset-0 -z-10 bg-slate-900 bg-[url(/BackgroundFile/coxs-bazar-tour-poster.webp)] bg-cover bg-center" aria-hidden="true">
        <video
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          poster="/BackgroundFile/coxs-bazar-tour-poster.webp"
          tabIndex={-1}
          className="h-full w-full object-cover motion-reduce:hidden"
        >
          <source src="/BackgroundFile/coxs-bazar-tour.mp4" type="video/mp4" />
        </video>
        <div className="absolute inset-0 bg-slate-950/25" />
      </div>

      <motion.div
        initial={reduceMotion ? false : { opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        className={cn(
          "w-full overflow-hidden rounded-3xl border border-white/20 bg-slate-950/50 shadow-2xl backdrop-blur-xl",
          aside ? "grid max-w-4xl md:grid-cols-2" : "max-w-md",
        )}
      >
        {aside && AsideIcon && (
          <div
            className={cn(
              "hidden flex-col justify-between gap-10 border-white/5 bg-gradient-to-br from-primary-dark/60 to-transparent p-12 md:flex",
              asideSide === "left" ? "border-r" : "order-2 border-l",
            )}
          >
            <div className="space-y-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary shadow-lg shadow-primary/20">
                <AsideIcon className="text-white" size={28} aria-hidden="true" />
              </div>
              <p className="text-4xl font-black leading-none tracking-tighter text-white">{aside.heading}</p>
              <p className="max-w-[260px] text-sm font-medium leading-relaxed text-neutral-300">{aside.text}</p>
            </div>

            <div className="space-y-4">
              <p className="text-xs font-bold uppercase tracking-widest text-white/60">{aside.ctaHint}</p>
              <Link
                href={aside.ctaHref}
                className="group inline-flex items-center gap-2 rounded-2xl bg-white px-8 py-4 text-xs font-black uppercase tracking-widest text-black transition-colors duration-300 hover:bg-primary hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-neutral-900"
              >
                {aside.ctaLabel}
                <ArrowRight size={16} aria-hidden="true" className="transition-transform group-hover:translate-x-1" />
              </Link>
            </div>
          </div>
        )}

        <div className={cn("bg-slate-950/45 p-6 sm:p-8 md:p-12", aside && asideSide === "right" && "order-1")}>
          <div className="mx-auto max-w-sm space-y-8">
            <div className="space-y-2 text-center md:text-left">
              <h1 className="text-2xl font-black tracking-tight text-white">{title}</h1>
              {subtitle && <p className="text-sm font-medium text-neutral-300">{subtitle}</p>}
            </div>
            {children}
            {footer}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
