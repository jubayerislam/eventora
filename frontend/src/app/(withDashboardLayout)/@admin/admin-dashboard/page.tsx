import type { Metadata } from "next";
import BusinessDashboard from "@/components/module/dashboard/BusinessDashboard";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };

const AdminDashboardPage = () => <BusinessDashboard role="ADMIN" />;

export default AdminDashboardPage;
