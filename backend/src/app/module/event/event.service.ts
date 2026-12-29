import status from "http-status";
import { BookingStatus, EventStatus, ReviewStatus, Role, SlotStatus } from "../../../generated/prisma/enums.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import AppError from "../../errorHelpers/AppError.js";
import { ICreateEvent, IEventFilters, IUpdateEvent } from "./event.interface.js";
import { IPaginationOptions } from "../../interfaces/pagination.interface.js";
import { calculatePagination } from "../../utils/calculatePagination.js";
import { deleteFilesFromCloudinary } from "../../config/cloudinary.config.js";
import { roundMoney } from "../../utils/money.js";
import { withSlotSummary } from "../slot/slot.service.js";
import { getSiteSettings, singleBusinessOwnerId, siteModeEventWhere } from "../siteSettings/siteSettings.service.js";
import { buildEventFilterConditions, buildPrefixTsQuery, escapeLike } from "./eventSearch.js";

export const EVENT_SORT_FIELDS = [
    "createdAt",
    "updatedAt",
    "title",
    "per_person_price",
    "average_rating",
    "capacity",
] as const;

/** A4: max ids a full-text search hands to the listing query */
const MAX_SEARCH_MATCHES = 2000;
/** C10: max pins returned for the map view */
const MAX_MAP_EVENTS = 500;

export const publicCategorySelect = {
    id: true,
    name: true,
    name_bn: true,
    slug: true,
    icon: true,
} satisfies Prisma.CategorySelect;

const MAX_EVENT_IMAGES = 10;

/** Owner fields that are safe to show publicly (no bank account, trade license, phone, e-mail, user id). */
export const publicOwnerSelect = {
    id: true,
    name: true,
    business_name: true,
    profile_picture: true,
    description: true,
    business_address: true,
} satisfies Prisma.OwnerSelect;

export const publicEventSelect = {
    id: true,
    title: true,
    description: true,
    location: true,
    images: true,
    capacity: true,
    remaining_seats: true,
    per_person_price: true,
    cancellation_policy: true,
    category_id: true,
    category: { select: publicCategorySelect },
    tags: true,
    latitude: true,
    longitude: true,
    average_rating: true,
    total_reviews: true,
    status: true,
    isActive: true,
    createdAt: true,
    updatedAt: true,
    owner: { select: publicOwnerSelect },
} satisfies Prisma.EventSelect;

/** Conditions an event must meet to be publicly visible / bookable. */
export const publicEventWhere: Prisma.EventWhereInput = {
    isActive: true,
    isDeleted: false,
    status: EventStatus.APPROVED,
    owner: { isDeleted: false, isApproved: true },
};

const buildSearchConditions = (filters: IEventFilters): Prisma.EventWhereInput[] => {
    const andConditions: Prisma.EventWhereInput[] = [];
    const searchTerm = filters.searchTerm?.trim();

    if (searchTerm) {
        andConditions.push({
            OR: [
                { title: { contains: searchTerm, mode: "insensitive" } },
                { location: { contains: searchTerm, mode: "insensitive" } },
            ],
        });
    }
    return andConditions;
};

/**
 * A4: full-text search over title (weight A), tags + location (B) and description (C) with the 'simple'
 * configuration (no stemming → Bangla and English both work), plus a substring (ILIKE) fallback so partial
 * Bangla words and typos in the middle of a word still match. Returns matching event ids with a relevance rank.
 */
export const searchEventIds = async (term: string): Promise<Map<string, number>> => {
    const trimmed = term.trim().slice(0, 100);
    if (!trimmed) return new Map();
    const tsQuery = buildPrefixTsQuery(trimmed);
    const like = `%${escapeLike(trimmed)}%`;

    const tsRank = tsQuery
        ? Prisma.sql`ts_rank("search_vector", to_tsquery('simple', ${tsQuery}))`
        : Prisma.sql`0`;
    const tsMatch = tsQuery ? Prisma.sql`"search_vector" @@ to_tsquery('simple', ${tsQuery}) OR` : Prisma.empty;

    const rows = await prisma.$queryRaw<{ id: string; rank: number }[]>`
        SELECT "id",
               (${tsRank} + CASE WHEN "title" ILIKE ${like} THEN 0.5 ELSE 0 END)::float8 AS "rank"
        FROM "event"
        WHERE "isDeleted" = false
          AND (${tsMatch}
               "title" ILIKE ${like}
               OR "location" ILIKE ${like}
               OR "description" ILIKE ${like}
               OR "cw_tags_to_text"("tags") ILIKE ${like})
        ORDER BY "rank" DESC
        LIMIT ${MAX_SEARCH_MATCHES}`;

    return new Map(rows.map((row) => [row.id, Number(row.rank) || 0]));
};

