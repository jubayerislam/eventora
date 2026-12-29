'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';

const btn =
  'h-12 w-12 rounded-full border border-slate-200 flex items-center justify-center hover:bg-slate-900 hover:text-white transition-all bg-white shadow-sm active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';

export default function ReviewSliderControls({ targetId }: { targetId: string }) {
  const scroll = (direction: 'left' | 'right') => {
    const el = document.getElementById(targetId);
    if (!el) return;
    const move = direction === 'left' ? -el.clientWidth : el.clientWidth;
    el.scrollTo({ left: el.scrollLeft + move, behavior: 'smooth' });
  };

  return (
    <div className="flex items-center gap-3">
      <button type="button" onClick={() => scroll('left')} aria-label="Previous reviews" aria-controls={targetId} className={btn}>
        <ChevronLeft size={20} aria-hidden="true" />
      </button>
      <button type="button" onClick={() => scroll('right')} aria-label="Next reviews" aria-controls={targetId} className={btn}>
        <ChevronRight size={20} aria-hidden="true" />
      </button>
    </div>
  );
}
