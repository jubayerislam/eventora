import status from "http-status";
import { Role, UserStatus } from "../../../generated/prisma/enums.js";
import AppError from "../../errorHelpers/AppError.js";
import { auth } from "../../lib/auth.js";
import { prisma } from "../../lib/prisma.js";
import { jwtUtils } from "../../utils/jwt.js";
import { envVars } from "../../config/env.js";
import { IChangePassword, ILoginUser, IRegisterCustomer } from "./auth.interface.js";
import { ISafeUser, toSafeUser } from "../../utils/safeUser.js";
import {
    SESSION_COOKIE_NAME,
    generateSessionToken,
    resolveSessionToken,
    signSessionToken,
} from "../../utils/sessionToken.js";

const SESSION_TTL_MS = 60 * 60 * 24 * 1000;

export interface IAuthSession {
    id: string;
    token: string;
    expiresAt: Date;
}

export interface IAuthResult {
    user: ISafeUser;
    session: IAuthSession | null;
}

/** Headers that make Better Auth recognise the given session (exactly like a browser cookie would). */
const sessionHeaders = (rawSessionToken: string) =>
    new Headers({
        cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(signSessionToken(rawSessionToken, envVars.BETTER_AUTH_SECRET))}`,
    });

const assertActiveUser = (user: { isDeleted: boolean; status: UserStatus | string }) => {
    if (user.isDeleted || user.status === UserStatus.DELETED) {
        throw new AppError(status.FORBIDDEN, "This account has been deleted");
    }
    if (user.status === UserStatus.BLOCKED) {
        throw new AppError(status.FORBIDDEN, "This account is blocked");
    }
};

const findSessionByToken = async (token: string | null | undefined): Promise<IAuthSession | null> => {
    if (!token) return null;
    const session = await prisma.session.findUnique({
        where: { token },
        select: { id: true, token: true, expiresAt: true },
    });
    return session;
};

/**
 * Registers a customer. No session or token is issued here: the account must first be verified with the
 * e-mailed OTP (POST /auth/verify-email), which then signs the user in.
 */
const registerCustomer = async (payload: IRegisterCustomer): Promise<IAuthResult> => {
    const { name, email, password } = payload;

    const data = await auth.api.signUpEmail({
        body: { email, password, name },
    });

    if (!data.user) {
        throw new AppError(status.BAD_REQUEST, "Failed to register customer");
    }

    try {
        await prisma.customer.create({
            data: {
                user_id: data.user.id,
                name,
                email,
            },
        });
    } catch (error) {
        console.error("Customer profile creation failed:", (error as Error)?.message);
        // keep auth + profile tables consistent
        await prisma.user.delete({ where: { id: data.user.id } }).catch(() => undefined);
        throw new AppError(status.BAD_REQUEST, "Failed to register customer");
    }

    // Defensive: with requireEmailVerification Better Auth creates no session, but never leave one behind.
    await prisma.session.deleteMany({ where: { userId: data.user.id } });

    const user = await prisma.user.findUniqueOrThrow({ where: { id: data.user.id } });
    return { user: toSafeUser(user), session: null };
};

const loginUser = async (payload: ILoginUser): Promise<IAuthResult & { session: IAuthSession }> => {
    const { email, password } = payload;

    // Throws (403) for unverified e-mails and re-sends the OTP; the session hook blocks inactive users.
    const data = await auth.api.signInEmail({
        body: { email, password },
    });

    const user = await prisma.user.findUnique({ where: { id: data.user.id } });
    const session = await findSessionByToken(data.token);

    if (!user || !session) {
        if (data.token) await prisma.session.deleteMany({ where: { token: data.token } });
        throw new AppError(status.UNAUTHORIZED, "Invalid email or password");
    }

    try {
        assertActiveUser(user);
    } catch (error) {
        await prisma.session.deleteMany({ where: { id: session.id } });
        throw error;
    }

    return { user: toSafeUser(user), session };
};

/**
 * Exchanges a refresh token for a new access token. Requires the bound DB session to still be valid,
 * re-reads role/status from the DB, and rotates the session token (an old cookie pair cannot be replayed).
 */
const getNewToken = async (refreshToken: string, rawSessionCookie: string | undefined) => {
    const verified = jwtUtils.verifyToken(refreshToken, envVars.REFRESH_TOKEN_SECRET);
    if (!verified.success || !verified.data.userId) {
        throw new AppError(status.UNAUTHORIZED, "Invalid or expired refresh token");
    }

    const sessionToken = resolveSessionToken(rawSessionCookie, envVars.BETTER_AUTH_SECRET);
    if (!sessionToken) {
        throw new AppError(status.UNAUTHORIZED, "Session token is missing or invalid");
    }

    const session = await prisma.session.findUnique({
        where: { token: sessionToken },
        include: { user: true },
    });

    if (!session || session.expiresAt.getTime() <= Date.now()) {
        throw new AppError(status.UNAUTHORIZED, "Session expired, please log in again");
    }

    const payload = verified.data;
    if (session.userId !== payload.userId || (payload.sid && payload.sid !== session.id)) {
        throw new AppError(status.UNAUTHORIZED, "Refresh token does not belong to this session");
    }

    assertActiveUser(session.user);
    if (!session.user.emailVerified && session.user.role !== Role.ADMIN) {
        throw new AppError(status.FORBIDDEN, "Please verify your email address first");
    }

    const rotated = await prisma.session.update({
        where: { id: session.id },
        data: {
            token: generateSessionToken(),
            expiresAt: new Date(Date.now() + SESSION_TTL_MS),
        },
        select: { id: true, token: true, expiresAt: true },
    });

    return { user: toSafeUser(session.user), session: rotated };
};

const changePassword = async (payload: IChangePassword, sessionToken: string): Promise<IAuthResult> => {
    const { currentPassword, newPassword } = payload;

    const result = await auth.api.changePassword({
        body: {
            currentPassword,
            newPassword,
            revokeOtherSessions: true,
        },
        headers: sessionHeaders(sessionToken),
    });

    const user = await prisma.user.update({
        where: { id: result.user.id },
        data: { needPasswordChange: false },
    });

    // With revokeOtherSessions Better Auth issues a fresh session; fall back to the current one otherwise.
    const session = (await findSessionByToken(result.token)) ?? (await findSessionByToken(sessionToken));

    return { user: toSafeUser(user), session };
};

/** Always succeeds: the session (if any) is revoked and the caller clears the cookies. */
const logoutUser = async (rawSessionCookie: string | undefined) => {
    const sessionToken = resolveSessionToken(rawSessionCookie, envVars.BETTER_AUTH_SECRET);
    if (!sessionToken) return;

    try {
        await auth.api.signOut({ headers: sessionHeaders(sessionToken) });
    } catch {
        // ignore — the DB delete below is authoritative
    }
    await prisma.session.deleteMany({ where: { token: sessionToken } });
};

/** Verifies the e-mail OTP. Better Auth signs the user in afterwards (autoSignInAfterVerification). */
const verifyEmail = async (email: string, otp: string): Promise<IAuthResult> => {
    const result = await auth.api.verifyEmailOTP({
        body: { email, otp },
    });

    if (!result.status) {
        throw new AppError(status.BAD_REQUEST, "Invalid or expired verification code");
    }

    const user = await prisma.user.update({
        where: { email },
        data: { emailVerified: true },
    });

    const session = await findSessionByToken((result as { token?: string | null }).token ?? null);

    if (session) {
        try {
            assertActiveUser(user);
        } catch (error) {
            await prisma.session.deleteMany({ where: { id: session.id } });
            throw error;
        }
    }

    return { user: toSafeUser(user), session };
};

/** Re-sends the e-mail verification OTP. Response is identical whether or not the account exists. */
const resendVerification = async (email: string) => {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || user.emailVerified || user.isDeleted) return;

    try {
        await auth.api.sendVerificationOTP({ body: { email, type: "email-verification" } });
    } catch (error) {
        console.error("Failed to send verification OTP:", (error as Error)?.message);
    }
};

/** Response is identical whether or not the account exists (no user enumeration). */
const forgetPassword = async (email: string) => {
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user || user.isDeleted || user.status !== UserStatus.ACTIVE || !user.emailVerified) {
        return;
    }

    try {
        await auth.api.requestPasswordResetEmailOTP({ body: { email } });
    } catch (error) {
        console.error("Failed to send password reset OTP:", (error as Error)?.message);
    }
};

const resetPassword = async (email: string, otp: string, newPassword: string) => {
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user || user.isDeleted || user.status === UserStatus.DELETED || !user.emailVerified) {
        throw new AppError(status.BAD_REQUEST, "Invalid or expired code");
    }

    await auth.api.resetPasswordEmailOTP({
        body: { email, otp, password: newPassword },
    });

    await prisma.$transaction([
        prisma.user.update({ where: { id: user.id }, data: { needPasswordChange: false } }),
        prisma.session.deleteMany({ where: { userId: user.id } }),
    ]);
};

/**
 * Completes Google sign-in. The Better Auth session already exists (set by its OAuth callback).
 * Only CUSTOMER accounts get a Customer profile, looked up by user_id (never by e-mail).
 */
const googleLoginSuccess = async (sessionId: string, userId: string): Promise<IAuthResult> => {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError(status.UNAUTHORIZED, "User not found");

    assertActiveUser(user);

    if (user.role === Role.CUSTOMER) {
        const existing = await prisma.customer.findUnique({ where: { user_id: user.id } });
        if (!existing) {
            try {
                await prisma.customer.create({
                    data: { name: user.name, email: user.email, user_id: user.id },
                });
            } catch (error) {
                console.error("Google customer profile creation failed:", (error as Error)?.message);
                throw new AppError(status.CONFLICT, "A profile with this email already exists");
            }
        }
    }

    const session = await prisma.session.findUnique({
        where: { id: sessionId },
        select: { id: true, token: true, expiresAt: true },
    });

    return { user: toSafeUser(user), session };
};

export const authService = {
    registerCustomer,
    loginUser,
    getNewToken,
    changePassword,
    logoutUser,
    verifyEmail,
    resendVerification,
    forgetPassword,
    resetPassword,
    googleLoginSuccess,
};
