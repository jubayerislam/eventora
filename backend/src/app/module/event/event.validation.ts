import { z } from "zod";
import { CancellationPolicy, EventStatus } from "../../../generated/prisma/enums.js";
import { booleanLike } from "../../utils/validation.js";
import { normalizeTags } from "./eventSearch.js";

const title = z.string().trim().min(5, { message: "Title must be at least 5 characters long" }).max(100);
const description = z.string().trim().max(5000).optional();
const location = z.string().trim().min(5, { message: "Location is required with proper detail" }).max(255).optional();
const capacity = z.coerce.number().int().positive({ message: "Capacity must be a positive integer" }).max(100000);
const price = z.coerce.number().nonnegative({ message: "Price cannot be negative" }).max(10_000_000);
/** A6: "" / "DEFAULT" from a form select = use the platform default */
const cancellationPolicy = z.preprocess(
    (value) => (value === "" || value === "DEFAULT" ? null : value),
    z.enum(CancellationPolicy).nullable(),
);

const emptyToNull = (value: unknown) => (value === "" || value === "null" ? null : value);
/** A4: "" from a form select = no category */
const categoryId = z.preprocess(emptyToNull, z.uuid("Invalid category").nullable());
/** A4: array or comma-separated string → normalised tag list */
const tags = z.preprocess((value) => normalizeTags(value), z.array(z.string()).max(10));
/** C10: map pin, "" = remove */
const latitude = z.preprocess(emptyToNull, z.coerce.number().min(-90).max(90).nullable());
const longitude = z.preprocess(emptyToNull, z.coerce.number().min(-180).max(180).nullable());

type LatLng = { latitude?: number | null | undefined; longitude?: number | null | undefined };
const latLngPairRefine = (value: LatLng) =>
    (value.latitude === undefined) === (value.longitude === undefined) &&
    (value.latitude === null) === (value.longitude === null);
const latLngPairMessage = { message: "Latitude and longitude must be set (or cleared) together", path: ["latitude"] };

export const createEventValidationSchema = z.object({
    title,
    description,
    location,
    capacity,
    per_person_price: price,
    cancellation_policy: cancellationPolicy.optional(),
    category_id: categoryId.optional(),
    tags: tags.optional(),
    latitude: latitude.optional(),
    longitude: longitude.optional(),
}).refine(latLngPairRefine, latLngPairMessage);

/** Allow-list: unknown keys (status, isActive, owner_id, remaining_seats, ...) are stripped. */
export const updateEventValidationSchema = z
    .object({
        title: title.optional(),
        description,
        location,
        capacity: capacity.optional(),
        per_person_price: price.optional(),
        cancellation_policy: cancellationPolicy.optional(),
        category_id: categoryId.optional(),
        tags: tags.optional(),
        latitude: latitude.optional(),
        longitude: longitude.optional(),
        imagesToDelete: z
            .preprocess((value) => (typeof value === "string" ? [value] : value), z.array(z.url()).max(20))
            .optional(),
    })
    .refine(latLngPairRefine, latLngPairMessage);

export const updateEventStatusValidationSchema = z.object({
    status: z.enum(EventStatus),
});

export const updateEventActiveStatusValidationSchema = z.object({
    isActive: booleanLike.optional(),
});
