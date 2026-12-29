import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { eventService } from "./event.service.js";
import { AuditAction, auditBefore, recordAudit } from "../audit/audit.service.js";
import { notify } from "../notification/notification.events.js";
import { EventStatus } from "../../../generated/prisma/enums.js";
import { paginationFromQuery } from "../../utils/calculatePagination.js";
import { IEventFilters } from "./event.interface.js";
import { parseEventSearchFilters } from "./eventSearch.js";

type UploadedFiles = { [fieldname: string]: Express.Multer.File[] } | undefined;

const filtersFromQuery = (query: Request["query"]): IEventFilters => ({
    // A4: category, tags, price, location, rating, dates, availability, map area (invalid values are ignored)
    ...parseEventSearchFilters(query),
    searchTerm: typeof query.searchTerm === "string" ? query.searchTerm : undefined,
    status:
        typeof query.status === "string" && (Object.values(EventStatus) as string[]).includes(query.status)
            ? (query.status as EventStatus)
            : undefined,
});

const createEvent = catchAsync(async (req: Request, res: Response) => {
    const result = await eventService.createEvent(req.user!.id, req.body, req.files as UploadedFiles);
    await notify.eventPending(result.id); // A5: admins are told a new event waits for approval

    sendResponse(res, {
        httpStatusCode: status.CREATED,
        success: true,
        message: "Event created successfully",
        data: result,
    });
});

const getAllEvents = catchAsync(async (req: Request, res: Response) => {
    const result = await eventService.getAllEvents(filtersFromQuery(req.query), paginationFromQuery(req.query));

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Events retrieved successfully",
        data: result,
    });
});

/** C10: GET /event/map — pins for the map view (accepts the same filters as the listing) */
const getEventsForMap = catchAsync(async (req: Request, res: Response) => {
    const result = await eventService.getEventsForMap(filtersFromQuery(req.query));

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Event map pins retrieved successfully",
        data: result,
    });
});

const getEventForAuthenticatedUser = catchAsync(async (req: Request, res: Response) => {
    const result = await eventService.getEventForAuthenticatedUser(
        filtersFromQuery(req.query),
        paginationFromQuery(req.query),
        req.user!.id,
        req.user!.role,
    );

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Authenticated User Events retrieved successfully",
        data: result,
    });
});

const getEventById = catchAsync(async (req: Request, res: Response) => {
    const result = await eventService.getEventById(req.params.id as string);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Event retrieved successfully",
        data: result,
    });
});

const getEventByIdForAuthenticatedUser = catchAsync(async (req: Request, res: Response) => {
    const result = await eventService.getEventByIdForAuthenticatedUser(
        req.params.id as string,
        req.user!.id,
        req.user!.role,
    );

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Event retrieved successfully",
        data: result,
    });
});

const updateEvent = catchAsync(async (req: Request, res: Response) => {
    const result = await eventService.updateEvent(
        req.params.id as string,
        req.user!.id,
        req.user!.role,
        req.body,
        req.files as UploadedFiles,
    );

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Event updated successfully",
        data: result,
    });
});

const updateStatus = catchAsync(async (req: Request, res: Response) => {
    const before = await auditBefore.event(req.params.id as string);
    const result = await eventService.updateStatus(req.params.id as string, req.body.status);
    await recordAudit(req, { action: AuditAction.EVENT_STATUS_CHANGED, entity: "event", entity_id: result.id, before, after: { status: result.status } });
    if (before?.status !== result.status) await notify.eventStatusChanged(result.id, result.status); // A5

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Event status updated successfully",
        data: result,
    });
});

const updateActiveStatus = catchAsync(async (req: Request, res: Response) => {
    const result = await eventService.updateActiveStatus(
        req.params.id as string,
        req.user!.id,
        req.user!.role,
        req.body?.isActive,
    );

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Event active status updated successfully",
        data: result,
    });
});

const deleteEvent = catchAsync(async (req: Request, res: Response) => {
    await eventService.deleteEvent(req.params.id as string, req.user!.id, req.user!.role);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Event deleted successfully",
        data: null,
    });
});

export const eventController = {
    createEvent,
    getAllEvents,
    getEventsForMap,
    getEventById,
    getEventByIdForAuthenticatedUser,
    updateEvent,
    updateStatus,
    updateActiveStatus,
    deleteEvent,
    getEventForAuthenticatedUser,
};
