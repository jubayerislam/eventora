import { Router } from "express";
import { bookingController } from "./booking.controller.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { Role } from "../../../generated/prisma/enums.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { BookingValidation } from "./booking.validation.js";

const router: Router = Router();

// Create booking + Stripe checkout (Customer only)
router.post(
    "/",
    checkAuth(Role.CUSTOMER),
    validateRequest(BookingValidation.createBookingValidationSchema),
    bookingController.createBooking,
);

// Book now, pay later (Customer only)
router.post(
    "/pay-later",
    checkAuth(Role.CUSTOMER),
    validateRequest(BookingValidation.createBookingValidationSchema),
    bookingController.bookingWithPayLater,
);

// Start / resume checkout for an unpaid booking (Customer only)
router.post("/initiate-payment/:id", checkAuth(Role.CUSTOMER), bookingController.initiatePayment);

// Scheduled job: cancel unpaid bookings whose hold expired (requires CRON_SECRET)
router.get("/cron/release-expired", bookingController.releaseExpiredBookings);

// List bookings (Customer: own, Owner: own events, Admin: all)
router.get("/", checkAuth(Role.ADMIN, Role.OWNER, Role.CUSTOMER), bookingController.getBookings);

// Single booking (scoped the same way)
router.get("/:id", checkAuth(Role.ADMIN, Role.OWNER, Role.CUSTOMER), bookingController.getBookingById);

// Status change — state machine enforced in the service
router.patch(
    "/:id/status",
    checkAuth(Role.ADMIN, Role.OWNER, Role.CUSTOMER),
    validateRequest(BookingValidation.updateBookingStatusValidationSchema),
    bookingController.updateBookingStatus,
);

// Admin "delete" = cancel (soft); history is kept
router.delete("/:id", checkAuth(Role.ADMIN), bookingController.deleteBooking);

export const bookingRoutes: Router = router;
