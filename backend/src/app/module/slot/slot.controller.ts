import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { slotService } from "./slot.service.js";
import { AuditAction, auditBefore, recordAudit } from "../audit/audit.service.js";
import { TListSlotsQuery } from "./slot.validation.js";

const actorOf = (req: Request) => ({ id: req.user!.id, role: req.user!.role });

const createSlots = catchAsync(async (req: Request, res: Response) => {
    const result = await slotService.createSlots(req.params.id as string, actorOf(req), req.body);
    sendResponse(res, {
        httpStatusCode: status.CREATED,
        success: true,
        message: `${result.created} slot(s) created${result.skipped_duplicates ? `, ${result.skipped_duplicates} duplicate(s) skipped` : ""}`,
        data: result,
    });
});

const createRecurringSlots = catchAsync(async (req: Request, res: Response) => {
    const result = await slotService.createRecurringSlots(req.params.id as string, actorOf(req), req.body);
    sendResponse(res, {
        httpStatusCode: status.CREATED,
        success: true,
        message: `${result.created} slot(s) created${result.skipped_duplicates ? `, ${result.skipped_duplicates} duplicate(s) skipped` : ""}`,
        data: result,
    });
});

const listSlots = catchAsync(async (req: Request, res: Response) => {
    const actor = req.user ? actorOf(req) : undefined;
    const result = await slotService.listSlots(req.params.id as string, actor, res.locals.query as TListSlotsQuery);
    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Slots retrieved successfully",
        data: result,
    });
});

const getSlotById = catchAsync(async (req: Request, res: Response) => {
    const result = await slotService.getSlotById(req.params.id as string);
    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Slot retrieved successfully",
        data: result,
    });
});

const updateSlot = catchAsync(async (req: Request, res: Response) => {
    const result = await slotService.updateSlot(req.params.id as string, actorOf(req), req.body);
    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Slot updated successfully",
        data: result,
    });
});

const cancelSlot = catchAsync(async (req: Request, res: Response) => {
    const before = await auditBefore.slot(req.params.id as string);
    const result = await slotService.cancelSlot(req.params.id as string, actorOf(req));
    await recordAudit(req, { action: AuditAction.SLOT_CANCELLED, entity: "slot", entity_id: result.slot_id, before, after: result });
    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: result.deleted
            ? "Slot deleted"
            : `Slot cancelled, ${result.cancelled_bookings} booking(s) cancelled${result.refund_failed ? ` (${result.refund_failed} refund(s) need manual action)` : ""}`,
        data: result,
    });
});

export const slotController = {
    createSlots,
    createRecurringSlots,
    listSlots,
    getSlotById,
    updateSlot,
    cancelSlot,
};
