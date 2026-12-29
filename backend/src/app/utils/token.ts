import { CookieOptions, Response } from "express";
import { SignOptions } from "jsonwebtoken";
import { jwtUtils } from "./jwt.js";
import { envVars, isProduction } from "../config/env.js";
import { cookieUtils } from "./cookie.js";
import { SESSION_COOKIE_NAME, signSessionToken } from "./sessionToken.js";
import { Role, UserStatus } from "../../generated/prisma/enums.js";

const ONE_DAY = 60 * 60 * 24 * 1000;
const SEVEN_DAYS = ONE_DAY * 7;

export interface ITokenUser {
    id: string;
    email: string;
    name: string;
    role: Role | string;
    status: UserStatus | string;
    emailVerified: boolean;
}

/** JWT payload. It is only a routing hint for the web client — the API always re-checks the DB session. */
const toPayload = (user: ITokenUser) => ({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    status: user.status,
    emailVerified: user.emailVerified,
});

const getAccessToken = (user: ITokenUser) =>
    jwtUtils.createToken(toPayload(user), envVars.ACCESS_TOKEN_SECRET, {
        expiresIn: envVars.ACCESS_TOKEN_EXPIRES_IN,
    } as SignOptions);

const getRefreshToken = (user: ITokenUser, sessionId: string) =>
    jwtUtils.createToken({ ...toPayload(user), sid: sessionId }, envVars.REFRESH_TOKEN_SECRET, {
        expiresIn: envVars.REFRESH_TOKEN_EXPIRES_IN,
    } as SignOptions);

/**
 * Cross-site cookies (client and API live on different origins in production) need SameSite=None + Secure.
 * In development over plain http://localhost, browsers accept Secure cookies on localhost as well.
 */
export const authCookieOptions = (maxAge?: number): CookieOptions => ({
    httpOnly: true,
    secure: true,
    sameSite: isProduction ? "none" : "lax",
    path: "/",
    ...(maxAge !== undefined ? { maxAge } : {}),
});

const setAccessTokenCookie = (res: Response, token: string) =>
    cookieUtils.setCookie(res, "accessToken", token, authCookieOptions(ONE_DAY));

const setRefreshTokenCookie = (res: Response, token: string) =>
    cookieUtils.setCookie(res, "refreshToken", token, authCookieOptions(SEVEN_DAYS));

/** Sets the Better Auth session cookie in Better Auth's own signed format so `/api/auth/*` accepts it too. */
const betterAuthSessionCookie = (res: Response, rawSessionToken: string, expiresAt?: Date) =>
    cookieUtils.setCookie(
        res,
        SESSION_COOKIE_NAME,
        signSessionToken(rawSessionToken, envVars.BETTER_AUTH_SECRET),
        authCookieOptions(expiresAt ? Math.max(expiresAt.getTime() - Date.now(), 0) : ONE_DAY),
    );

/** Issues access + refresh JWT cookies and the session cookie for an authenticated session. */
const setAuthCookies = (
    res: Response,
    user: ITokenUser,
    session: { id: string; token: string; expiresAt?: Date },
) => {
    setAccessTokenCookie(res, getAccessToken(user));
    setRefreshTokenCookie(res, getRefreshToken(user, session.id));
    betterAuthSessionCookie(res, session.token, session.expiresAt);
};

const clearAuthCookies = (res: Response) => {
    for (const name of ["accessToken", "refreshToken", SESSION_COOKIE_NAME, "better-auth.session_data"]) {
        cookieUtils.clearCookie(res, name, authCookieOptions());
    }
};

export const tokenUtils = {
    getAccessToken,
    getRefreshToken,
    setAccessTokenCookie,
    setRefreshTokenCookie,
    betterAuthSessionCookie,
    setAuthCookies,
    clearAuthCookies,
};
