import { Role, UserStatus } from "../../generated/prisma/enums.js";

export interface ISafeUser {
    id: string;
    name: string;
    email: string;
    role: Role;
    status: UserStatus;
    emailVerified: boolean;
    needPasswordChange: boolean;
    image: string | null;
}

/** The only user fields ever returned by the auth endpoints. */
export const toSafeUser = (user: {
    id: string;
    name: string;
    email: string;
    role: Role | string;
    status: UserStatus | string;
    emailVerified: boolean;
    needPasswordChange?: boolean | null;
    image?: string | null;
}): ISafeUser => ({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role as Role,
    status: user.status as UserStatus,
    emailVerified: user.emailVerified,
    needPasswordChange: Boolean(user.needPasswordChange),
    image: user.image ?? null,
});
