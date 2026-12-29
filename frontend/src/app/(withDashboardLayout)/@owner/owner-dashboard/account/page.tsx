import OwnerProfile from "@/components/module/owner/OwnerProfile";
import OwnerSafetyBanner from "@/components/module/weather/OwnerSafetyBanner";

const OwnerAccountPage = () => {
  return (
    <>
      <OwnerSafetyBanner className="mx-4 mt-4 md:mx-8 md:mt-6" />
      <OwnerProfile />
    </>
  );
};

export default OwnerAccountPage;
