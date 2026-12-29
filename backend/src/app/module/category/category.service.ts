import status from "http-status";
import { Prisma } from "../../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import AppError from "../../errorHelpers/AppError.js";
import { publicEventWhere } from "../event/event.service.js";

export interface ICategoryInput {
    name?: string | undefined;
    name_bn?: string | null | undefined;
    slug?: string | undefined;
    description?: string | null | undefined;
    icon?: string | null | undefined;
    sort_order?: number | undefined;
    isActive?: boolean | undefined;
}

/** "Food & Nightlife" → "food-nightlife" (non-latin names fall back to "category-<time>") */
export const slugify = (name: string) => {
    const slug = name
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60);
    return slug || `category-${Date.now().toString(36)}`;
};

const handleUnique = (error: unknown): never => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError(status.CONFLICT, "A category with this name or slug already exists");
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
        throw new AppError(status.NOT_FOUND, "Category not found");
    }
    throw error;
};

/** Public: active categories with the number of publicly visible events. */
const listPublic = async () => {
    const categories = await prisma.category.findMany({
        where: { isActive: true },
        orderBy: [{ sort_order: "asc" }, { name: "asc" }],
        select: {
            id: true,
            name: true,
            name_bn: true,
            slug: true,
            description: true,
            icon: true,
            _count: { select: { events: { where: publicEventWhere } } },
        },
    });
    return categories.map(({ _count, ...category }) => ({ ...category, event_count: _count.events }));
};

/** Admin: every category (inactive too) with the number of non-deleted events. */
const listAll = async () => {
    const categories = await prisma.category.findMany({
        orderBy: [{ sort_order: "asc" }, { name: "asc" }],
        include: { _count: { select: { events: { where: { isDeleted: false } } } } },
    });
    return categories.map(({ _count, ...category }) => ({ ...category, event_count: _count.events }));
};

const create = async (payload: ICategoryInput) => {
    const name = payload.name!;
    try {
        return await prisma.category.create({
            data: {
                name,
                name_bn: payload.name_bn ?? null,
                slug: payload.slug ?? slugify(name),
                description: payload.description ?? null,
                icon: payload.icon ?? null,
                sort_order: payload.sort_order ?? 0,
                isActive: payload.isActive ?? true,
            },
        });
    } catch (error) {
        return handleUnique(error);
    }
};

const update = async (id: string, payload: ICategoryInput) => {
    const data: Prisma.CategoryUpdateInput = {};
    if (payload.name !== undefined) data.name = payload.name;
    if (payload.name_bn !== undefined) data.name_bn = payload.name_bn;
    if (payload.slug !== undefined) data.slug = payload.slug;
    if (payload.description !== undefined) data.description = payload.description;
    if (payload.icon !== undefined) data.icon = payload.icon;
    if (payload.sort_order !== undefined) data.sort_order = payload.sort_order;
    if (payload.isActive !== undefined) data.isActive = payload.isActive;
    try {
        return await prisma.category.update({ where: { id }, data });
    } catch (error) {
        return handleUnique(error);
    }
};

/**
 * Deletes a category that no event uses. A category in use can only be deactivated
 * (hidden from filters and from the owner's picker; existing events keep it).
 */
const remove = async (id: string) => {
    const inUse = await prisma.event.count({ where: { category_id: id, isDeleted: false } });
    if (inUse > 0) {
        throw new AppError(
            status.CONFLICT,
            `${inUse} event(s) use this category. Deactivate it instead, or move those events first.`,
        );
    }
    try {
        // soft-deleted events lose the link (FK is ON DELETE SET NULL)
        await prisma.category.delete({ where: { id } });
    } catch (error) {
        handleUnique(error);
    }
    return null;
};

/** Public: most used tags of publicly visible events (for the filter panel). */
const popularTags = async (limit = 30) => {
    const rows = await prisma.$queryRaw<{ tag: string; count: bigint }[]>`
        SELECT t.tag, COUNT(*) AS count
        FROM "event" e
        JOIN "owner" o ON o."id" = e."owner_id"
        CROSS JOIN LATERAL unnest(e."tags") AS t(tag)
        WHERE e."isActive" = true AND e."isDeleted" = false AND e."status" = 'APPROVED'
          AND o."isDeleted" = false AND o."isApproved" = true
        GROUP BY t.tag
        ORDER BY count DESC, t.tag ASC
        LIMIT ${limit}`;
    return rows.map((row) => ({ tag: row.tag, count: Number(row.count) }));
};

export const categoryService = { listPublic, listAll, create, update, remove, popularTags };
