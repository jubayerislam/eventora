import { NextFunction, Request, Response } from "express";
import multer from "multer";
import status from "http-status";
import { envVars } from "./env.js";
import { multerUpload } from "./multer.config.js";
import AppError from "../errorHelpers/AppError.js";

const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
/** Inline (data URL) fallback is meant for QR codes / screenshots only, so it stays small. */
export const INLINE_IMAGE_MAX_BYTES = 1024 * 1024;

const PLACEHOLDER_VALUES = new Set(["", "dummy", "changeme", "change-me", "your_cloud_name", "xxx"]);

/**
 * Cloudinary is considered configured unless the credentials are empty / placeholders (local dev with
 * dummy values) or `CLOUDINARY_DISABLED=true`.
 */
export const isCloudinaryConfigured = (): boolean =>
    process.env.CLOUDINARY_DISABLED !== "true" &&
    ![envVars.CLOUDINARY_CLOUD_NAME, envVars.CLOUDINARY_API_KEY, envVars.CLOUDINARY_API_SECRET].some((value) =>
        PLACEHOLDER_VALUES.has((value ?? "").trim().toLowerCase()),
    );

const inlineUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: INLINE_IMAGE_MAX_BYTES, files: 1, fields: 20, fieldSize: 100 * 1024 },
    fileFilter: (_req, file, cb) => {
        if (IMAGE_MIME_TYPES.includes(file.mimetype)) return cb(null, true);
        cb(new AppError(status.BAD_REQUEST, `Invalid file type for "${file.fieldname}". Allowed: JPEG, PNG or WEBP`));
    },
});

/**
 * Single optional image field. Uses the shared Cloudinary uploader when configured; otherwise (dummy
 * credentials in local development) the image is kept in memory and stored inline as a data URL
 * (max 1 MB), so QR codes and payment screenshots still work without Cloudinary.
 */
export const singleImageUpload = (field: string) => (req: Request, res: Response, next: NextFunction) => {
    const handler = isCloudinaryConfigured() ? multerUpload.single(field) : inlineUpload.single(field);
    handler(req, res, (error?: unknown) => {
        if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE" && !isCloudinaryConfigured()) {
            return next(new AppError(status.REQUEST_ENTITY_TOO_LARGE, "Image is too large (max 1 MB without Cloudinary)"));
        }
        next(error);
    });
};

/** URL of an uploaded image: Cloudinary `path`, or a data URL for the in-memory fallback. */
export const uploadedImageUrl = (file: Express.Multer.File | undefined): string | undefined => {
    if (!file) return undefined;
    if (file.path) return file.path;
    if (file.buffer) return `data:${file.mimetype};base64,${file.buffer.toString("base64")}`;
    return undefined;
};
