import type { Metadata } from "next";
import StaffManager from "@/components/module/staff/StaffManager";

export const metadata: Metadata = { title: "Staff", robots: { index: false } };

const OwnerStaffPage = () => <StaffManager />;

export default OwnerStaffPage;
