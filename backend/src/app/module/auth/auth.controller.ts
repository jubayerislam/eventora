import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { authService, IAuthResult } from "./auth.service.js";
import { tokenUtils } from "../../utils/token.js";
import AppError from "../../errorHelpers/AppError.js";
import { envVars, appUrl } from "../../config/env.js";
import { auth } from "../../lib/auth.js";
import { getRawSessionToken } from "../../utils/sessionToken.js";

/**
 * Tokens are delivered ONLY as httpOnly cookies (accessToken, refreshToken, better-auth.session_token).
 * Response bodies carry the safe `user` object, never a token.
 */
const issueCookies = (res: Response, result: IAuthResult) => {
    if (result.session) tokenUtils.setAuthCookies(res, result.user, result.session);
};

const registerCustomer = catchAsync(async (req: Request, res: Response) => {
    const result = await authService.registerCustomer(req.body);

    sendResponse(res, {
        httpStatusCode: status.CREATED,
        success: true,
        message: "Registration successful. Please verify your email with the code we sent you.",
        data: { user: result.user, requiresEmailVerification: true },
    });
});

const loginUser = catchAsync(async (req: Request, res: Response) => {
    const result = await authService.loginUser(req.body);
    issueCookies(res, result);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "User logged in successfully",
        data: { user: result.user, sessionExpiresAt: result.session.expiresAt },
    });
});

const getNewToken = catchAsync(async (req: Request, res: Response) => {
    const refreshToken = req.cookies?.refreshToken;

    if (!refreshToken || typeof refreshToken !== "string") {
        throw new AppError(status.UNAUTHORIZED, "Refresh token is missing");
    }

    const result = await authService.getNewToken(refreshToken, getRawSessionToken(req));
    issueCookies(res, result);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Session refreshed successfully",
        data: { user: result.user, sessionExpiresAt: result.session.expiresAt },
    });
});

const changePassword = catchAsync(async (req: Request, res: Response) => {
    const result = await authService.changePassword(req.body, req.user!.sessionToken);
    issueCookies(res, result);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Password changed successfully",
        data: { user: result.user },
    });
});

const logoutUser = catchAsync(async (req: Request, res: Response) => {
    await authService.logoutUser(getRawSessionToken(req));
    tokenUtils.clearAuthCookies(res);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "User logged out successfully",
        data: null,
    });
});

const verifyEmail = catchAsync(async (req: Request, res: Response) => {
    const { email, otp } = req.body;
    const result = await authService.verifyEmail(email, otp);
    issueCookies(res, result);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Email verified successfully",
        data: { user: result.user, signedIn: Boolean(result.session) },
    });
});

const resendVerification = catchAsync(async (req: Request, res: Response) => {
    await authService.resendVerification(req.body.email);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "If the account exists and is not verified yet, a new code has been sent.",
        data: null,
    });
});

const forgetPassword = catchAsync(async (req: Request, res: Response) => {
    await authService.forgetPassword(req.body.email);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "If an account exists for this email, a password reset code has been sent.",
        data: null,
    });
});

const resetPassword = catchAsync(async (req: Request, res: Response) => {
    const { email, otp, newPassword } = req.body;
    await authService.resetPassword(email, otp, newPassword);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Password reset successfully. Please log in with your new password.",
        data: null,
    });
});

const safeRedirectPath = (value: unknown, fallback = "/dashboard") => {
    const path = typeof value === "string" ? value : "";
    return path.startsWith("/") && !path.startsWith("//") && !path.includes("\\") ? path : fallback;
};

const loginErrorRedirect = (res: Response, code: string) =>
    res.redirect(`${appUrl}/login?error=${encodeURIComponent(code)}`);

const googleLogin = catchAsync(async (req: Request, res: Response) => {
    const redirectPath = safeRedirectPath(req.query.redirect);
    const callbackURL = `${envVars.BETTER_AUTH_URL}/api/v1/auth/google/success?redirect=${encodeURIComponent(redirectPath)}`;

    res.render("googleRedirect", {
        callbackURL,
        betterAuthUrl: envVars.BETTER_AUTH_URL,
    });
});

const googleLoginSuccess = catchAsync(async (req: Request, res: Response) => {
    const redirectPath = safeRedirectPath(req.query.redirect);

    if (!getRawSessionToken(req)) {
        return loginErrorRedirect(res, "oauth_failed");
    }

    // Let Better Auth validate its own signed cookie
    const headers = new Headers();
    if (req.headers.cookie) headers.set("cookie", req.headers.cookie);
    const session = await auth.api.getSession({ headers });

    if (!session?.user || !session.session) {
        return loginErrorRedirect(res, "no_session_found");
    }

    try {
        const result = await authService.googleLoginSuccess(session.session.id, session.user.id);
        issueCookies(res, result);
    } catch {
        tokenUtils.clearAuthCookies(res);
        return loginErrorRedirect(res, "account_unavailable");
    }

    res.redirect(`${appUrl}${redirectPath}`);
});

const handleOAuthError = catchAsync(async (req: Request, res: Response) => {
    const raw = typeof req.query.error === "string" ? req.query.error : "oauth_failed";
    const error = /^[a-zA-Z0-9_.-]{1,64}$/.test(raw) ? raw : "oauth_failed";
    loginErrorRedirect(res, error);
});

export const authController = {
    registerCustomer,
    loginUser,
    getNewToken,
    changePassword,
    logoutUser,
    verifyEmail,
    resendVerification,
    forgetPassword,
    resetPassword,
    googleLogin,
    googleLoginSuccess,
    handleOAuthError,
};
