import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { IListFlagsQuery, riskService } from "./risk.service.js";

const param = (req: Request, name: string) => req.params[name] as string;
const ok = <T>(res: Response, message: string, data: T) => sendResponse(res, { httpStatusCode: status.OK, success: true, message, data });

const list = catchAsync(async (_req, res) => ok(res, "Risk flags retrieved", await riskService.listFlags(res.locals.query as IListFlagsQuery)));

const get = catchAsync(async (req, res) => ok(res, "Risk flag retrieved", await riskService.getFlag(param(req, "id"))));

const review = catchAsync(async (req, res) => {
    const flag = await riskService.reviewFlag(param(req, "id"), req.user!.id, req.body);
    ok(res, flag.status === "OPEN" ? "Flag re-opened" : flag.status === "DISMISSED" ? "Flag dismissed" : "Flag marked as reviewed", flag);
});

const scan = catchAsync(async (_req, res) => {
    const result = await riskService.runScan();
    ok(res, `${result.signals} signal(s): ${result.created} new flag(s), ${result.updated} updated`, result);
});

export const riskController = { list, get, review, scan };
