import type { Metadata } from "next";
import RefundsList from "@/components/module/payment/RefundsList";

export const metadata: Metadata = { title: "Refunds", robots: { index: false } };

const OwnerRefundsPage = () => <RefundsList basePath="/owner-dashboard" />;

export default OwnerRefundsPage;
