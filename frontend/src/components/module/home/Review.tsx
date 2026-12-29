import Image from 'next/image';
import { Star, Quote } from 'lucide-react';
import { API_BASE_URL } from '@/config/site';
import type { IReview } from '@/types/review.types';
import ReviewSliderControls from './ReviewSliderControls';
import { getDictionary } from '@/i18n/server';

/**
 * Fetches real, admin-approved reviews. If the endpoint is unavailable
 * (e.g. it still requires auth) or returns nothing, the section is hidden —
 * we never show placeholder testimonials.
 */
async function getApprovedReviews(): Promise<IReview[]> {
  if (!API_BASE_URL) return [];
  try {
    const res = await fetch(`${API_BASE_URL}/review?status=APPROVED&limit=6`, {
      next: { revalidate: 300 },
    });
    if (!res.ok) return [];
    const json = await res.json();
    const list = Array.isArray(json?.data?.data) ? json.data.data : Array.isArray(json?.data) ? json.data : [];
    return (list as IReview[]).filter((r) => r && r.status === 'APPROVED' && r.comment);
  } catch {
    return [];
  }
}

export default async function ReviewSlider() {
  const reviews = await getApprovedReviews();
  if (reviews.length === 0) return null;
  const { t } = await getDictionary();

  return (
    <section className="py-20 bg-white overflow-hidden" aria-labelledby="reviews-heading">
      <div className="container-max px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 gap-8">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <span className="h-1 w-8 bg-primary rounded-full" aria-hidden="true" />
              <span className="text-xs font-black uppercase tracking-[0.3em] text-primary">{t('reviews.eyebrow')}</span>
            </div>
            <h2 id="reviews-heading" className="text-4xl md:text-5xl font-black text-slate-900 tracking-tight leading-[1.1]">
              {t('reviews.title1')} <span className="text-primary italic">{t('reviews.titleAccent')}</span>
            </h2>
            <p className="text-slate-600">{t('reviews.lead')}</p>
          </div>
          {reviews.length > 1 && <ReviewSliderControls targetId="reviews-slider" />}
        </div>

        <ul id="reviews-slider" className="flex gap-6 overflow-x-auto snap-x snap-mandatory scrollbar-hide pb-8">
          {reviews.map((item) => (
            <li key={item.id} className="min-w-[90%] md:min-w-[45%] lg:min-w-[32%] snap-start">
              <figure className="h-full bg-slate-50/50 p-8 rounded-panel border border-slate-100 flex flex-col justify-between transition-all duration-500 hover:bg-white hover:shadow-[0_20px_40px_-15px_rgba(0,0,0,0.05)] group">
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <div className="flex gap-0.5" role="img" aria-label={t('reviews.rated', { rating: item.rating })}>
                      {[...Array(5)].map((_, i) => (
                        <Star
                          key={i}
                          size={12}
                          aria-hidden="true"
                          className={i < item.rating ? 'fill-secondary text-secondary' : 'text-slate-200'}
                        />
                      ))}
                    </div>
                    <Quote className="text-slate-200 group-hover:text-primary/20 transition-colors" size={24} aria-hidden="true" />
                  </div>
                  <blockquote className="text-base font-bold text-slate-700 tracking-tight leading-relaxed line-clamp-4">
                    &ldquo;{item.comment}&rdquo;
                  </blockquote>
                </div>

                <figcaption className="mt-8 pt-6 border-t border-slate-100/50 flex items-center gap-3">
                  <div className="relative h-10 w-10 rounded-full overflow-hidden bg-white border border-slate-200 shrink-0">
                    {item.customer?.profile_picture ? (
                      <Image src={item.customer.profile_picture} alt="" fill sizes="40px" className="object-cover" />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center font-black text-primary bg-primary/5 uppercase text-xs" aria-hidden="true">
                        {item.customer?.name?.charAt(0) ?? '?'}
                      </div>
                    )}
                  </div>
                  <div className="overflow-hidden">
                    <p className="font-black text-slate-900 text-sm tracking-tight truncate">{item.customer?.name ?? t('reviews.guest')}</p>
                    {item.event?.title && (
                      <p className="text-xs font-bold text-slate-500 truncate">
                        {t('reviews.event')} <span className="text-primary italic">{item.event.title}</span>
                      </p>
                    )}
                  </div>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
