import { Router } from "express";
import { UserController } from "./user.controller.js";
import { multerUpload } from "../../config/multer.config.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { createOwnerSchema } from "./user.validation.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { Role } from "../../../generated/prisma/enums.js";
import { marketplaceOnly } from "../siteSettings/siteSettings.route.js";

const router: Router = Router();

// Create an owner account (Admin only)
router.post(
	"/create-owner",
	checkAuth(Role.ADMIN),
	marketplaceOnly, // C3: single-business mode has exactly one owner
	multerUpload.fields([
		{ name: "trade_license", maxCount: 1 },
		{ name: "profile_picture", maxCount: 1 },
	]),
	validateRequest(createOwnerSchema),
	UserController.createOwner,
);

export const UserRoutes: Router = router;
