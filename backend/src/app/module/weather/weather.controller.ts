import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { IWeatherActor, weatherService } from "./weather.service.js";
import { TListAlertsQuery, TListLogsQuery } from "./weather.validation.js";

const actorOf = (req: Request): IWeatherActor => ({ id: req.user!.id, role: req.user!.role });
const param = (req: Request, name: string) => req.params[name] as string;
const ok = <T>(res: Response, message: string, data: T) => sendResponse(res, { httpStatusCode: status.OK, success: true, message, data });

const getSettings = catchAsync(async (_req, res) => ok(res, "Weather settings retrieved", await weatherService.getAdminSettings()));

const updateSettings = catchAsync(async (req, res) => ok(res, "Weather settings updated", await weatherService.updateSettings(req.user!.id, req.body)));

const setSignal = catchAsync(async (req, res) => {
    const result = await weatherService.setSignal(req.user!.id, req.body);
    ok(res, result.signal_level > 0 ? `Port signal ${result.signal_level} set, ${result.run.assessed} slot(s) re-assessed` : "Port signal cleared", result);
});

const refresh = catchAsync(async (req, res) => {
    const result = await weatherService.runAssessment({ trigger: "manual", actorId: req.user!.id });
    const failed = result.locations.filter((l) => !l.ok).length;
    ok(res, `${result.assessed} slot(s) assessed${failed ? `, forecast unavailable for ${failed} location(s) (last known data kept)` : ""}`, result);
});

const listAlerts = catchAsync(async (req, res) => {
    ok(res, "Safety alerts retrieved", await weatherService.listAlerts(actorOf(req), res.locals.query as TListAlertsQuery));
});

const cancelSlot = catchAsync(async (req, res) => {
    const result = await weatherService.cancelFromAlert(param(req, "id"), actorOf(req), req.body?.note);
    ok(
        res,
        result.deleted
            ? "Slot removed (it had no bookings)"
            : `Slot cancelled, ${result.cancelled_bookings} booking(s) cancelled with a full refund${result.refund_failed ? ` (${result.refund_failed} refund(s) need manual action)` : ""}`,
        result,
    );
});

const ignore = catchAsync(async (req, res) => ok(res, "Continuing as planned", await weatherService.ignoreAlert(param(req, "id"), actorOf(req), req.body?.note)));

const eventSafety = catchAsync(async (req, res) => {
    res.setHeader("Cache-Control", "public, max-age=60");
    ok(res, "Sea safety retrieved", await weatherService.getEventSafety(param(req, "eventId")));
});

const seaToday = catchAsync(async (req, res) => {
    const place = typeof req.query.place === "string" ? req.query.place : "coxs-bazar";
    const data = await weatherService.getSeaToday(place);
    res.setHeader("Cache-Control", "public, max-age=300");
    ok(res, "Sea conditions retrieved", data);
});

const listLogs = catchAsync(async (_req, res) => {
    ok(res, "AI activity retrieved", await weatherService.listLogs(res.locals.query as TListLogsQuery));
});

export const weatherController = { getSettings, updateSettings, setSignal, refresh, listAlerts, cancelSlot, ignore, eventSafety, seaToday, listLogs };
