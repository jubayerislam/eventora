import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { Request } from "express";

/**
 * Better Auth stores the session token in a *signed* cookie:
 *   better-auth.session_token = encodeURIComponent(`${token}.${base64(HMAC-SHA256(token, BETTER_AUTH_SECRET))}`)
 * (see better-call `signCookieValue` / `getSignedCookie`). The DB `session.token` column only holds the
 * part before the signature. These helpers produce and verify the exact same format.
 */

export const SESSION_COOKIE_NAMES = ["better-auth.session_token", "__Secure-better-auth.session_token"] as const;
export const SESSION_COOKIE_NAME = SESSION_COOKIE_NAMES[0];

const sign = (value: string, secret: string) => createHmac("sha256", secret).update(value).digest("base64");

/** Returns the cookie value Better Auth expects (`token.signature`, not URI-encoded — express encodes it). */
export const signSessionToken = (token: string, secret: string): string => `${token}.${sign(token, secret)}`;

/**
 * Resolves the raw DB session token from a cookie / bearer value.
 * - `token.signature` (Better Auth signed cookie) → signature verified, token returned, `null` if forged.
 * - plain token (no signature) → returned as-is; it is still validated against the DB by the caller.
 */
export const resolveSessionToken = (value: string | undefined | null, secret: string): string | null => {
    if (!value || typeof value !== "string") return null;

    let decoded = value.trim();
    try {
        decoded = decodeURIComponent(decoded);
    } catch {
        return null;
    }
    if (!decoded) return null;

    const dot = decoded.lastIndexOf(".");
    if (dot < 1) return decoded;

    const token = decoded.slice(0, dot);
    const signature = decoded.slice(dot + 1);

    if (signature.length !== 44 || !signature.endsWith("=")) {
        // Not a Better Auth signature; session tokens never contain a dot, so reject.
        return null;
    }

    const expected = Buffer.from(sign(token, secret));
    const received = Buffer.from(signature);
    if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;

    return token;
};

/** Reads the session token from the Better Auth cookie, falling back to `Authorization: Bearer <token>`. */
export const getRawSessionToken = (req: Request): string | undefined => {
    for (const name of SESSION_COOKIE_NAMES) {
        const value = req.cookies?.[name];
        if (typeof value === "string" && value) return value;
    }

    const header = req.headers.authorization;
    if (header && header.startsWith("Bearer ")) {
        const token = header.slice("Bearer ".length).trim();
        if (token) return token;
    }
    return undefined;
};

/** 32 char alphanumeric id, same alphabet Better Auth uses for session tokens. */
export const generateSessionToken = (length = 32): string => {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    const bytes = randomBytes(length);
    let out = "";
    for (let i = 0; i < length; i++) out += alphabet[bytes[i]! % alphabet.length];
    return out;
};
