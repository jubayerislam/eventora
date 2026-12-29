/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextFunction, Request, Response } from "express";
import status from "http-status";
import multer from "multer";
import z from "zod";
import { isAPIError } from "better-auth/api";
import { isProduction } from "../config/env.js";
import { TErrorResponse, TErrorSources } from "../interfaces/error.interface.js";
import { handleZodError } from "../errorHelpers/handleZodError.js";
import AppError from "../errorHelpers/AppError.js";
import { deleteFilesFromCloudinary } from "../config/cloudinary.config.js";

interface NormalizedError {
    statusCode: number;
    message: string;
    errorSources: TErrorSources[];
}

const single = (statusCode: number, message: string, path = ""): NormalizedError => ({
    statusCode,
    message,
    errorSources: [{ path, message }],
});

const isPrismaKnownError = (err: any): err is { code: string; meta?: Record<string, unknown>; message: string } =>
    err?.name === "PrismaClientKnownRequestError" && typeof err?.code === "string";

const normalizePrismaError = (err: { code: string; meta?: Record<string, unknown> }): NormalizedError => {
    switch (err.code) {
        case "P2002": {
            const target = err.meta?.target;
            const fields = Array.isArray(target) ? target.join(", ") : typeof target === "string" ? target : "";
            return single(status.CONFLICT, fields ? `A record with this ${fields} already exists` : "Duplicate value", fields);
        }
        case "P2025":
            return single(status.NOT_FOUND, "Requested record was not found");
        case "P2003":
        case "P2014":
            return single(status.CONFLICT, "Operation not allowed because related records exist");
        case "P2000":
            return single(status.BAD_REQUEST, "A value is too long for its field");
        case "P2023":
            return single(status.BAD_REQUEST, "Invalid identifier format");
        default:
            return single(status.INTERNAL_SERVER_ERROR, "Database error");
    }
};

const normalizeError = (err: any): NormalizedError => {
    if (err instanceof z.ZodError) {
        const simplified = handleZodError(err);
        return {
            statusCode: simplified.statusCode ?? status.BAD_REQUEST,
            message: simplified.message,
            errorSources: simplified.errorSources,
        };
    }

    if (err instanceof AppError) return single(err.statusCode, err.message);

    if (isAPIError(err)) {
        const code = Number((err as any).statusCode) || status.BAD_REQUEST;
        const message = (err as any).body?.message || err.message || "Authentication error";
        return single(code, message);
    }

    if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") return single(status.REQUEST_ENTITY_TOO_LARGE, "File is too large (max 5 MB)", err.field ?? "");
        if (err.code === "LIMIT_FILE_COUNT" || err.code === "LIMIT_UNEXPECTED_FILE")
            return single(status.BAD_REQUEST, "Too many files or unexpected file field", err.field ?? "");
        return single(status.BAD_REQUEST, err.message, err.field ?? "");
    }

    if (isPrismaKnownError(err)) return normalizePrismaError(err);
    if (err?.name === "PrismaClientValidationError") return single(status.BAD_REQUEST, "Invalid request data");

    // body-parser errors (express.json)
    if (err?.type === "entity.parse.failed") return single(status.BAD_REQUEST, "Malformed JSON body");
    if (err?.type === "entity.too.large") return single(status.REQUEST_ENTITY_TOO_LARGE, "Request body is too large");

    if (typeof err?.type === "string" && err.type.startsWith("Stripe")) {
        return single(status.BAD_GATEWAY, "Payment provider error, please try again");
    }

    if (typeof err?.statusCode === "number" && err.statusCode >= 400 && err.statusCode < 600) {
        return single(err.statusCode, err.message || "Request failed");
    }

    return single(status.INTERNAL_SERVER_ERROR, err?.message || "Internal server error");
};

export const globalErrorHandler = async (err: any, req: Request, res: Response, _next: NextFunction) => {
    if (!isProduction) {
        console.error("Error from global error handler: ", err);
    } else if (!(err instanceof AppError)) {
        console.error("Unhandled error:", err?.name, err?.code ?? "", err?.message);
    }

    // Remove files that were already uploaded for a request that failed
    const uploaded: string[] = [];
    if (req.file?.path) uploaded.push(req.file.path);
    if (req.files) {
        const files = Array.isArray(req.files) ? req.files : Object.values(req.files).flat();
        uploaded.push(...files.map((file) => file.path).filter(Boolean));
    }
    if (uploaded.length > 0) await deleteFilesFromCloudinary(uploaded);

    const normalized = normalizeError(err);
    const isServerError = normalized.statusCode >= 500;

    // Never leak internal messages (Prisma, driver, etc.) in production
    const message = isProduction && isServerError && !(err instanceof AppError) ? "Internal server error" : normalized.message;
    const errorSources =
        isProduction && isServerError && !(err instanceof AppError) ? [{ path: "", message }] : normalized.errorSources;

    const errorResponse: TErrorResponse = {
        statusCode: normalized.statusCode,
        success: false,
        message,
        errorSources,
        ...(!isProduction && { error: err?.message }),
        ...(!isProduction && err?.stack && { stack: err.stack }),
    };

    if (res.headersSent) return;
    res.status(normalized.statusCode).json(errorResponse);
};
