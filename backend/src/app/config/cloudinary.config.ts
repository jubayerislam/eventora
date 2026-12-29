import { v2 as cloudinary } from "cloudinary";
import { envVars } from "./env.js";

cloudinary.config({
    cloud_name: envVars.CLOUDINARY_CLOUD_NAME,
    api_key: envVars.CLOUDINARY_API_KEY,
    api_secret: envVars.CLOUDINARY_API_SECRET,
});

export const CLOUDINARY_ROOT_FOLDER = "cox-wave";

type ResourceType = "image" | "raw" | "video";

/**
 * Parses a Cloudinary delivery URL of *our* cloud:
 *   https://res.cloudinary.com/<cloud>/<resource_type>/upload/[transformations/]v123/<public_id>.<ext>
 * Returns null for foreign URLs or files outside the app folder, so user-supplied URLs can never
 * delete arbitrary assets.
 */
export const parseCloudinaryUrl = (url: string): { publicId: string; resourceType: ResourceType } | null => {
    if (typeof url !== "string") return null;
    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        return null;
    }
    if (parsed.hostname !== "res.cloudinary.com") return null;

    const segments = parsed.pathname.split("/").filter(Boolean);
    const [cloud, resourceType, deliveryType, ...rest] = segments;
    if (cloud !== envVars.CLOUDINARY_CLOUD_NAME || deliveryType !== "upload") return null;
    if (resourceType !== "image" && resourceType !== "raw" && resourceType !== "video") return null;

    const versionIndex = rest.findIndex((part) => /^v\d+$/.test(part));
    const idParts = versionIndex >= 0 ? rest.slice(versionIndex + 1) : rest;
    if (idParts.length === 0) return null;

    let publicId = decodeURIComponent(idParts.join("/"));
    // raw assets keep the extension inside the public id; image/video do not
    if (resourceType !== "raw") publicId = publicId.replace(/\.[a-zA-Z0-9]+$/, "");

    if (!publicId.startsWith(`${CLOUDINARY_ROOT_FOLDER}/`)) return null;
    return { publicId, resourceType };
};

/** Best-effort delete. Never throws (a failed cleanup must not break the request). */
export const deleteFileFromCloudinary = async (url: string | undefined | null): Promise<boolean> => {
    if (!url) return false;
    const target = parseCloudinaryUrl(url);
    if (!target) return false;

    try {
        await cloudinary.uploader.destroy(target.publicId, { resource_type: target.resourceType });
        return true;
    } catch (error) {
        console.error("Error deleting file from Cloudinary:", (error as Error)?.message ?? error);
        return false;
    }
};

export const deleteFilesFromCloudinary = async (urls: Array<string | undefined | null>) => {
    await Promise.all(urls.filter(Boolean).map((url) => deleteFileFromCloudinary(url)));
};

export const cloudinaryUpload = cloudinary;
