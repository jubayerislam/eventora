import type { Metadata } from "next";
import SafetyAlertsList from "@/components/module/weather/SafetyAlertsList";

export const metadata: Metadata = { title: "Sea safety", robots: { index: false } };

const AdminSafetyPage = () => <SafetyAlertsList basePath="/admin-dashboard" isAdmin />;

export default AdminSafetyPage;
