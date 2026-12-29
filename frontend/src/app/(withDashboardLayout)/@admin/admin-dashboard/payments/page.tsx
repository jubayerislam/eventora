import type { Metadata } from "next";
import PaymentsToVerify from "@/components/module/payment/PaymentsToVerify";

export const metadata: Metadata = { title: "Payments to verify", robots: { index: false } };

const AdminPaymentsPage = () => <PaymentsToVerify basePath="/admin-dashboard" />;

export default AdminPaymentsPage;
