import { NextFunction, Request, Response } from "express";
import status from "http-status";
import z from "zod";
import AppError from "../errorHelpers/AppError.js";

/**
 * Validates `req.body` with a zod schema. Multipart requests may send the JSON payload as a
 * string in the `data` field; malformed JSON is a 400, not a 500.
 */
export const validateRequest = (zodSchema: z.ZodType) => {
    return (req: Request, _res: Response, next: NextFunction) => {
        if (req.body && typeof req.body.data === "string") {
            try {
                req.body = JSON.parse(req.body.data);
            } catch {
                return next(new AppError(status.BAD_REQUEST, "Invalid JSON in 'data' field"));
            }
        }

        const parseResult = zodSchema.safeParse(req.body ?? {});

        if (!parseResult.success) {
            return next(parseResult.error);
        }

        req.body = parseResult.data;
        next();
    };
};

/** Validates `req.query`; parsed values are exposed on `res.locals.query`. */
export const validateQuery = (zodSchema: z.ZodType) => {
    return (req: Request, res: Response, next: NextFunction) => {
        const parseResult = zodSchema.safeParse(req.query ?? {});
        if (!parseResult.success) return next(parseResult.error);
        res.locals.query = parseResult.data;
        next();
    };
};
