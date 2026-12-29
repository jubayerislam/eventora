import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { IInsightsActor } from "./insightsData.js";
import { insightsService } from "./insights.service.js";
import { pricingService } from "./pricing.service.js";
import { TForecastQuery, TScopeQuery, TSummaryQuery } from "./insights.validation.js";

const actorOf = (req: Request): IInsightsActor => ({ id: req.user!.id, role: req.user!.role });
const param = (req: Request, name: string) => req.params[name] as string;
const ok = <T>(res: Response, message: string, data: T) => sendResponse(res, { httpStatusCode: status.OK, success: true, message, data });

const summary = catchAsync(async (req, res) => ok(res, "Insights retrieved", await insightsService.getSummary(actorOf(req), res.locals.query as TSummaryQuery)));

const forecast = catchAsync(async (req, res) => ok(res, "Demand forecast retrieved", await insightsService.getForecast(actorOf(req), res.locals.query as TForecastQuery)));

const ask = catchAsync(async (req, res) => ok(res, "Answer ready", await insightsService.ask(actorOf(req), req.body)));

const pricing = catchAsync(async (req, res) => ok(res, "Price suggestions retrieved", await pricingService.listPricing(actorOf(req), res.locals.query as TScopeQuery)));

const refreshPricing = catchAsync(async (req, res) => {
    const result = await pricingService.refresh(actorOf(req), res.locals.query as TScopeQuery);
    ok(res, `${result.created} suggestion(s) recalculated`, result);
});

const accept = catchAsync(async (req, res) => {
    const result = await pricingService.accept(param(req, "id"), actorOf(req), req.body?.note);
    ok(res, `Price of ${result.event_title} changed to ${result.new_price.toLocaleString("en-US")} BDT`, result);
});

const ignore = catchAsync(async (req, res) => ok(res, "Suggestion ignored — the price stays the same", await pricingService.ignore(param(req, "id"), actorOf(req), req.body?.note)));

const updateSettings = catchAsync(async (req, res) =>
    ok(res, "Price limits saved", await pricingService.updateSettings(param(req, "eventId"), actorOf(req), req.body)),
);

export const insightsController = { summary, forecast, ask, pricing, refreshPricing, accept, ignore, updateSettings };
