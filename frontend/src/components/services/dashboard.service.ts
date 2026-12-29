/** Dashboard analytics for React Query — throws client-side with the backend message. */
import { unwrap } from "@/lib/api/unwrap";
import { getCustomerDashboardAction, getDashboardChartsAction, getDashboardOverviewAction, getRecentBookingsAction } from "./dashboard.actions";

export const getDashboardOverview = () => unwrap(getDashboardOverviewAction());
export const getDashboardCharts = () => unwrap(getDashboardChartsAction());
export const getRecentBookings = (limit?: number) => unwrap(getRecentBookingsAction(limit));
export const getCustomerDashboard = () => unwrap(getCustomerDashboardAction());
