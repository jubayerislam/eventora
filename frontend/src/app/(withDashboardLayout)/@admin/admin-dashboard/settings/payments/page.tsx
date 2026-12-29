import type { Metadata } from "next";
import PaymentSettingsManager from "@/components/module/payment/PaymentSettingsManager";

export const metadata: Metadata = { title: "Payment options", robots: { index: false } };

const AdminPaymentSettingsPage = () => <PaymentSettingsManager />;

export default AdminPaymentSettingsPage;
