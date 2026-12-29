import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextFunction, Request, Response } from "express";
import { deriveTicketSecret, signTicketToken } from "../../../utils/ticket.js";

/**
 * C5 staff permissions:
 * - pure scope helpers;
 * - check-in service: staff check in their owner's guests, get 403 for other owners and for other days;
 * - resolveScopedActor: paused / removed staff get 403;
 * - checkAuth: a STAFF session is refused (403) on owner-only routes (earnings, payouts, staff management).
 */
const db = vi.hoisted(() => ({
    booking: { findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), updateMany: vi.fn(), update: vi.fn(), findMany: vi.fn() },
    eventSlot: { findMany: vi.fn(), findUnique: vi.fn() },
    user: { findMany: vi.fn() },
    staff: { findUnique: vi.fn() },
    session: { findUnique: vi.fn() },
}));

vi.mock("../../../lib/prisma.js", () => ({ prisma: db }));
vi.mock("../../../lib/auth.js", () => ({ auth: { api: {} } }));
vi.mock("../../../utils/email.js", () => ({ sendEmail: vi.fn() }));
vi.mock("../../../utils/sessionToken.js", () => ({
    getRawSessionToken: () => "raw",
    resolveSessionToken: () => "session-token",
}));
vi.mock("../../../config/env.js", () => ({
    envVars: { NODE_ENV: "test", BETTER_AUTH_SECRET: "auth-secret", TICKET_SECRET: undefined, ACCESS_TOKEN_SECRET: "x" },
    isProduction: false,
    appUrl: "http://localhost:3000",
}));

const { canManageEventOf, managedOwnerUserId, activeStaffOwner } = await import("../staff.permissions.js");
const { resolveScopedActor } = await import("../staff.service.js");
const { ticketService } = await import("../../ticket/ticket.service.js");
const { checkAuth } = await import("../../../middleware/checkAuth.js");

const OWNER_USER = "owner-user";
const STAFF = { id: "staff-user", role: "STAFF" as const, ownerUserId: OWNER_USER };
const SECRET = deriveTicketSecret(undefined, "auth-secret");
const TOKEN = signTicketToken("ABCDEFGHJKMN", SECRET);
const HOUR = 60 * 60 * 1000;

const row = (over: Record<string, unknown> = {}) => ({
    id: "b-1",
    status: "CONFIRMED",
    payment_status: "PAID",
    total_amount: 4000,
    seats: 2,
    payment_reference: "CW-ABC234",
    checked_in_at: null as Date | null,
    checked_in_by: null as string | null,
    no_show_at: null,
    customer: { name: "Ayesha", phone_number: null },
    event: { id: "e-1", title: "Surf", owner: { user_id: OWNER_USER } },
    slot: { id: "s-1", start_at: new Date(Date.now() + HOUR), end_at: new Date(Date.now() + 3 * HOUR), status: "OPEN" },
    ...over,
});

beforeEach(() => {
    vi.clearAllMocks();
    db.user.findMany.mockResolvedValue([{ id: STAFF.id, name: "Rahim (staff)" }]);
});

describe("scope helpers", () => {
    it("owner → own events, staff → their owner's events, admin → all, others → none", () => {
        expect(managedOwnerUserId({ id: "a", role: "ADMIN" })).toBeNull();
        expect(managedOwnerUserId({ id: OWNER_USER, role: "OWNER" })).toBe(OWNER_USER);
        expect(managedOwnerUserId(STAFF)).toBe(OWNER_USER);
        expect(canManageEventOf(STAFF, OWNER_USER)).toBe(true);
        expect(canManageEventOf(STAFF, "another-owner")).toBe(false);
        expect(canManageEventOf({ id: "s", role: "STAFF" }, OWNER_USER)).toBe(false); // not linked
        expect(canManageEventOf({ id: "c", role: "CUSTOMER" }, OWNER_USER)).toBe(false);
    });

    it("a paused or removed staff link has no owner", () => {
        const link = { is_active: true, isDeleted: false, owner: { user_id: OWNER_USER, isDeleted: false } };
        expect(activeStaffOwner(link)).toBe(OWNER_USER);
        expect(activeStaffOwner({ ...link, is_active: false })).toBeNull();
        expect(activeStaffOwner({ ...link, isDeleted: true })).toBeNull();
        expect(activeStaffOwner({ ...link, owner: { user_id: OWNER_USER, isDeleted: true } })).toBeNull();
        expect(activeStaffOwner(null)).toBeNull();
    });
});

