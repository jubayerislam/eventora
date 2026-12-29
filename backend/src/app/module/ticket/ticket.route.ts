import { Router } from "express";
import { Role } from "../../../generated/prisma/enums.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { validateQuery, validateRequest } from "../../middleware/validateRequest.js";
import { checkInRateLimiter } from "../../middleware/rateLimiter.js";
import { ticketController as c } from "./ticket.controller.js";
import { checkInSlotsQuerySchema, markAttendanceSchema, scanTicketSchema } from "./ticket.validation.js";

/** Mounted under /booking (before the booking routes): the customer's QR e-ticket. */
export const bookingTicketRoutes: Router = Router();
bookingTicketRoutes.get("/:id/ticket", checkAuth(Role.CUSTOMER), c.getTicket);

/** Mounted under /check-in — owner (own events) / staff (their owner's events, C5) / admin (all events). */
export const checkInRoutes: Router = Router();
checkInRoutes.post("/scan", checkAuth(Role.OWNER, Role.STAFF, Role.ADMIN), checkInRateLimiter, validateRequest(scanTicketSchema), c.scan);
checkInRoutes.get("/slots", checkAuth(Role.OWNER, Role.STAFF, Role.ADMIN), validateQuery(checkInSlotsQuerySchema), c.listSlots);
checkInRoutes.get("/slots/:slotId/bookings", checkAuth(Role.OWNER, Role.STAFF, Role.ADMIN), c.listSlotBookings);
checkInRoutes.patch("/bookings/:id", checkAuth(Role.OWNER, Role.STAFF, Role.ADMIN), validateRequest(markAttendanceSchema), c.markAttendance);
