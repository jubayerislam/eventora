import type { Metadata } from "next";
import DashBoardReviewList from "@/components/module/review/DashBoardReviewList";

export const metadata: Metadata = { title: "Reviews", robots: { index: false } };

const AdminDashboardReviewPage = () => {
  return <DashBoardReviewList />;
};

export default AdminDashboardReviewPage;
