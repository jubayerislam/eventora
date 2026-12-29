import multer from "multer";
import { CloudinaryStorage } from "multer-storage-cloudinary";
import { cloudinaryUpload, CLOUDINARY_ROOT_FOLDER } from "./cloudinary.config.js";
import AppError from "../errorHelpers/AppError.js";

export const MAX_UPLOAD_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
export const MAX_UPLOAD_FILES = 6;

const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PDF_MIME_TYPE = "application/pdf";
/** Fields that may also carry a PDF document */
const PDF_ALLOWED_FIELDS = ["trade_license"];

const storage = new CloudinaryStorage({
    cloudinary: cloudinaryUpload,
    params: async (_req, file) => {
        const fileNameWithoutExtension = file.originalname
            .split(".")
            .slice(0, -1)
            .join(".")
            .toLowerCase()
            .replace(/\s+/g, "-")
            .replace(/[^a-z0-9-]/g, "")
            .slice(0, 60);

        const uniqueName = `${Math.random().toString(36).substring(2)}-${Date.now()}-${fileNameWithoutExtension || "file"}`;
        const isPdf = file.mimetype === PDF_MIME_TYPE;

        return {
            folder: `${CLOUDINARY_ROOT_FOLDER}/${isPdf ? "pdfs" : "images"}`,
            public_id: uniqueName,
            // Cloudinary stores PDFs as "image" resources too; explicit type keeps delete() consistent
            resource_type: "image",
        };
    },
});

export const multerUpload = multer({
    storage,
    limits: {
        fileSize: MAX_UPLOAD_FILE_SIZE,
        files: MAX_UPLOAD_FILES,
        fields: 30,
        fieldSize: 100 * 1024,
    },
    fileFilter: (_req, file, cb) => {
        const isImage = IMAGE_MIME_TYPES.includes(file.mimetype);
        const isAllowedPdf = file.mimetype === PDF_MIME_TYPE && PDF_ALLOWED_FIELDS.includes(file.fieldname);

        if (isImage || isAllowedPdf) return cb(null, true);

        cb(
            new AppError(
                400,
                PDF_ALLOWED_FIELDS.includes(file.fieldname)
                    ? `Invalid file type for "${file.fieldname}". Allowed: JPEG, PNG, WEBP or PDF`
                    : `Invalid file type for "${file.fieldname}". Allowed: JPEG, PNG or WEBP`,
            ),
        );
    },
});
