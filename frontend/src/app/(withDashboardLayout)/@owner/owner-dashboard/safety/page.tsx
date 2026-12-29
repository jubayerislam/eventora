import type { Metadata } from "next";
import SafetyAlertsList from "@/components/module/weather/SafetyAlertsList";

export const metadata: Metadata = { title: "Sea safety", robots: { index: false } };

const OwnerSafetyPage = () => <SafetyAlertsList basePath="/owner-dashboard" />;

export default OwnerSafetyPage;
