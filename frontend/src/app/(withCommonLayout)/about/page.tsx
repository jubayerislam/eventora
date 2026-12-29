import type { Metadata } from 'next';
import AboutBanner from '@/components/module/about/AboutBanner';
import OurStory from '@/components/module/about/OurStory';
import CorePiler from '@/components/module/about/CorePiler';
import BecomeOwner from '@/components/module/about/BecomeOwner';
import FinalCta from '@/components/module/about/FinalCta';
import { getPublicSiteSettings } from '@/lib/siteSettings';

export const metadata: Metadata = {
  title: 'About',
  description:
    "Eventora connects travellers with verified local providers of tours, water sports and events in Cox's Bazar, Bangladesh.",
  alternates: { canonical: '/about' },
  openGraph: { title: 'About Eventora', url: '/about' },
};

export default async function AboutPage() {
  // C3: no "become an owner" pitch on a single business's own site
  const { mode } = await getPublicSiteSettings();
  return (
    <div className="flex flex-col w-full overflow-hidden bg-white">
      <AboutBanner />
      <OurStory />
      <CorePiler />
      {mode !== 'SINGLE_BUSINESS' && <BecomeOwner />}
      <FinalCta />
    </div>
  );
}
