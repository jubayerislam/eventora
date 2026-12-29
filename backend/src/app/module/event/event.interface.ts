import { CancellationPolicy, EventStatus } from "../../../generated/prisma/enums.js";
import type { IEventSearchFilters } from "./eventSearch.js";

export interface ICreateEvent {
    title: string;
    description?: string | undefined;
    location?: string | undefined;
    capacity: number;
    per_person_price: number;
    /** A6: null / omitted = platform default */
    cancellation_policy?: CancellationPolicy | null | undefined;
    /** A4 */
    category_id?: string | null | undefined;
    tags?: string[] | undefined;
    /** C10: map pin (both or neither) */
    latitude?: number | null | undefined;
    longitude?: number | null | undefined;
}

/** Fields an owner/admin may change through PATCH /event/:id (status & isActive have their own endpoints). */
export interface IUpdateEvent {
    title?: string | undefined;
    description?: string | undefined;
    location?: string | undefined;
    capacity?: number | undefined;
    per_person_price?: number | undefined;
    cancellation_policy?: CancellationPolicy | null | undefined;
    category_id?: string | null | undefined;
    tags?: string[] | undefined;
    latitude?: number | null | undefined;
    longitude?: number | null | undefined;
    imagesToDelete?: string[] | undefined;
}

export interface IEventFilters extends IEventSearchFilters {
    searchTerm?: string | undefined;
    status?: EventStatus | undefined;
}
