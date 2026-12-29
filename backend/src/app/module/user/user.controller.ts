import status from "http-status";
import { Request, Response } from "express";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { UserService } from "./user.service.js";
import { AuditAction, recordAudit } from "../audit/audit.service.js";

const createOwner = catchAsync(async (req: Request, res: Response) => {
    const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;

    const payload = {
        password: req.body.password,
        owner: {
            ...req.body.owner,
            trade_license: files?.trade_license?.[0]?.path,
            profile_picture: files?.profile_picture?.[0]?.path,
        },
    };

    const result = await UserService.createOwner(payload);
    await recordAudit(req, {
        action: AuditAction.OWNER_CREATED,
        entity: "owner",
        entity_id: (result as { id?: string } | null)?.id ?? null,
        after: { email: payload.owner?.email ?? null, name: payload.owner?.name ?? null, role: "OWNER" },
    });

    sendResponse(res, {
        httpStatusCode: status.CREATED,
        success: true,
        message: "Owner created successfully",
        data: result,
    });
});

export const UserController = {
    createOwner,
};
