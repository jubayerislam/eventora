import { Router } from "express";
import { checkAuth } from "../../middleware/checkAuth.js";
import { validateQuery } from "../../middleware/validateRequest.js";
import { notificationController as c } from "./notification.controller.js";
import { listNotificationsQuerySchema } from "./notification.validation.js";

/** Mounted under /notifications — A5 in-app notifications of the logged-in user (any role). */
const router: Router = Router();

router.get("/", checkAuth(), validateQuery(listNotificationsQuerySchema), c.list);
router.get("/unread-count", checkAuth(), c.unreadCount);
router.patch("/read-all", checkAuth(), c.markAllRead);
router.patch("/:id/read", checkAuth(), c.markRead);

export const notificationRoutes: Router = router;
