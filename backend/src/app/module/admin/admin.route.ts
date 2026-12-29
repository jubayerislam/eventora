import { Router } from "express";
import { Role } from "../../../generated/prisma/browser.js";
import { checkAuth } from "../../middleware/checkAuth.js";

import { multerUpload } from "../../config/multer.config.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { AdminController } from "./admin.controller.js";
import { updateAdminValidationSchema } from "./admin.validation.js";



const router: Router = Router();
// Get the logged-in owner's profile
router.get(
    '/profile',
    checkAuth(Role.ADMIN),
    AdminController.getAdminProfile
);

router.patch(
    '/profile',
    checkAuth(Role.ADMIN),
    multerUpload.fields([
        { name: 'profile_picture', maxCount: 1 },
    ]),
    validateRequest(updateAdminValidationSchema),
    AdminController.updateAdminProfile
);

export const adminRoutes: Router = router;