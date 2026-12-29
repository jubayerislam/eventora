import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { staffService } from "./staff.service.js";

const ok = <T>(res: Response, message: string, data: T, code: number = status.OK) => {
    res.setHeader("Cache-Control", "private, no-store");
    sendResponse(res, { httpStatusCode: code, success: true, message, data });
};
const param = (req: Request, name: string) => req.params[name] as string;

const list = catchAsync(async (req, res) => ok(res, "Staff retrieved", await staffService.listStaff(req.user!.id)));
const create = catchAsync(async (req, res) => {
    const staff = await staffService.createStaff(req.user!.id, req.body);
    ok(res, staff.invite_sent ? "Staff member added and invited by e-mail" : "Staff member added (the invite e-mail could not be sent)", staff, status.CREATED);
});
const update = catchAsync(async (req, res) =>
    ok(res, "Staff member updated", await staffService.updateStaff(req.user!.id, param(req, "id"), req.body)),
);
const remove = catchAsync(async (req, res) =>
    ok(res, "Staff member removed", await staffService.removeStaff(req.user!.id, param(req, "id"))),
);
const me = catchAsync(async (req, res) => ok(res, "Profile retrieved", await staffService.getMyProfile(req.user!.id)));

export const staffController = { list, create, update, remove, me };
