import { IRequestUser } from "./request.interface.js";

declare global {
    namespace Express {
          interface Request {
            user?: IRequestUser;
        }
    }
}