/** A4: checks that a category exists and is active (owners cannot pick a hidden category). */
const assertCategory = async (categoryId: string | null | undefined) => {
    if (!categoryId) return;
    const category = await prisma.category.findUnique({ where: { id: categoryId }, select: { isActive: true } });
    if (!category || !category.isActive) {
        throw new AppError(status.BAD_REQUEST, "Category not found");
    }
};

const createEvent = async (
    userId: string,
    payload: ICreateEvent,
    files?: { [fieldname: string]: Express.Multer.File[] },
) => {
    const owner = await prisma.owner.findUnique({
        where: { user_id: userId },
    });

    if (!owner || owner.isDeleted) {
        throw new AppError(status.NOT_FOUND, "Owner profile not found. Please create an owner profile first.");
    }

    if (!owner.isApproved) {
        throw new AppError(status.FORBIDDEN, "Owner profile not approved. Please wait for admin approval.");
    }

    await assertCategory(payload.category_id);

    const images = files?.images?.map((file) => file.path) ?? [];

    return prisma.event.create({
        data: {
            title: payload.title,
            description: payload.description ?? null,
            location: payload.location ?? null,
            capacity: payload.capacity,
            remaining_seats: payload.capacity,
            per_person_price: roundMoney(payload.per_person_price),
            cancellation_policy: payload.cancellation_policy ?? null,
            category_id: payload.category_id ?? null,
            tags: payload.tags ?? [],
            latitude: payload.latitude ?? null,
            longitude: payload.longitude ?? null,
            images,
            owner_id: owner.id,
            // C3: in single-business mode the owner runs the site, so no admin approval is needed
            status: singleBusinessOwnerId(await getSiteSettings()) === owner.id ? EventStatus.APPROVED : EventStatus.PENDING,
        },
    });
};

/**
 * Public listing: approved, active, not deleted, owner approved & not deleted. Safe fields only.
 * A4: full-text search + filters (category, tags, price, location, rating, dates, available seats, map area).
 * With a search term and no explicit sortBy, results are ordered by relevance.
 */
const getAllEvents = async (filters: IEventFilters, options: IPaginationOptions) => {
    const relevanceSort = Boolean(filters.searchTerm?.trim()) && (!options.sortBy || options.sortBy === "relevance");
    const { page, limit, skip, sortBy, sortOrder } = calculatePagination(options, EVENT_SORT_FIELDS);

    const andConditions: Prisma.EventWhereInput[] = [publicEventWhere, ...buildEventFilterConditions(filters), await siteModeEventWhere()]; // C3

    let ranks: Map<string, number> | null = null;
    if (filters.searchTerm?.trim()) {
        ranks = await searchEventIds(filters.searchTerm);
        if (ranks.size === 0) return { meta: { page, limit, total: 0 }, data: [] };
        andConditions.push({ id: { in: [...ranks.keys()] } });
    }

    const whereCondition: Prisma.EventWhereInput = { AND: andConditions };

    if (ranks && relevanceSort) {
        // rank in memory (at most MAX_SEARCH_MATCHES ids), then load only the requested page
        const matching = await prisma.event.findMany({
            where: whereCondition,
            select: { id: true, average_rating: true },
        });
        const ordered = matching.sort(
            (a, b) => (ranks.get(b.id) ?? 0) - (ranks.get(a.id) ?? 0) || b.average_rating - a.average_rating,
        );
        const pageIds = ordered.slice(skip, skip + limit).map((e) => e.id);
        const events = await prisma.event.findMany({ where: { id: { in: pageIds } }, select: publicEventSelect });
        const byId = new Map(events.map((e) => [e.id, e]));
        const pageEvents = pageIds.map((id) => byId.get(id)).filter((e): e is (typeof events)[number] => Boolean(e));
        return {
            meta: { page, limit, total: matching.length },
            data: await withSlotSummary(pageEvents),
        };
    }

    const [events, total] = await Promise.all([
        prisma.event.findMany({
            where: whereCondition,
            select: publicEventSelect,
            skip,
            take: limit,
            orderBy: [{ [sortBy]: sortOrder }, { id: "asc" }],
        }),
        prisma.event.count({ where: whereCondition }),
    ]);

    return {
        meta: { page, limit, total },
        data: await withSlotSummary(events),
    };
};

