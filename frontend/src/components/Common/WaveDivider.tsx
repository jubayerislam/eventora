import { cn } from '@/lib/utils';

/** Two drifting wave layers at the bottom of a `relative overflow-hidden` section. Set the colour of the next section with `text-*`. */
const WAVE = 'M0 40 C 180 10 360 10 540 40 S 900 70 1080 40 S 1260 70 1440 40 V80 H0 Z';

const Layer = ({ className }: { className: string }) => (
  <svg viewBox="0 0 2880 80" preserveAspectRatio="none" className={cn('absolute bottom-0 left-0 h-full w-[200%]', className)}>
    <path d={WAVE} fill="currentColor" />
    <path d={WAVE} fill="currentColor" transform="translate(1440 0)" />
  </svg>
);

export default function WaveDivider({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn('pointer-events-none absolute inset-x-0 -bottom-px h-12 text-white md:h-20', className)}>
      <Layer className="animate-wave-drift-slow opacity-40" />
      <Layer className="top-3 animate-wave-drift" />
    </div>
  );
}
