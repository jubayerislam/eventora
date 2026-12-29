import { Router } from "express";
import { Role } from "../../../generated/prisma/browser.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { CustomerController } from "./customer.controller.js";
import { multerUpload } from "../../config/multer.config.js";
import { updateCustomerValidationSchema } from "./customer.validation.js";
import { validateRequest } from "../../middleware/validateRequest.js";



const router: Router = Router();
// Get the logged-in owner's profile
router.get(
	'/profile',
	checkAuth(Role.CUSTOMER),
	CustomerController.getCustomerProfile
);

router.patch(
    '/profile',
    checkAuth(Role.CUSTOMER),
    multerUpload.fields([
        { name: 'profile_picture', maxCount: 1 },
    ]),
    validateRequest(updateCustomerValidationSchema),
    CustomerController.updateCustomerProfile
);

export const customerRoutes: Router = router;