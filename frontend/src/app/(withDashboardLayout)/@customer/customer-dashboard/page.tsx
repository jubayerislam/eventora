import type { Metadata } from "next";
import CustomerDashboard from "@/components/module/dashboard/CustomerDashboard";
import { getVerifiedTokenPayload } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };

const CustomerDashboardPage = async () => {
  const user = await getVerifiedTokenPayload();
  return <CustomerDashboard name={user?.name ?? ""} />;
};

export default CustomerDashboardPage;
