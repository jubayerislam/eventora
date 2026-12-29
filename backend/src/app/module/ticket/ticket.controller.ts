import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { IActor, ticketService } from "./ticket.service.js";
import { TCheckInSlotsQuery } from "./ticket.validation.js";
import { resolveScopedActor } from "../staff/staff.service.js";

/** C5: staff are resolved to the owner they work for (403 when the staff link is paused / removed). */
const actorOf = (req: Request): Promise<IActor> => resolveScopedActor({ id: req.user!.id, role: req.user!.role });
const param = (req: Request, name: string) => req.params[name] as string;

const ok = <T>(res: Response, message: string, data: T) =>
    sendResponse(res, { httpStatusCode: status.OK, success: true, message, data });

const NO_STORE = "private, no-store";

const getTicket = catchAsync(async (req, res) => {
    res.setHeader("Cache-Control", NO_STORE);
    ok(res, "Ticket retrieved", await ticketService.getCustomerTicket(param(req, "id"), req.user!.id));
});

const scan = catchAsync(async (req, res) => {
    const result = await ticketService.checkInByToken(await actorOf(req), req.body.token);
    ok(res, `Checked in: ${result.customer_name}, ${result.seats} ${result.seats === 1 ? "guest" : "guests"}`, result);
});

const MESSAGES = { CHECK_IN: "Guest checked in", NO_SHOW: "Marked as no-show", UNDO: "Attendance cleared" } as const;

const markAttendance = catchAsync(async (req, res) => {
    const action = req.body.action as keyof typeof MESSAGES;
    ok(res, MESSAGES[action], await ticketService.markAttendance(await actorOf(req), param(req, "id"), action));
});

const listSlots = catchAsync(async (req, res) =>
    ok(res, "Check-in slots retrieved", await ticketService.listSlots(await actorOf(req), res.locals.query as TCheckInSlotsQuery)),
);

const listSlotBookings = catchAsync(async (req, res) =>
    ok(res, "Guest list retrieved", await ticketService.listSlotBookings(await actorOf(req), param(req, "slotId"))),
);

export const ticketController = { getTicket, scan, markAttendance, listSlots, listSlotBookings };
