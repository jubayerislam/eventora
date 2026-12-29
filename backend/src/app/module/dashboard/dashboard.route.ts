import { Router } from "express";
import { DashboardController } from "./dashboard.controller.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { Role } from "../../../generated/prisma/browser.js";

const router: Router = Router();

router.get(
    "/overview",
    checkAuth(Role.ADMIN, Role.OWNER),
    DashboardController.getDashboardOverview
);

router.get(
    "/charts",
    checkAuth(Role.ADMIN, Role.OWNER),
    DashboardController.getDashboardCharts
);

router.get(
    "/recent-bookings",
    checkAuth(Role.ADMIN, Role.OWNER),
    DashboardController.getRecentBookings
);

router.get(
    "/customer",
    checkAuth(Role.CUSTOMER),
    DashboardController.getCustomerDashboard
);

export const dashboardRoutes: Router = router;
