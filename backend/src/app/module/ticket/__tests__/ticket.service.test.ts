import { beforeEach, describe, expect, it, vi } from "vitest";
import { deriveTicketSecret, signTicketToken } from "../../../utils/ticket.js";

/**
 * Check-in with a mocked Prisma client: valid scan, double check-in (409, also when two scans race),
 * tampered token (400, no database lookup), another owner's event (403) and an unpaid booking (400).
 */
const db = vi.hoisted(() => ({
    booking: { findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
    user: { findMany: vi.fn() },
}));

vi.mock("../../../lib/prisma.js", () => ({ prisma: db }));
vi.mock("../../../config/env.js", () => ({
    envVars: { NODE_ENV: "test", BETTER_AUTH_SECRET: "auth-secret", TICKET_SECRET: undefined },
    isProduction: false,
    appUrl: "http://localhost:3000",
}));

const { ticketService } = await import("../ticket.service.js");

const SECRET = deriveTicketSecret(undefined, "auth-secret");
const CODE = "ABCDEFGHJKMN";
const TOKEN = signTicketToken(CODE, SECRET);
const OWNER = { id: "owner-user", role: "OWNER" as const };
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
    event: { id: "e-1", title: "Surf", owner: { user_id: OWNER.id } },
    slot: { id: "s-1", start_at: new Date(Date.now() + HOUR), end_at: new Date(Date.now() + 3 * HOUR), status: "OPEN" },
    ...over,
});

beforeEach(() => {
    vi.clearAllMocks();
    db.user.findMany.mockResolvedValue([{ id: OWNER.id, name: "Farhana" }]);
});

describe("checkInByToken", () => {
    it("checks a guest in once, then answers 409 with the time", async () => {
        const checkedIn = row({ checked_in_at: new Date(), checked_in_by: OWNER.id });
        db.booking.findUnique.mockResolvedValueOnce(row());
        db.booking.updateMany.mockResolvedValueOnce({ count: 1 });
        db.booking.findUniqueOrThrow.mockResolvedValueOnce(checkedIn);

        const result = await ticketService.checkInByToken(OWNER, TOKEN);
        expect(result).toMatchObject({ booking_id: "b-1", customer_name: "Ayesha", seats: 2, checked_in_by_name: "Farhana" });
        expect(db.booking.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { ticket_code: CODE } }));
        expect(db.booking.updateMany).toHaveBeenCalledWith(
            expect.objectContaining({ where: { id: "b-1", checked_in_at: null, status: "CONFIRMED" } }),
        );

        // second scan
        db.booking.findUnique.mockResolvedValueOnce(checkedIn);
        await expect(ticketService.checkInByToken(OWNER, TOKEN)).rejects.toMatchObject({
            statusCode: 409,
            message: expect.stringMatching(/^Already checked in at .* by Farhana$/),
        });
        expect(db.booking.updateMany).toHaveBeenCalledTimes(1);
    });

    it("answers 409 when another scan won the race", async () => {
        db.booking.findUnique.mockResolvedValueOnce(row());
        db.booking.updateMany.mockResolvedValueOnce({ count: 0 });
        db.booking.findUniqueOrThrow.mockResolvedValueOnce(row({ checked_in_at: new Date(), checked_in_by: OWNER.id }));
        await expect(ticketService.checkInByToken(OWNER, TOKEN)).rejects.toMatchObject({ statusCode: 409 });
    });

    it("rejects a tampered token without touching the database", async () => {
        const tampered = TOKEN.slice(0, -1) + (TOKEN.endsWith("Z") ? "Y" : "Z");
        await expect(ticketService.checkInByToken(OWNER, tampered)).rejects.toMatchObject({ statusCode: 400 });
        expect(db.booking.findUnique).not.toHaveBeenCalled();
    });

    it("refuses another owner's event with 403", async () => {
        db.booking.findUnique.mockResolvedValueOnce(row({ event: { id: "e-2", title: "Other", owner: { user_id: "someone-else" } } }));
        await expect(ticketService.checkInByToken(OWNER, TOKEN)).rejects.toMatchObject({ statusCode: 403 });
        expect(db.booking.updateMany).not.toHaveBeenCalled();
    });

    it("lets an admin check in any event", async () => {
        db.booking.findUnique.mockResolvedValueOnce(row({ event: { id: "e-2", title: "Other", owner: { user_id: "someone-else" } } }));
        db.booking.updateMany.mockResolvedValueOnce({ count: 1 });
        db.booking.findUniqueOrThrow.mockResolvedValueOnce(row({ checked_in_at: new Date(), checked_in_by: "admin" }));
        await expect(ticketService.checkInByToken({ id: "admin", role: "ADMIN" }, TOKEN)).resolves.toMatchObject({ booking_id: "b-1" });
    });

    it("rejects an unpaid booking", async () => {
        db.booking.findUnique.mockResolvedValueOnce(row({ status: "PENDING", payment_status: "UNPAID" }));
        await expect(ticketService.checkInByToken(OWNER, TOKEN)).rejects.toMatchObject({
            statusCode: 400,
            message: "This booking is not confirmed and paid yet",
        });
    });

    it("404 for a validly signed code that is not issued", async () => {
        db.booking.findUnique.mockResolvedValueOnce(null);
        await expect(ticketService.checkInByToken(OWNER, TOKEN)).rejects.toMatchObject({ statusCode: 404 });
    });
});
