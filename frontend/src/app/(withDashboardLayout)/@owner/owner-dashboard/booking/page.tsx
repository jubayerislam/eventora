import type { Metadata } from "next";
import CustomerBookingDashboard from "@/components/module/booking/CustomerBookingDashboard";

export const metadata: Metadata = { title: "Bookings", robots: { index: false } };

const OwnerBookingPage = () => {
  return (
    <CustomerBookingDashboard
      basePath="/owner-dashboard/booking"
      title="Bookings"
      description="Bookings for your events."
    />
  );
};

export default OwnerBookingPage;
