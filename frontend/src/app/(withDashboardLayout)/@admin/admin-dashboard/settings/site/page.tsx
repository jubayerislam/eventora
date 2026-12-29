import type { Metadata } from "next";
import SiteSettingsManager from "@/components/module/settings/SiteSettingsManager";

export const metadata: Metadata = { title: "Site settings", robots: { index: false } };

const AdminSiteSettingsPage = () => <SiteSettingsManager />;

export default AdminSiteSettingsPage;
