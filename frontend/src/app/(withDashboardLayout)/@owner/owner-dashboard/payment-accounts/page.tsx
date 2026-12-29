import type { Metadata } from "next";
import PaymentAccountsManager from "@/components/module/payment/PaymentAccountsManager";

export const metadata: Metadata = { title: "Payment accounts", robots: { index: false } };

const OwnerPaymentAccountsPage = () => <PaymentAccountsManager mode="owner" />;

export default OwnerPaymentAccountsPage;
