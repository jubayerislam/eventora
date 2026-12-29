import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { ownerService } from "./owner.service.js";
import { AuditAction, auditBefore, recordAudit } from "../audit/audit.service.js";
import { paginationFromQuery } from "../../utils/calculatePagination.js";


const getOwnerProfile = catchAsync(async (req: Request, res: Response) => {
    const userId = req.user?.id as string;
    const result = await ownerService.getOwnerProfile(userId);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: 'Owner profile retrieved successfully',
        data: result
    });
});
const getOwnerProfileById = catchAsync(async (req: Request, res: Response) => {
    const ownerId = req.params.id as string;
    const result = await ownerService.getOwnerProfileById(ownerId);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: 'Owner profile retrieved successfully',
        data: result
    });
});

const updateOwnerProfile = catchAsync(async (req: Request, res: Response) => {
    const userId = req.user?.id as string;
    const files = req.files as | { [fieldname: string]: Express.Multer.File[] } | undefined;
    const result = await ownerService.updateOwnerProfile(userId, req.body, files);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: 'Owner profile updated successfully',
        data: result
    });
});

const updateOwnerApproval = catchAsync(async (req: Request, res: Response) => {
    const ownerId = req.params.id as string;
    const before = await auditBefore.owner(ownerId);
    const result = await ownerService.updateOwnerApproval(ownerId, req.body.isApproved);
    await recordAudit(req, { action: AuditAction.OWNER_APPROVAL_CHANGED, entity: "owner", entity_id: ownerId, before, after: { isApproved: result.isApproved } });

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: result.isApproved ? 'Owner approved successfully' : 'Owner approval revoked',
        data: result
    });
});

const getAllOwners = catchAsync(async (req: Request, res: Response) => {
    const filters = {
        searchTerm: typeof req.query.searchTerm === "string" ? req.query.searchTerm : undefined,
        isApproved: req.query.isApproved === "true" ? true : req.query.isApproved === "false" ? false : undefined,
    };
    const result = await ownerService.getAllOwners(filters, paginationFromQuery(req.query));

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: 'Owners retrieved successfully',
        data: result
    });
});

const deleteOwner = catchAsync(async (req: Request, res: Response) => {
    const ownerId = req.params.id as string;
    const before = await auditBefore.owner(ownerId);
    const result = await ownerService.deleteOwner(ownerId);
    await recordAudit(req, { action: AuditAction.OWNER_DELETED, entity: "owner", entity_id: ownerId, before, after: { isDeleted: true } });

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: 'Owner deleted successfully',
        data: result
    });
});


export const ownerController = {
    getOwnerProfile,
    getOwnerProfileById,
    updateOwnerProfile,
    getAllOwners,
    deleteOwner,
    updateOwnerApproval
};