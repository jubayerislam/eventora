import type { Metadata } from "next";
import RiskFlagsList from "@/components/module/insights/RiskFlagsList";

export const metadata: Metadata = { title: "Risk flags", robots: { index: false } };

const AdminRiskFlagsPage = () => <RiskFlagsList />;

export default AdminRiskFlagsPage;
