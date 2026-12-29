import { Router } from "express";
import { authRoutes } from "../app/module/auth/auth.route.js";
import { ownerRoutes } from "../app/module/owner/owner.route.js";
import { UserRoutes } from "../app/module/user/user.route.js";
import { eventRoutes } from "../app/module/event/event.route.js";
import { eventSlotRouter, slotRoutes } from "../app/module/slot/slot.route.js";
import { reviewRoutes } from "../app/module/review/review.route.js";
import { bookingRoutes } from "../app/module/booking/booking.route.js";
import { customerRoutes } from "../app/module/customer/customer.route.js";
import { adminRoutes } from "../app/module/admin/admin.route.js";
import { emailRoutes } from "../app/module/email/email.route.js";
import { dashboardRoutes } from "../app/module/dashboard/dashboard.route.js";
import { contactRoutes } from "../app/module/contact/contact.route.js";
import {
    bookingPaymentRoutes,
    paymentAccountRoutes,
    paymentSettingsRoutes,
    paymentSubmissionRoutes,
    refundRoutes,
} from "../app/module/manualPayment/manualPayment.route.js";
import { bookingTicketRoutes, checkInRoutes } from "../app/module/ticket/ticket.route.js";
import { weatherRoutes } from "../app/module/weather/weather.route.js";
import { notificationRoutes } from "../app/module/notification/notification.route.js";
import { auditRoutes } from "../app/module/audit/audit.route.js";
import { categoryRoutes } from "../app/module/category/category.route.js";
import { recommendationRoutes } from "../app/module/recommendation/recommendation.route.js";
import { healthRoutes } from "../app/module/health/health.route.js";
import { siteSettingsRoutes } from "../app/module/siteSettings/siteSettings.route.js";
import { earningsRoutes, payoutRoutes } from "../app/module/ledger/ledger.route.js";
import { staffRoutes } from "../app/module/staff/staff.route.js";
import { authRateLimiter, contactRateLimiter, emailRateLimiter } from "../app/middleware/rateLimiter.js";
// B4/B5/B8 insights & pricing · B7 risk flags
import { insightsRoutes } from "../app/module/insights/insights.route.js";
import { riskRoutes } from "../app/module/risk/risk.route.js";
// B6 customer assistant (read-only chatbot)
import { assistantRoutes } from "../app/module/assistant/assistant.route.js";

const router: Router = Router();

// Liveness / readiness probes (Docker healthcheck, uptime monitors). No auth, no rate limit.
router.use("/health", healthRoutes);

router.use("/auth", authRateLimiter, authRoutes);
router.use("/user", UserRoutes);
router.use("/owner", ownerRoutes);
router.use("/event", eventSlotRouter);
router.use("/event", eventRoutes);
router.use("/slots", slotRoutes);
router.use("/review", reviewRoutes);
router.use("/booking", bookingPaymentRoutes);
router.use("/booking", bookingTicketRoutes);
router.use("/booking", bookingRoutes);
router.use("/payment-settings", paymentSettingsRoutes);
router.use("/payment-accounts", paymentAccountRoutes);
router.use("/payment-submissions", paymentSubmissionRoutes);
router.use("/refunds", refundRoutes);
router.use("/check-in", checkInRoutes);
router.use("/customer", customerRoutes);
router.use("/admin", adminRoutes);
router.use("/email", emailRateLimiter, emailRoutes);
router.use("/contact", contactRateLimiter, contactRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/weather", weatherRoutes);
router.use("/notifications", notificationRoutes);
router.use("/audit-logs", auditRoutes);
// C2/C3 white-label settings & site mode · C4 earnings ledger & payouts · C5 staff
router.use("/settings", siteSettingsRoutes);
router.use("/earnings", earningsRoutes);
router.use("/payouts", payoutRoutes);
router.use("/staff", staffRoutes);
router.use("/categories", categoryRoutes);
router.use("/recommendations", recommendationRoutes);
router.use("/insights", insightsRoutes);
router.use("/risk", riskRoutes);
router.use("/assistant", assistantRoutes);

export const indexRoutes: Router = router;
