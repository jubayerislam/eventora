import type { Metadata } from "next";
import CheckInDashboard from "@/components/module/ticket/CheckInDashboard";

export const metadata: Metadata = { title: "Check-in", robots: { index: false } };

const OwnerCheckInPage = () => <CheckInDashboard basePath="/owner-dashboard" />;

export default OwnerCheckInPage;
