import { Role } from "../../generated/prisma/enums.js";

export interface IRequestUser {
    id: string;
    email: string;
    name: string;
    role: Role;
    /** DB session id / raw (unsigned) session token of the current request */
    sessionId: string;
    sessionToken: string;
}
