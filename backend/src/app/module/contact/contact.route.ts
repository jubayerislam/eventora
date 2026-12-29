import { Router } from "express";
import { contactController } from "./contact.controller.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { contactValidationSchema } from "./contact.validation.js";

const router: Router = Router();

// Public, rate limited in routes/index.ts (5 / 15 min / IP)
router.post("/", validateRequest(contactValidationSchema), contactController.sendContactMessage);

export const contactRoutes: Router = router;
