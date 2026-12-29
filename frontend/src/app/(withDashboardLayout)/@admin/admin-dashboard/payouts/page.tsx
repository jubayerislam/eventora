import type { Metadata } from "next";
import AdminPayouts from "@/components/module/earnings/AdminPayouts";

export const metadata: Metadata = { title: "Payouts", robots: { index: false } };

const AdminPayoutsPage = () => <AdminPayouts />;

export default AdminPayoutsPage;
