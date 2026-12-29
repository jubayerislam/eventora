import type { Metadata } from "next";
import OwnerInsights from "@/components/module/insights/OwnerInsights";

export const metadata: Metadata = { title: "Insights", robots: { index: false } };

const OwnerInsightsPage = () => <OwnerInsights />;

export default OwnerInsightsPage;
