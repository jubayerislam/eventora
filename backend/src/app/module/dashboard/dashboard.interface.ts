export interface IDashboardOverview {
    totalRevenue: number;
    totalBookings: number;
    totalCustomers: number;
    totalEvents: number;
}

export interface IRevenueChartData {
    month: string;
    label: string;
    revenue: number;
}

export interface IBookingStatusChartData {
    status: string;
    count: number;
}

export interface ITopEventChartData {
    id: string;
    title: string;
    bookings: number;
}

export interface IDashboardChartData {
    revenueData: IRevenueChartData[];
    bookingStatusData: IBookingStatusChartData[];
    topEventsData: ITopEventChartData[];
}
