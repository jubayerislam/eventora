"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import type { ApiResult } from "@/types/api.types";
import type { ICustomerDashboard, IDashboardCharts, IDashboardOverview, IRecentBooking } from "@/types/dashboard.types";

// Admin: whole platform. Owner: own events only (scoped by the API).
export async function getDashboardOverviewAction(): Promise<ApiResult<IDashboardOverview>> {
  return safeRequest(() => httpClient.get<IDashboardOverview>("/dashboard/overview"), "Failed to load the dashboard totals");
}

export async function getDashboardChartsAction(): Promise<ApiResult<IDashboardCharts>> {
  return safeRequest(() => httpClient.get<IDashboardCharts>("/dashboard/charts"), "Failed to load the dashboard charts");
}

export async function getRecentBookingsAction(limit = 6): Promise<ApiResult<IRecentBooking[]>> {
  return safeRequest(() => httpClient.get<IRecentBooking[]>(`/dashboard/recent-bookings?limit=${limit}`), "Failed to load the recent bookings");
}

/** Customer: own bookings only. */
export async function getCustomerDashboardAction(): Promise<ApiResult<ICustomerDashboard>> {
  return safeRequest(() => httpClient.get<ICustomerDashboard>("/dashboard/customer"), "Failed to load your dashboard");
}
