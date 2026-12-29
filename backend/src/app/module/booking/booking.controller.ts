import { timingSafeEqual } from "node:crypto";
import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { bookingService } from "./booking.service.js";
import { AuditAction, auditBefore, recordAudit } from "../audit/audit.service.js";
import { BookingStatus, PaymentStatus } from "../../../generated/prisma/enums.js";
import { paginationFromQuery } from "../../utils/calculatePagination.js";
import { envVars } from "../../config/env.js";
import AppError from "../../errorHelpers/AppError.js";

const enumFromQuery = <T extends string>(value: unknown, values: Record<string, T>): T | undefined =>
    typeof value === "string" && (Object.values(values) as string[]).includes(value) ? (value as T) : undefined;

const createBooking = catchAsync(async (req: Request, res: Response) => {
    const result = await bookingService.createBooking(req.user!.id, req.body);

    sendResponse(res, {
        httpStatusCode: status.CREATED,
        success: true,
        message: result.paymentUrl ? "Booking initialized successfully" : "Booking confirmed",
        data: result,
    });
});

const bookingWithPayLater = catchAsync(async (req: Request, res: Response) => {
    const result = await bookingService.bookingWithPayLater(req.user!.id, req.body);

    sendResponse(res, {
        httpStatusCode: status.CREATED,
        success: true,
        message: "Booking initialized successfully",
        data: result,
    });
});

const initiatePayment = catchAsync(async (req: Request, res: Response) => {
    const result = await bookingService.initiatePayment(req.params.id as string, req.user!.id);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Payment initiated successfully",
        data: result,
    });
});

const getBookings = catchAsync(async (req: Request, res: Response) => {
    const filters = {
        searchTerm: typeof req.query.searchTerm === "string" ? req.query.searchTerm : undefined,
        status: enumFromQuery(req.query.status, BookingStatus),
        payment_status: enumFromQuery(req.query.payment_status, PaymentStatus),
    };

    const result = await bookingService.getBookings(req.user!.id, req.user!.role, filters, paginationFromQuery(req.query));

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Bookings retrieved successfully",
        data: result,
    });
});

const getBookingById = catchAsync(async (req: Request, res: Response) => {
    const result = await bookingService.getBookingById(req.params.id as string, req.user!.id, req.user!.role);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Booking retrieved successfully",
        data: result,
    });
});

const updateBookingStatus = catchAsync(async (req: Request, res: Response) => {
    const before = req.user!.role === "CUSTOMER" ? null : await auditBefore.booking(req.params.id as string);
    const result = await bookingService.updateBookingStatus(
        req.params.id as string,
        req.body.status as BookingStatus,
        req.user!.id,
        req.user!.role,
    );
    if (before) {
        // C6: owner / admin status changes only (customers cancelling their own booking are not audited)
        await recordAudit(req, { action: AuditAction.BOOKING_STATUS_CHANGED, entity: "booking", entity_id: result.id, before, after: { status: result.status, payment_status: result.payment_status } });
    }

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Booking status updated successfully",
        data: result,
    });
});

const deleteBooking = catchAsync(async (req: Request, res: Response) => {
    const result = await bookingService.deleteBooking(req.params.id as string);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Booking cancelled (bookings are kept for payment history)",
        data: result,
    });
});

/**
 * Scheduled job (e.g. Vercel Cron with CRON_SECRET → "Authorization: Bearer <secret>"), run hourly:
 * cancels unpaid bookings whose hold expired and completes CONFIRMED bookings whose slot has ended.
 */
const releaseExpiredBookings = catchAsync(async (req: Request, res: Response) => {
    const secret = envVars.CRON_SECRET;
    const header = req.headers.authorization ?? "";
    const expected = `Bearer ${secret ?? ""}`;

    const valid =
        Boolean(secret) &&
        header.length === expected.length &&
        timingSafeEqual(Buffer.from(header), Buffer.from(expected));

    if (!valid) throw new AppError(status.NOT_FOUND, "Not found");

    const released = await bookingService.releaseExpiredBookings();
    const completed = await bookingService.completeFinishedBookings();

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Expired bookings released, finished bookings completed",
        data: { ...released, ...completed },
    });
});

export const bookingController = {
    createBooking,
    bookingWithPayLater,
    initiatePayment,
    getBookings,
    getBookingById,
    updateBookingStatus,
    deleteBooking,
    releaseExpiredBookings,
};
