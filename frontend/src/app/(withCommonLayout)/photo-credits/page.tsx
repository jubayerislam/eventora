import type { Metadata } from 'next';
import Image from 'next/image';
import credits from '@/config/photoCredits.json';

export const metadata: Metadata = {
  title: 'Photo credits',
  description: "Photographers and licences of the Cox's Bazar photos used on this site.",
  alternates: { canonical: '/photo-credits' },
};

const link = 'font-semibold text-primary underline-offset-2 hover:underline';

export default function PhotoCreditsPage() {
  return (
    <div className="container-max px-6 py-12 md:py-16">
      <h1 className="text-4xl font-black tracking-tight text-slate-900">Photo credits</h1>
      <p className="mt-3 max-w-2xl leading-relaxed text-slate-600">
        These photos come from Wikimedia Commons. We resized and compressed them, and some are cropped on the page. The
        changed versions are available under the same licence as the original. Some activity photos were taken elsewhere
        and only illustrate the activity. The background video on the sign-in pages is made from these photos and is
        available under CC BY-SA 4.0.
      </p>
      <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {credits.map((c) => (
          <li key={c.file} className="flex gap-4">
            <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-slate-100">
              <Image src={`/images/places/${c.file}.webp`} alt="" fill sizes="112px" className="object-cover" />
            </div>
            <div className="min-w-0 text-sm text-slate-600">
              <a href={c.source} target="_blank" rel="noopener noreferrer" className={`${link} line-clamp-2 break-words`}>{c.title}</a>
              <p>by {c.author}</p>
              {c.licenseUrl ? <a href={c.licenseUrl} target="_blank" rel="noopener noreferrer" className={link}>{c.license}</a> : <p>{c.license}</p>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
