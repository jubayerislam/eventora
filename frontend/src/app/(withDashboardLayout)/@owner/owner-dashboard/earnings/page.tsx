import type { Metadata } from "next";
import OwnerEarnings from "@/components/module/earnings/OwnerEarnings";

export const metadata: Metadata = { title: "Earnings", robots: { index: false } };

const OwnerEarningsPage = () => <OwnerEarnings />;

export default OwnerEarningsPage;
