import type { Metadata } from "next";
import EventDashboard from "@/components/module/event/EventDashboard";

export const metadata: Metadata = { title: "All Events", robots: { index: false } };

const AdminEventPage = () => {
  return (
    <EventDashboard
      basePath="/admin-dashboard/event"
      title="All Events"
      description="Review, approve and manage events from all owners."
    />
  );
};

export default AdminEventPage;
