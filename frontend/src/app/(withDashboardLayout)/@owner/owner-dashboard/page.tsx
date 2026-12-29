import type { Metadata } from "next";
import BusinessDashboard from "@/components/module/dashboard/BusinessDashboard";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };

const OwnerDashboardPage = () => <BusinessDashboard role="OWNER" />;

export default OwnerDashboardPage;
