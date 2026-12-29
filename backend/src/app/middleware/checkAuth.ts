import { NextFunction, Request, Response } from "express";
import status from "http-status";
import { Role, UserStatus } from "../../generated/prisma/enums.js";
import AppError from "../errorHelpers/AppError.js";
import { envVars } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { jwtUtils } from "../utils/jwt.js";
import { cookieUtils } from "../utils/cookie.js";
import { getRawSessionToken, resolveSessionToken } from "../utils/sessionToken.js";

/**
 * Authenticates every request against the database:
 * 1. a Better Auth session token (signed cookie, or Bearer) is REQUIRED — there is no JWT-only fallback;
 * 2. the session must exist and not be expired;
 * 3. role / status / isDeleted / emailVerified are read fresh from the `user` row (never from a token);
 * 4. if an `accessToken` JWT is also sent it must belong to the same user.
 */
export const checkAuth =
    (...allowedRoles: Role[]) =>
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const sessionToken = resolveSessionToken(getRawSessionToken(req), envVars.BETTER_AUTH_SECRET);

            if (!sessionToken) {
                throw new AppError(status.UNAUTHORIZED, "Unauthorized: please log in");
            }

            const session = await prisma.session.findUnique({
                where: { token: sessionToken },
                include: { user: true },
            });

            const now = Date.now();
            if (!session || !session.user || session.expiresAt.getTime() <= now) {
                throw new AppError(status.UNAUTHORIZED, "Unauthorized: session expired, please log in again");
            }

            const user = session.user;

            if (user.isDeleted || user.status === UserStatus.DELETED) {
                throw new AppError(status.UNAUTHORIZED, "Unauthorized: your account is deleted");
            }
            if (user.status === UserStatus.BLOCKED) {
                throw new AppError(status.FORBIDDEN, "Your account is blocked");
            }
            if (!user.emailVerified && user.role !== Role.ADMIN) {
                throw new AppError(status.FORBIDDEN, "Please verify your email address first");
            }
            if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
                throw new AppError(status.FORBIDDEN, "Forbidden: You do not have permission to access this resource");
            }

            // An access token from another account must never be mixed with this session
            const accessToken = cookieUtils.getCookie(req, "accessToken");
            if (accessToken) {
                const verified = jwtUtils.verifyToken(accessToken, envVars.ACCESS_TOKEN_SECRET);
                if (verified.success && verified.data.userId && verified.data.userId !== user.id) {
                    throw new AppError(status.UNAUTHORIZED, "Unauthorized: token does not match session");
                }
            }

            const lifetime = session.expiresAt.getTime() - session.createdAt.getTime();
            const remaining = session.expiresAt.getTime() - now;
            if (lifetime > 0 && (remaining / lifetime) * 100 < 20) {
                res.setHeader("X-Session-Refresh", "true");
                res.setHeader("X-Session-Expires-At", session.expiresAt.toISOString());
                res.setHeader("X-Session-Remaining", remaining.toString());
            }

            req.user = {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role,
                sessionId: session.id,
                sessionToken: session.token,
            };

            next();
        } catch (error) {
            next(error);
        }
    };

/**
 * Optional authentication: with a valid session behaves like `checkAuth()` (sets req.user);
 * without a session token the request continues anonymously. Invalid / expired sessions are
 * also treated as anonymous so public data stays reachable.
 */
export const optionalAuth = async (req: Request, res: Response, next: NextFunction) => {
    if (!getRawSessionToken(req)) return next();
    await checkAuth()(req, res, (error?: unknown) => {
        if (error) {
            delete req.user;
            return next();
        }
        next();
    });
};
