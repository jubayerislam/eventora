import { IPaginationOptions } from "../interfaces/pagination.interface.js";

export const MAX_PAGE_LIMIT = 100;
export const DEFAULT_PAGE_LIMIT = 10;

export type SortOrder = "asc" | "desc";

export interface IOptionsResult<TSort extends string = string> {
    page: number;
    limit: number;
    skip: number;
    sortBy: TSort;
    sortOrder: SortOrder;
}

const toInt = (value: unknown): number | undefined => {
    if (value === undefined || value === null || value === "") return undefined;
    const parsed = typeof value === "number" ? value : Number(value);
    return Number.isFinite(parsed) ? Math.trunc(parsed) : undefined;
};

/**
 * Normalises paging/sorting query params.
 * - page >= 1, limit clamped to 1..100 (default 10)
 * - sortBy must be in `allowedSortFields` (whitelist per model) — otherwise `defaultSortBy`
 * - sortOrder only "asc" | "desc"
 */
export const calculatePagination = <TSort extends string = "createdAt">(
    options: IPaginationOptions,
    allowedSortFields: readonly TSort[] = ["createdAt"] as unknown as readonly TSort[],
    defaultSortBy: TSort = (allowedSortFields[0] ?? "createdAt") as TSort,
): IOptionsResult<TSort> => {
    const page = Math.max(toInt(options.page) ?? 1, 1);
    const rawLimit = toInt(options.limit) ?? DEFAULT_PAGE_LIMIT;
    const limit = Math.min(Math.max(rawLimit, 1), MAX_PAGE_LIMIT);
    const skip = (page - 1) * limit;

    const sortBy = (allowedSortFields as readonly string[]).includes(options.sortBy ?? "")
        ? (options.sortBy as TSort)
        : defaultSortBy;

    const sortOrder: SortOrder = options.sortOrder === "asc" ? "asc" : "desc";

    return { page, limit, skip, sortBy, sortOrder };
};

/** Builds pagination options from an Express query object. */
export const paginationFromQuery = (query: Record<string, unknown>): IPaginationOptions => ({
    page: typeof query.page === "string" ? query.page : undefined,
    limit: typeof query.limit === "string" ? query.limit : undefined,
    sortBy: typeof query.sortBy === "string" ? query.sortBy : undefined,
    sortOrder: typeof query.sortOrder === "string" ? query.sortOrder : undefined,
});
