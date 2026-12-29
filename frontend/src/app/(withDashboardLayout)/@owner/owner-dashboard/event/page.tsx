import type { Metadata } from "next";
import OwnerEventDashboard from "@/components/module/event/OwnerEventDashboard";

export const metadata: Metadata = { title: "My Events", robots: { index: false } };

const OwnerEventPage = () => {
  return <OwnerEventDashboard />;
};

export default OwnerEventPage;
