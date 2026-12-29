import jwt, { JwtPayload } from "jsonwebtoken";

type VerifyResult =
  | { success: true; data: JwtPayload }
  | { success: false; message: string; expired: boolean };

const verifyToken = (token: string, secret: string): VerifyResult => {
  try {
    const decoded = jwt.verify(token, secret);
    if (typeof decoded === "string") {
      return { success: false, message: "Invalid token payload", expired: false };
    }
    return { success: true, data: decoded };
  } catch (error: unknown) {
    const expired = error instanceof jwt.TokenExpiredError;
    const message = error instanceof Error ? error.message : "Invalid token";
    return { success: false, message, expired };
  }
};

/** Decode WITHOUT verifying. Only use for non-security purposes (e.g. expiry). */
const decodedToken = (token: string): JwtPayload | null => {
  const decoded = jwt.decode(token);
  return decoded && typeof decoded === "object" ? decoded : null;
};

export const jwtUtils = {
  verifyToken,
  decodedToken,
};