/** C10: pins for the map view (same filters as the listing, only events with coordinates). */
const getEventsForMap = async (filters: IEventFilters) => {
    const andConditions: Prisma.EventWhereInput[] = [
        publicEventWhere,
        ...buildEventFilterConditions(filters),
        await siteModeEventWhere(), // C3
        { latitude: { not: null }, longitude: { not: null } },
    ];
    if (filters.searchTerm?.trim()) {
        const ranks = await searchEventIds(filters.searchTerm);
        if (ranks.size === 0) return [];
        andConditions.push({ id: { in: [...ranks.keys()] } });
    }

    const events = await prisma.event.findMany({
        where: { AND: andConditions },
        select: {
            id: true,
            title: true,
            location: true,
            latitude: true,
            longitude: true,
            per_person_price: true,
            average_rating: true,
            total_reviews: true,
            images: true,
            category: { select: publicCategorySelect },
        },
        orderBy: { average_rating: "desc" },
        take: MAX_MAP_EVENTS,
    });

    return events.map(({ images, ...event }) => ({ ...event, image: images[0] ?? null }));
};

/** Owner: own (non-deleted) events. Admin: every event (including deleted, for moderation). */
const getEventForAuthenticatedUser = async (
    filters: IEventFilters,
    options: IPaginationOptions,
    userId: string,
    role: Role,
) => {
    const { page, limit, skip, sortBy, sortOrder } = calculatePagination(options, EVENT_SORT_FIELDS);

    const andConditions = [...buildSearchConditions(filters), ...buildEventFilterConditions(filters)];
    if (filters.status) andConditions.push({ status: filters.status });

    if (role !== Role.ADMIN) {
        andConditions.push({ isDeleted: false, owner: { user_id: userId } });
    }

    const whereCondition: Prisma.EventWhereInput = andConditions.length > 0 ? { AND: andConditions } : {};

    const [events, total] = await Promise.all([
        prisma.event.findMany({
            where: whereCondition,
            include: { owner: true, category: { select: publicCategorySelect } },
            skip,
            take: limit,
            orderBy: { [sortBy]: sortOrder },
        }),
        prisma.event.count({ where: whereCondition }),
    ]);

    return {
        meta: { page, limit, total },
        data: await withSlotSummary(events),
    };
};

/** Public event details: only publicly visible events, only APPROVED reviews, minimal reviewer info. */
const getEventById = async (id: string) => {
    const event = await prisma.event.findFirst({
        where: { AND: [{ id }, publicEventWhere] },
        select: {
            ...publicEventSelect,
            reviews: {
                where: { status: ReviewStatus.APPROVED },
                orderBy: { createdAt: "desc" },
                take: 50,
                select: {
                    id: true,
                    rating: true,
                    comment: true,
                    createdAt: true,
                    customer: { select: { name: true, profile_picture: true } },
                },
            },
        },
    });

    if (!event) {
        throw new AppError(status.NOT_FOUND, "Event not found");
    }

    const [withSummary] = await withSlotSummary([event]);
    return withSummary!;
};

/** Event details for its owner (any status) or an admin. */
const getEventByIdForAuthenticatedUser = async (id: string, userId: string, role: Role) => {
    const event = await prisma.event.findUnique({
        where: { id },
        include: {
            owner: true,
            category: { select: publicCategorySelect },
            reviews: {
                orderBy: { createdAt: "desc" },
                include: { customer: { select: { id: true, name: true, profile_picture: true } } },
            },
        },
    });

    if (!event || (role !== Role.ADMIN && (event.isDeleted || event.owner.user_id !== userId))) {
        throw new AppError(status.NOT_FOUND, "Event not found");
    }

    const [withSummary] = await withSlotSummary([event]);
    return withSummary!;
};

const getManageableEvent = async (eventId: string, userId: string, role: Role) => {
    const event = await prisma.event.findUnique({
        where: { id: eventId },
        include: { owner: true },
    });

    if (!event || event.isDeleted) {
        throw new AppError(status.NOT_FOUND, "Event not found");
    }

    if (role !== Role.ADMIN && event.owner.user_id !== userId) {
        throw new AppError(status.FORBIDDEN, "You are not authorized to manage this event");
    }

    return event;
};

