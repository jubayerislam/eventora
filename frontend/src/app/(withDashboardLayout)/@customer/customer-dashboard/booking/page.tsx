import type { Metadata } from "next";
import CustomerBookingDashboard from "@/components/module/booking/CustomerBookingDashboard";

export const metadata: Metadata = { title: "My Bookings", robots: { index: false } };

const BookingPage = () => {
  return <CustomerBookingDashboard />;
};

export default BookingPage;
