import { Router } from "express";
import { Role } from "../../../generated/prisma/enums.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { staffController as c } from "./staff.controller.js";
import { createStaffSchema, updateStaffSchema } from "./staff.validation.js";

/** Mounted under /staff. OWNER manages their staff · STAFF reads their own profile. */
export const staffRoutes: Router = Router();
staffRoutes.get("/me", checkAuth(Role.STAFF), c.me);
staffRoutes.get("/", checkAuth(Role.OWNER), c.list);
staffRoutes.post("/", checkAuth(Role.OWNER), validateRequest(createStaffSchema), c.create);
staffRoutes.patch("/:id", checkAuth(Role.OWNER), validateRequest(updateStaffSchema), c.update);
staffRoutes.delete("/:id", checkAuth(Role.OWNER), c.remove);
