import type { Metadata } from "next";
import StaffHome from "@/components/module/staff/StaffHome";

export const metadata: Metadata = { title: "Check-in", robots: { index: false } };

const StaffDashboardPage = () => <StaffHome />;

export default StaffDashboardPage;
