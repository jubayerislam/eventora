import type { Metadata } from "next";
import AdminOwnerDashboard from "@/components/module/owner/AdminOwnerDashboard";

export const metadata: Metadata = { title: "Owners", robots: { index: false } };

const AdminOwnerPage = () => {
  return <AdminOwnerDashboard />;
};

export default AdminOwnerPage;
