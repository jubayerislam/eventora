import type { Metadata } from "next";
import AdminDiscoveryManager from "@/components/module/discovery/AdminDiscoveryManager";

export const metadata: Metadata = { title: "Categories & recommendations", robots: { index: false } };

const AdminCategoriesPage = () => <AdminDiscoveryManager />;

export default AdminCategoriesPage;
