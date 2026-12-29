import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { generateSessionToken, resolveSessionToken, signSessionToken } from "../sessionToken.js";

const SECRET = "test-secret";

describe("session token signing (Better Auth compatible)", () => {
    it("matches better-call's signCookieValue format", () => {
        const token = "abc123";
        const expected = `${token}.${createHmac("sha256", SECRET).update(token).digest("base64")}`;
        expect(signSessionToken(token, SECRET)).toBe(expected);
    });

    it("round-trips signed and URI-encoded values", () => {
        const token = generateSessionToken();
        const signed = signSessionToken(token, SECRET);
        expect(resolveSessionToken(signed, SECRET)).toBe(token);
        expect(resolveSessionToken(encodeURIComponent(signed), SECRET)).toBe(token);
    });

    it("rejects forged signatures and accepts raw tokens", () => {
        const signed = signSessionToken("abc123", "other-secret");
        expect(resolveSessionToken(signed, SECRET)).toBeNull();
        expect(resolveSessionToken("rawToken123", SECRET)).toBe("rawToken123");
        expect(resolveSessionToken("", SECRET)).toBeNull();
        expect(resolveSessionToken("a.b", SECRET)).toBeNull();
    });

    it("generates 32 char alphanumeric tokens", () => {
        expect(generateSessionToken()).toMatch(/^[A-Za-z0-9]{32}$/);
    });
});