describe("staff check-in", () => {
    it("checks in a guest of the owner's event and records the staff member", async () => {
        db.booking.findUnique.mockResolvedValueOnce(row());
        db.booking.updateMany.mockResolvedValueOnce({ count: 1 });
        db.booking.findUniqueOrThrow.mockResolvedValueOnce(row({ checked_in_at: new Date(), checked_in_by: STAFF.id }));
        const result = await ticketService.checkInByToken(STAFF, TOKEN);
        expect(result).toMatchObject({ booking_id: "b-1", checked_in_by_name: "Rahim (staff)" });
        expect(db.booking.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ checked_in_by: STAFF.id }) }));
    });

    it("403 for another owner's event", async () => {
        db.booking.findUnique.mockResolvedValueOnce(row({ event: { id: "e-2", title: "Other", owner: { user_id: "another-owner" } } }));
        await expect(ticketService.checkInByToken(STAFF, TOKEN)).rejects.toMatchObject({ statusCode: 403 });
        expect(db.booking.updateMany).not.toHaveBeenCalled();
    });

    it("lists only the owner's slots for today, and refuses other days", async () => {
        db.eventSlot.findMany.mockResolvedValueOnce([]);
        await ticketService.listSlots(STAFF, {});
        expect(db.eventSlot.findMany).toHaveBeenCalledWith(
            expect.objectContaining({ where: expect.objectContaining({ event: { owner: { user_id: OWNER_USER } } }) }),
        );
        await expect(ticketService.listSlots(STAFF, { date: "2020-01-01" })).rejects.toMatchObject({ statusCode: 403 });
    });
});

describe("resolveScopedActor", () => {
    it("links an active staff member to their owner", async () => {
        db.staff.findUnique.mockResolvedValueOnce({ is_active: true, isDeleted: false, owner: { user_id: OWNER_USER, isDeleted: false } });
        await expect(resolveScopedActor({ id: STAFF.id, role: "STAFF" })).resolves.toEqual(STAFF);
    });

    it("403 for a paused staff member", async () => {
        db.staff.findUnique.mockResolvedValueOnce({ is_active: false, isDeleted: false, owner: { user_id: OWNER_USER, isDeleted: false } });
        await expect(resolveScopedActor({ id: STAFF.id, role: "STAFF" })).rejects.toMatchObject({ statusCode: 403 });
    });

    it("owners and admins pass through unchanged", async () => {
        await expect(resolveScopedActor({ id: OWNER_USER, role: "OWNER" })).resolves.toEqual({ id: OWNER_USER, role: "OWNER" });
        expect(db.staff.findUnique).not.toHaveBeenCalled();
    });
});

describe("checkAuth with a STAFF session", () => {
    const run = async (...roles: Parameters<typeof checkAuth>) => {
        db.session.findUnique.mockResolvedValueOnce({
            id: "sess",
            token: "session-token",
            createdAt: new Date(Date.now() - HOUR),
            expiresAt: new Date(Date.now() + 23 * HOUR),
            user: { id: STAFF.id, email: "s@x.com", name: "Rahim", role: "STAFF", status: "ACTIVE", isDeleted: false, emailVerified: true },
        });
        const next = vi.fn() as unknown as NextFunction & ReturnType<typeof vi.fn>;
        const req = { cookies: {}, headers: {} } as unknown as Request;
        const res = { setHeader: vi.fn() } as unknown as Response;
        await checkAuth(...roles)(req, res, next);
        return (next as ReturnType<typeof vi.fn>).mock.calls[0]?.[0];
    };

    it("is refused on owner-only routes (earnings, payouts, staff management)", async () => {
        expect(await run("OWNER")).toMatchObject({ statusCode: 403 });
        expect(await run("OWNER", "ADMIN")).toMatchObject({ statusCode: 403 });
    });

    it("passes on check-in routes", async () => {
        expect(await run("OWNER", "STAFF", "ADMIN")).toBeUndefined();
    });
});
