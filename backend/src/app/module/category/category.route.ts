import { Router } from "express";
import { Role } from "../../../generated/prisma/enums.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { categoryController } from "./category.controller.js";
import { createCategoryValidationSchema, updateCategoryValidationSchema } from "./category.validation.js";

const router: Router = Router();

// Public: active categories (+ number of visible events) and popular tags for the filter panel
router.get("/", categoryController.listPublic);
router.get("/tags", categoryController.popularTags);

// Admin: manage categories
router.get("/admin", checkAuth(Role.ADMIN), categoryController.listAll);
router.post("/", checkAuth(Role.ADMIN), validateRequest(createCategoryValidationSchema), categoryController.create);
router.patch("/:id", checkAuth(Role.ADMIN), validateRequest(updateCategoryValidationSchema), categoryController.update);
router.delete("/:id", checkAuth(Role.ADMIN), categoryController.remove);

export const categoryRoutes: Router = router;
