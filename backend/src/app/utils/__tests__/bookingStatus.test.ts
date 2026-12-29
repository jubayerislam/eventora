import { describe, expect, it } from "vitest";
import { evaluateBookingTransition, IBookingTransitionInput } from "../bookingStatus.js";
import { BookingStatus, PaymentReceiver, PaymentStatus, Role } from "../../../generated/prisma/enums.js";

const base: IBookingTransitionInput = {
    role: Role.ADMIN,
    from: BookingStatus.PENDING,
    to: BookingStatus.CANCELLED,
    paymentStatus: PaymentStatus.UNPAID,
    isBookingCustomer: false,
    isEventOwner: false,
};

const run = (overrides: Partial<IBookingTransitionInput>) => evaluateBookingTransition({ ...base, ...overrides });

describe("booking status state machine", () => {
    it("customer can cancel only their own booking", () => {
        expect(run({ role: Role.CUSTOMER, isBookingCustomer: true })).toMatchObject({ allowed: true, releaseSeats: true });
        expect(run({ role: Role.CUSTOMER, isBookingCustomer: false })).toMatchObject({ allowed: false, status: 403 });
    });

    it("customer cannot confirm or complete", () => {
        expect(
            run({ role: Role.CUSTOMER, isBookingCustomer: true, to: BookingStatus.CONFIRMED, paymentStatus: PaymentStatus.PAID }),
        ).toMatchObject({ allowed: false, status: 403 });
        expect(run({ role: Role.CUSTOMER, isBookingCustomer: true, from: BookingStatus.CONFIRMED, to: BookingStatus.COMPLETED })).toMatchObject({
            allowed: false,
        });
    });

    it("owner is limited to bookings of their own events", () => {
        expect(run({ role: Role.OWNER, isEventOwner: false })).toMatchObject({ allowed: false, status: 403 });
        expect(run({ role: Role.OWNER, isEventOwner: true })).toMatchObject({ allowed: true });
    });

    it("nobody can confirm an unpaid booking", () => {
        expect(run({ role: Role.OWNER, isEventOwner: true, to: BookingStatus.CONFIRMED })).toMatchObject({ allowed: false, status: 400 });
        expect(run({ role: Role.ADMIN, to: BookingStatus.CONFIRMED })).toMatchObject({ allowed: false });
        expect(run({ role: Role.ADMIN, to: BookingStatus.CONFIRMED, paymentStatus: PaymentStatus.PAID })).toMatchObject({ allowed: true });
    });

    it("COMPLETED only from CONFIRMED and never releases seats", () => {
        expect(run({ to: BookingStatus.COMPLETED })).toMatchObject({ allowed: false });
        expect(run({ from: BookingStatus.CONFIRMED, to: BookingStatus.COMPLETED, paymentStatus: PaymentStatus.PAID })).toEqual({
            allowed: true,
            releaseSeats: false,
            refund: false,
        });
    });

    it("terminal states cannot change", () => {
        expect(run({ from: BookingStatus.CANCELLED, to: BookingStatus.PENDING })).toMatchObject({ allowed: false });
        expect(run({ from: BookingStatus.COMPLETED, to: BookingStatus.CANCELLED })).toMatchObject({ allowed: false });
        expect(run({ from: BookingStatus.CANCELLED, to: BookingStatus.CANCELLED })).toMatchObject({ allowed: false });
    });

    it("cancelling a paid booking requires a refund", () => {
        expect(run({ from: BookingStatus.CONFIRMED, paymentStatus: PaymentStatus.PAID })).toEqual({
            allowed: true,
            releaseSeats: true,
            refund: true,
        });
    });

    describe("A2: PAYMENT_SUBMITTED", () => {
        const submit = (overrides: Partial<IBookingTransitionInput> = {}) =>
            run({
                role: Role.CUSTOMER,
                isBookingCustomer: true,
                from: BookingStatus.PENDING,
                to: BookingStatus.PAYMENT_SUBMITTED,
                via: "payment_submission",
                ...overrides,
            });
        const verify = (to: BookingStatus, overrides: Partial<IBookingTransitionInput> = {}) =>
            run({
                role: Role.OWNER,
                isEventOwner: true,
                from: BookingStatus.PAYMENT_SUBMITTED,
                to,
                via: "payment_verification",
                receiver: PaymentReceiver.OWNER,
                ...overrides,
            });

        it("customer submits a TrxID: PENDING -> PAYMENT_SUBMITTED only via the submission flow", () => {
            expect(submit()).toEqual({ allowed: true, releaseSeats: false, refund: false });
            expect(submit({ via: "status_endpoint" })).toMatchObject({ allowed: false, status: 400 });
            expect(submit({ role: Role.OWNER, isEventOwner: true })).toMatchObject({ allowed: false, status: 403 });
            expect(submit({ isBookingCustomer: false })).toMatchObject({ allowed: false, status: 403 });
            expect(submit({ paymentStatus: PaymentStatus.PAID })).toMatchObject({ allowed: false, status: 400 });
            expect(submit({ from: BookingStatus.CONFIRMED })).toMatchObject({ allowed: false, status: 400 });
            expect(submit({ from: BookingStatus.CANCELLED })).toMatchObject({ allowed: false, status: 400 });
        });

        it("receiver confirms, rejects (back to PENDING) or rejects + cancels (seats released)", () => {
            expect(verify(BookingStatus.CONFIRMED)).toEqual({ allowed: true, releaseSeats: false, refund: false });
            expect(verify(BookingStatus.PENDING)).toEqual({ allowed: true, releaseSeats: false, refund: false });
            expect(verify(BookingStatus.CANCELLED)).toEqual({ allowed: true, releaseSeats: true, refund: false });
            expect(verify(BookingStatus.CONFIRMED, { role: Role.ADMIN, isEventOwner: false })).toMatchObject({ allowed: true });
        });

        it("customer, other owners and platform-received payments are refused", () => {
            expect(verify(BookingStatus.CONFIRMED, { role: Role.CUSTOMER, isBookingCustomer: true })).toMatchObject({
                allowed: false,
                status: 403,
            });
            expect(verify(BookingStatus.CONFIRMED, { isEventOwner: false })).toMatchObject({ allowed: false, status: 403 });
            expect(verify(BookingStatus.CONFIRMED, { receiver: PaymentReceiver.PLATFORM })).toMatchObject({ allowed: false, status: 403 });
            expect(verify(BookingStatus.CONFIRMED, { role: Role.ADMIN, receiver: PaymentReceiver.PLATFORM })).toMatchObject({
                allowed: true,
            });
        });

        it("a submitted payment cannot be bypassed through the status endpoint", () => {
            const viaStatus = { from: BookingStatus.PAYMENT_SUBMITTED, via: "status_endpoint" as const };
            expect(run({ ...viaStatus, to: BookingStatus.CONFIRMED, paymentStatus: PaymentStatus.PAID })).toMatchObject({
                allowed: false,
                status: 400,
            });
            expect(run({ ...viaStatus, to: BookingStatus.CANCELLED })).toMatchObject({ allowed: false, status: 400 });
            expect(run({ ...viaStatus, role: Role.CUSTOMER, isBookingCustomer: true, to: BookingStatus.CANCELLED })).toMatchObject({
                allowed: false,
            });
            // verification only applies to submitted payments
            expect(run({ from: BookingStatus.PENDING, to: BookingStatus.CONFIRMED, via: "payment_verification" })).toMatchObject({
                allowed: false,
                status: 400,
            });
            // nobody moves a booking back to PENDING by hand
            expect(run({ from: BookingStatus.CONFIRMED, to: BookingStatus.PENDING, paymentStatus: PaymentStatus.PAID })).toMatchObject({
                allowed: false,
            });
        });
    });
});
