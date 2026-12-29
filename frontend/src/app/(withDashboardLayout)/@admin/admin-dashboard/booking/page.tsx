import type { Metadata } from "next";
import CustomerBookingDashboard from "@/components/module/booking/CustomerBookingDashboard";

export const metadata: Metadata = { title: "All Bookings", robots: { index: false } };

const AdminBookingPage = () => {
  return (
    <CustomerBookingDashboard
      basePath="/admin-dashboard/booking"
      title="All Bookings"
      description="View and manage bookings across all events."
    />
  );
};

export default AdminBookingPage;
