/**
 * Data access shared by B4 / B5 / B8: who may see what (scope) and the raw rows the statistics are
 * computed from. Owners only ever see their own events; admins see one owner (?owner_id=) or the platform.
 */
import status from "http-status";
import { Prisma } from "../../../generated/prisma/client.js";
import { BookingStatus, EventStatus, Role, SlotStatus } from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import AppError from "../../errorHelpers/AppError.js";
import { ISlotStat } from "./forecastMath.js";

export interface IInsightsActor {
    id: string;
    role: Role;
}

export interface IInsightsScope {
    /** Owner.id, null = whole platform (admin only) */
    ownerId: string | null;
    ownerName: string | null;
}

export const DAY_MS = 24 * 60 * 60 * 1000;

export const resolveScope = async (actor: IInsightsActor, ownerIdQuery?: string): Promise<IInsightsScope> => {
    if (actor.role === Role.OWNER) {
        const owner = await prisma.owner.findUnique({ where: { user_id: actor.id }, select: { id: true, business_name: true, name: true, isDeleted: true } });
        if (!owner || owner.isDeleted) throw new AppError(status.NOT_FOUND, "Owner profile not found");
        return { ownerId: owner.id, ownerName: owner.business_name ?? owner.name };
    }
    if (actor.role !== Role.ADMIN) throw new AppError(status.FORBIDDEN, "Forbidden");
    if (!ownerIdQuery) return { ownerId: null, ownerName: null };
    const owner = await prisma.owner.findUnique({ where: { id: ownerIdQuery }, select: { id: true, business_name: true, name: true } });
    if (!owner) throw new AppError(status.NOT_FOUND, "Owner not found");
    return { ownerId: owner.id, ownerName: owner.business_name ?? owner.name };
};

export const scopeEventWhere = (scope: IInsightsScope, eventId?: string): Prisma.EventWhereInput => ({
    isDeleted: false,
    ...(scope.ownerId ? { owner_id: scope.ownerId } : {}),
    ...(eventId ? { id: eventId } : {}),
});

/** Events a price can be suggested for: approved, active, paid, not deleted. */
export const pricedEventWhere = (scope: IInsightsScope, eventId?: string): Prisma.EventWhereInput => ({
    ...scopeEventWhere(scope, eventId),
    isActive: true,
    status: EventStatus.APPROVED,
    // free events have no price to suggest
    per_person_price: { gt: 0 },
});

/**
 * "Demand" bookings: everything except holds that expired unpaid (cancelled by the system). A booking that
 * a person cancelled still showed demand and counts as a cancellation.
 */
export const demandBookingWhere: Prisma.BookingWhereInput = {
    OR: [{ status: { not: BookingStatus.CANCELLED } }, { cancelled_by_role: { not: null } }],
};

export interface IBookingRow {
    event_id: string;
    createdAt: Date;
    seats: number;
    total_amount: number;
    status: BookingStatus;
    payment_status: string;
    cancelled_at: Date | null;
    cancelled_by_role: Role | null;
    slot: { start_at: Date };
}

export const loadBookings = async (scope: IInsightsScope, since: Date, eventId?: string): Promise<IBookingRow[]> =>
    prisma.booking.findMany({
        where: { ...demandBookingWhere, createdAt: { gte: since }, event: scopeEventWhere(scope, eventId) },
        select: {
            event_id: true,
            createdAt: true,
            seats: true,
            total_amount: true,
            status: true,
            payment_status: true,
            cancelled_at: true,
            cancelled_by_role: true,
            slot: { select: { start_at: true } },
        },
        orderBy: { createdAt: "asc" },
    });

export interface ISlotRow extends ISlotStat {
    id: string;
    event_id: string;
}

/** Non-cancelled slots starting in [from, to). booked = capacity − remaining seats. */
export const loadSlots = async (scope: IInsightsScope, from: Date, to: Date, eventId?: string): Promise<ISlotRow[]> => {
    const rows = await prisma.eventSlot.findMany({
        where: { status: SlotStatus.OPEN, start_at: { gte: from, lt: to }, event: scopeEventWhere(scope, eventId) },
        select: { id: true, event_id: true, start_at: true, capacity: true, remaining_seats: true },
        orderBy: { start_at: "asc" },
    });
    return rows.map((r) => ({ id: r.id, event_id: r.event_id, start_at: r.start_at, capacity: r.capacity, booked: Math.max(0, r.capacity - r.remaining_seats) }));
};

export const isPaid = (row: IBookingRow) => row.payment_status === "PAID";
export const isPersonCancelled = (row: IBookingRow) => row.status === BookingStatus.CANCELLED && row.cancelled_by_role !== null;
