import jwt, { JwtPayload, SignOptions } from "jsonwebtoken";

type VerifyResult =
    | { success: true; data: JwtPayload }
    | { success: false; data: null; error: unknown };

const createToken = (payload: JwtPayload, secret: string, { expiresIn }: SignOptions) => {
    const signOptions: SignOptions = expiresIn ? { expiresIn } : {};
    return jwt.sign(payload, secret, signOptions);
};

const verifyToken = (token: string, secret: string): VerifyResult => {
    try {
        const decoded = jwt.verify(token, secret);
        if (typeof decoded === "string") {
            return { success: false, data: null, error: new Error("Unexpected token payload") };
        }
        return { success: true, data: decoded };
    } catch (error) {
        return { success: false, data: null, error };
    }
};

export const jwtUtils = {
    createToken,
    verifyToken,
};
