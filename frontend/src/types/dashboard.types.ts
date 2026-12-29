export interface IDashboardOverview {
  totalRevenue: number;
  totalBookings: number;
  totalCustomers: number;
  totalEvents: number;
}

export interface IRevenuePoint {
  /** "2026-07" */
  month: string;
  /** "Jul 2026" */
  label: string;
  revenue: number;
}

export interface IDashboardCharts {
  revenueData: IRevenuePoint[];
  bookingStatusData: { status: string; count: number }[];
  topEventsData: { id: string; title: string; bookings: number }[];
}

export interface IRecentBooking {
  id: string;
  seats: number;
  total_amount: number;
  status: string;
  createdAt: string;
  customer: { name: string; email: string } | null;
  event: { id: string; title: string } | null;
}

export interface ICustomerTrip {
  id: string;
  seats: number;
  total_amount: number;
  status: string;
  payment_status: string;
  expires_at: string | null;
  ticket_issued_at: string | null;
  createdAt: string;
  event: { id: string; title: string; location: string; images: string[] };
  slot: { start_at: string; end_at: string };
}

export interface ICustomerDashboard {
  totalBookings: number;
  upcomingTrips: number;
  completedTrips: number;
  totalSpent: number;
  spendingData: IRevenuePoint[];
  /** Soonest first */
  nextTrips: ICustomerTrip[];
  awaitingPayment: ICustomerTrip[];
  recentBookings: ICustomerTrip[];
}