const updateEvent = async (
    eventId: string,
    userId: string,
    role: Role,
    payload: IUpdateEvent,
    files?: { [fieldname: string]: Express.Multer.File[] },
) => {
    const existing = await getManageableEvent(eventId, userId, role);

    // Explicit allow-list — never spread the request body into Prisma
    const updateData: Prisma.EventUpdateInput = {};
    if (payload.title !== undefined) updateData.title = payload.title;
    if (payload.description !== undefined) updateData.description = payload.description;
    if (payload.location !== undefined) updateData.location = payload.location;
    if (payload.per_person_price !== undefined) updateData.per_person_price = roundMoney(payload.per_person_price);
    if (payload.cancellation_policy !== undefined) updateData.cancellation_policy = payload.cancellation_policy;
    if (payload.category_id !== undefined) {
        // keeping an (admin-)deactivated category that is already set is allowed
        if (payload.category_id !== existing.category_id) await assertCategory(payload.category_id);
        updateData.category = payload.category_id
            ? { connect: { id: payload.category_id } }
            : { disconnect: true };
    }
    if (payload.tags !== undefined) updateData.tags = payload.tags;
    if (payload.latitude !== undefined && payload.longitude !== undefined) {
        updateData.latitude = payload.latitude;
        updateData.longitude = payload.longitude;
    }

    // Only images that actually belong to THIS event can be removed
    const currentImages = existing.images ?? [];
    const imagesToDelete = (payload.imagesToDelete ?? []).filter((url) => currentImages.includes(url));
    const newImages = files?.images?.map((file) => file.path) ?? [];

    if (imagesToDelete.length > 0 || newImages.length > 0) {
        const nextImages = [...currentImages.filter((img) => !imagesToDelete.includes(img)), ...newImages];
        if (nextImages.length > MAX_EVENT_IMAGES) {
            throw new AppError(status.BAD_REQUEST, `An event can have at most ${MAX_EVENT_IMAGES} images`);
        }
        updateData.images = nextImages;
    }

    // Event.capacity is only the default capacity for NEW slots; existing slots keep their own capacity
    // (change those per slot via PATCH /slots/:id). Seats are never counted on the event any more.
    if (payload.capacity !== undefined) updateData.capacity = payload.capacity;

    const updatedEvent = await prisma.event.update({
        where: { id: eventId },
        data: updateData,
    });

    // Remote cleanup only after the DB change is committed
    if (imagesToDelete.length > 0) await deleteFilesFromCloudinary(imagesToDelete);

    return updatedEvent;
};

/** Admin moderation: PENDING / APPROVED / REJECTED */
const updateStatus = async (eventId: string, newStatus: EventStatus) => {
    const event = await prisma.event.findUnique({ where: { id: eventId } });

    if (!event || event.isDeleted) {
        throw new AppError(status.NOT_FOUND, "Event not found");
    }

    return prisma.event.update({
        where: { id: eventId },
        data: { status: newStatus },
    });
};

/** Owner (own events only) or admin. Sets `isActive` explicitly when given, otherwise toggles it. */
const updateActiveStatus = async (eventId: string, userId: string, role: Role, isActive?: boolean) => {
    const event = await getManageableEvent(eventId, userId, role);

    return prisma.event.update({
        where: { id: eventId },
        data: { isActive: isActive ?? !event.isActive },
    });
};

const deleteEvent = async (eventId: string, userId: string, role: Role) => {
    await getManageableEvent(eventId, userId, role);

    const openBookings = await prisma.booking.count({
        where: {
            event_id: eventId,
            status: { in: [BookingStatus.PENDING, BookingStatus.PAYMENT_SUBMITTED, BookingStatus.CONFIRMED] },
        },
    });

    if (openBookings > 0) {
        throw new AppError(
            status.CONFLICT,
            `This event has ${openBookings} open booking(s). Cancel or complete them (or deactivate the event) before deleting it.`,
        );
    }

    await prisma.$transaction([
        prisma.event.update({
            where: { id: eventId },
            data: {
                isDeleted: true,
                isActive: false,
                deletedAt: new Date(),
            },
        }),
        // no open bookings remain, so future slots can simply be closed
        prisma.eventSlot.updateMany({
            where: { event_id: eventId, status: SlotStatus.OPEN, start_at: { gt: new Date() } },
            data: { status: SlotStatus.CANCELLED },
        }),
    ]);

    return null;
};

export const eventService = {
    createEvent,
    getAllEvents,
    getEventsForMap,
    getEventById,
    getEventByIdForAuthenticatedUser,
    updateEvent,
    deleteEvent,
    updateStatus,
    updateActiveStatus,
    getEventForAuthenticatedUser,
};
