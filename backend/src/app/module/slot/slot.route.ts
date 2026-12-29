import { Router } from "express";
import { slotController } from "./slot.controller.js";
import { checkAuth, optionalAuth } from "../../middleware/checkAuth.js";
import { Role } from "../../../generated/prisma/enums.js";
import { validateQuery, validateRequest } from "../../middleware/validateRequest.js";
import {
    createRecurringSlotsValidationSchema,
    createSlotsValidationSchema,
    listSlotsQuerySchema,
    updateSlotValidationSchema,
} from "./slot.validation.js";

/** Mounted under /event — event-scoped slot routes (/event/:id/slots...). */
export const eventSlotRouter: Router = Router({ mergeParams: true });

// Public: OPEN future slots of an approved event. Owner of the event / admin: all slots.
eventSlotRouter.get("/:id/slots", optionalAuth, validateQuery(listSlotsQuerySchema), slotController.listSlots);

// Owner of the event / admin: one slot, an array of slots or { slots: [...] }
eventSlotRouter.post(
    "/:id/slots",
    checkAuth(Role.OWNER, Role.ADMIN),
    validateRequest(createSlotsValidationSchema),
    slotController.createSlots,
);

// Owner of the event / admin: weekly schedule → slots (Asia/Dhaka), max 200 per request
eventSlotRouter.post(
    "/:id/slots/recurring",
    checkAuth(Role.OWNER, Role.ADMIN),
    validateRequest(createRecurringSlotsValidationSchema),
    slotController.createRecurringSlots,
);

/** Mounted under /slots */
const router: Router = Router();

// Public details of a bookable slot (booking page)
router.get("/:id", slotController.getSlotById);

// Owner of the event / admin: change time and/or capacity
router.patch("/:id", checkAuth(Role.OWNER, Role.ADMIN), validateRequest(updateSlotValidationSchema), slotController.updateSlot);

// Owner of the event / admin: delete (no bookings) or cancel (cancels + refunds its bookings)
router.delete("/:id", checkAuth(Role.OWNER, Role.ADMIN), slotController.cancelSlot);

export const slotRoutes: Router = router;
