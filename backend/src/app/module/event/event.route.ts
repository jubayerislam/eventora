import { Router } from "express";
import { eventController } from "./event.controller.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { Role } from "../../../generated/prisma/enums.js";
import { multerUpload } from "../../config/multer.config.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import {
    createEventValidationSchema,
    updateEventActiveStatusValidationSchema,
    updateEventStatusValidationSchema,
    updateEventValidationSchema,
} from "./event.validation.js";

const router: Router = Router();

// Create new event (Owner only)
router.post(
    "/",
    checkAuth(Role.OWNER),
    multerUpload.fields([{ name: "images", maxCount: 5 }]),
    validateRequest(createEventValidationSchema),
    eventController.createEvent,
);

// Public listing (approved + active only, safe fields)
router.get("/", eventController.getAllEvents);

// C10: map pins (public, same filters as the listing)
router.get("/map", eventController.getEventsForMap);

// Owner: own events / Admin: all events
router.get("/auth", checkAuth(Role.OWNER, Role.ADMIN), eventController.getEventForAuthenticatedUser);

// Owner (own event, any status) / Admin: full event details
router.get("/auth/:id", checkAuth(Role.OWNER, Role.ADMIN), eventController.getEventByIdForAuthenticatedUser);

// Public event details (approved + active only, approved reviews only)
router.get("/:id", eventController.getEventById);

// Update event content (Owner of the event / Admin). status & isActive are NOT accepted here.
router.patch(
    "/:id",
    checkAuth(Role.OWNER, Role.ADMIN),
    multerUpload.fields([{ name: "images", maxCount: 5 }]),
    validateRequest(updateEventValidationSchema),
    eventController.updateEvent,
);

// Moderation status (Admin only)
router.patch(
    "/:id/status",
    checkAuth(Role.ADMIN),
    validateRequest(updateEventStatusValidationSchema),
    eventController.updateStatus,
);

// Activate / deactivate (Owner of the event / Admin). Body { isActive?: boolean } — toggles when omitted.
router.patch(
    "/:id/active-status",
    checkAuth(Role.OWNER, Role.ADMIN),
    validateRequest(updateEventActiveStatusValidationSchema),
    eventController.updateActiveStatus,
);

// Soft delete (Owner of the event / Admin)
router.delete("/:id", checkAuth(Role.OWNER, Role.ADMIN), eventController.deleteEvent);

export const eventRoutes: Router = router;
