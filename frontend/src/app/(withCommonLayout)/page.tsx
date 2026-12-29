import Hero from "@/components/module/home/Hero";
import CategoryRow from "@/components/module/home/CategoryRow";
import Locations from "@/components/module/home/Location";
import Partnership from "@/components/module/home/Partnership";
import EventSlider from "@/components/module/home/PopularEvent";
import ReviewSlider from "@/components/module/home/Review";
import WorkProcess from "@/components/module/home/WorkProcess";
import SeaToday from "@/components/module/weather/SeaToday";
import { getCategoriesAction } from "@/components/services/discovery.actions";
import { getPublicSiteSettings } from "@/lib/siteSettings";
import RecommendedForYou from "@/components/module/discovery/RecommendedForYou";

export default async function Home() {
  // C3: the partner pitch ("Become an Owner") is a marketplace feature
  const [{ mode }, categoriesResult] = await Promise.all([getPublicSiteSettings(), getCategoriesAction()]);
  const categories = categoriesResult.success ? (categoriesResult.data ?? []) : [];
  return (
    <div className="w-full">
      <Hero categories={categories} />
      <CategoryRow categories={categories} />
      <div className="container-max px-6 bg-white py-6">
        <SeaToday />
      </div>
      <RecommendedForYou />
      <Locations />
      <EventSlider />
      <WorkProcess />
      {mode !== "SINGLE_BUSINESS" && <Partnership />}
      <ReviewSlider />
    </div>
  );
}
