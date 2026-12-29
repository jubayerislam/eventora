import { prisma } from "../../lib/prisma.js";
import { BookingStatus, PaymentStatus, Role, SlotStatus } from "../../../generated/prisma/enums.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { buildMonthlySeries, startOfMonthsAgo } from "../../utils/monthlySeries.js";

const CHART_MONTHS = 6;

/** OWNER sees only data of their own events; ADMIN sees the whole platform. */
const scopeFor = (role: Role, userId: string) => {
    const isOwner = role === Role.OWNER;
    const eventWhere: Prisma.EventWhereInput = isOwner ? { owner: { user_id: userId } } : {};
    const bookingWhere: Prisma.BookingWhereInput = isOwner ? { event: { owner: { user_id: userId } } } : {};
    const paymentWhere: Prisma.PaymentWhereInput = isOwner ? { booking: bookingWhere } : {};
    return { isOwner, eventWhere, bookingWhere, paymentWhere };
};

const getOverviewStats = async (role: Role, userId: string) => {
    const { isOwner, eventWhere, bookingWhere, paymentWhere } = scopeFor(role, userId);

    const [revenue, totalBookings, totalCustomers, totalEvents] = await Promise.all([
        prisma.payment.aggregate({
            where: { ...paymentWhere, status: PaymentStatus.PAID },
            _sum: { amount: true },
        }),
        prisma.booking.count({ where: bookingWhere }),
        isOwner
            ? prisma.customer.count({ where: { bookings: { some: bookingWhere } } })
            : prisma.customer.count({ where: { isDeleted: false } }),
        prisma.event.count({ where: { ...eventWhere, isActive: true, isDeleted: false } }),
    ]);

    return {
        totalRevenue: Math.round((revenue._sum.amount ?? 0) * 100) / 100,
        totalBookings,
        totalCustomers,
        totalEvents,
    };
};

const getChartData = async (role: Role, userId: string) => {
    const { eventWhere, bookingWhere, paymentWhere } = scopeFor(role, userId);
    const now = new Date();

    const [payments, bookingStatuses, topEvents] = await Promise.all([
        prisma.payment.findMany({
            where: {
                ...paymentWhere,
                status: PaymentStatus.PAID,
                createdAt: { gte: startOfMonthsAgo(now, CHART_MONTHS - 1) },
            },
            select: { amount: true, createdAt: true },
        }),
        prisma.booking.groupBy({
            by: ["status"],
            where: bookingWhere,
            _count: { id: true },
        }),
        prisma.event.findMany({
            where: { ...eventWhere, isDeleted: false },
            take: 5,
            orderBy: { bookings: { _count: "desc" } },
            select: { id: true, title: true, _count: { select: { bookings: true } } },
        }),
    ]);

    return {
        revenueData: buildMonthlySeries(payments, CHART_MONTHS, now),
        bookingStatusData: bookingStatuses.map((item) => ({ status: item.status, count: item._count.id })),
        topEventsData: topEvents.map((event) => ({ id: event.id, title: event.title, bookings: event._count.bookings })),
    };
};

const getRecentBookings = async (role: Role, userId: string, limit = 10) => {
    const { bookingWhere } = scopeFor(role, userId);

    return prisma.booking.findMany({
        where: bookingWhere,
        take: limit,
        orderBy: { createdAt: "desc" },
        omit: { ticket_code: true },
        include: {
            customer: { select: { name: true, email: true } },
            event: { select: { id: true, title: true } },
        },
    });
};

const customerBookingSelect = {
    id: true,
    seats: true,
    total_amount: true,
    status: true,
    payment_status: true,
    expires_at: true,
    ticket_issued_at: true,
    createdAt: true,
    event: { select: { id: true, title: true, location: true, images: true } },
    slot: { select: { start_at: true, end_at: true } },
} as const satisfies Prisma.BookingSelect;

/** CUSTOMER home page: only the logged-in customer's own bookings. */
const getCustomerDashboard = async (userId: string) => {
    const now = new Date();
    const own: Prisma.BookingWhereInput = { customer: { user_id: userId } };
    const upcoming: Prisma.BookingWhereInput = {
        ...own,
        status: BookingStatus.CONFIRMED,
        slot: { start_at: { gt: now }, status: SlotStatus.OPEN },
    };
    const paid: Prisma.PaymentWhereInput = { booking: own, status: PaymentStatus.PAID };

    const [totalBookings, upcomingTrips, completedTrips, spent, payments, nextTrips, awaitingPayment, recentBookings] =
        await Promise.all([
            prisma.booking.count({ where: own }),
            prisma.booking.count({ where: upcoming }),
            prisma.booking.count({ where: { ...own, status: BookingStatus.COMPLETED } }),
            prisma.payment.aggregate({ where: paid, _sum: { amount: true } }),
            prisma.payment.findMany({
                where: { ...paid, createdAt: { gte: startOfMonthsAgo(now, CHART_MONTHS - 1) } },
                select: { amount: true, createdAt: true },
            }),
            prisma.booking.findMany({
                where: upcoming,
                orderBy: { slot: { start_at: "asc" } },
                take: 4,
                select: customerBookingSelect,
            }),
            prisma.booking.findMany({
                where: {
                    ...own,
                    status: BookingStatus.PENDING,
                    payment_status: { in: [PaymentStatus.UNPAID, PaymentStatus.FAILED] },
                    slot: { start_at: { gt: now } },
                    OR: [{ expires_at: null }, { expires_at: { gt: now } }],
                },
                orderBy: { createdAt: "desc" },
                take: 3,
                select: customerBookingSelect,
            }),
            prisma.booking.findMany({ where: own, orderBy: { createdAt: "desc" }, take: 5, select: customerBookingSelect }),
        ]);

    return {
        totalBookings,
        upcomingTrips,
        completedTrips,
        totalSpent: Math.round((spent._sum.amount ?? 0) * 100) / 100,
        spendingData: buildMonthlySeries(payments, CHART_MONTHS, now),
        nextTrips,
        awaitingPayment,
        recentBookings,
    };
};

export const DashboardService = {
    getCustomerDashboard,
    getOverviewStats,
    getChartData,
    getRecentBookings,
};
