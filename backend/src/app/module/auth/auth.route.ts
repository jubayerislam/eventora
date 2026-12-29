import { Router } from "express";
import { authController } from "./auth.controller.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import {
    changePasswordZodSchema,
    createCustomerZodSchema,
    forgetPasswordZodSchema,
    loginZodSchema,
    resendVerificationZodSchema,
    resetPasswordZodSchema,
    verifyEmailZodSchema,
} from "./auth.validation.js";
import { Role } from "../../../generated/prisma/enums.js";
import { checkAuth } from "../../middleware/checkAuth.js";

const router: Router = Router();

router.post("/register", validateRequest(createCustomerZodSchema), authController.registerCustomer);
router.post("/login", validateRequest(loginZodSchema), authController.loginUser);
router.post("/refresh-token", authController.getNewToken);
router.post(
    "/change-password",
    checkAuth(Role.ADMIN, Role.CUSTOMER, Role.OWNER, Role.STAFF),
    validateRequest(changePasswordZodSchema),
    authController.changePassword,
);
// No checkAuth: logging out must work (and clear cookies) even when the session already expired
router.post("/logout", authController.logoutUser);
router.post("/verify-email", validateRequest(verifyEmailZodSchema), authController.verifyEmail);
router.post("/resend-verification", validateRequest(resendVerificationZodSchema), authController.resendVerification);
router.post("/forget-password", validateRequest(forgetPasswordZodSchema), authController.forgetPassword);
router.post("/reset-password", validateRequest(resetPasswordZodSchema), authController.resetPassword);

//** Google OAuth Routes */
router.get("/login/google", authController.googleLogin);
router.get("/google/success", authController.googleLoginSuccess);
router.get("/oauth/error", authController.handleOAuthError);

export const authRoutes: Router = router;
