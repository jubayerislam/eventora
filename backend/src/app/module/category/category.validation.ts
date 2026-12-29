import { z } from "zod";
import { booleanLike } from "../../utils/validation.js";

const slug = z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug may contain lower-case letters, digits and single dashes")
    .max(60);

const base = {
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(60),
    name_bn: z.string().trim().max(60).nullable().optional(),
    slug: slug.optional(),
    description: z.string().trim().max(300).nullable().optional(),
    icon: z.string().trim().regex(/^[a-z0-9-]{1,40}$/, "Invalid icon name").nullable().optional(),
    sort_order: z.coerce.number().int().min(0).max(10_000).optional(),
    isActive: booleanLike.optional(),
};

export const createCategoryValidationSchema = z.object(base);

export const updateCategoryValidationSchema = z.object({ ...base, name: base.name.optional() });
