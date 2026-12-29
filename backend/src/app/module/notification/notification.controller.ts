import { Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { notificationService } from "./notification.service.js";
import { TListNotificationsQuery } from "./notification.validation.js";

const ok = <T>(res: Response, message: string, data: T) => sendResponse(res, { httpStatusCode: status.OK, success: true, message, data });

const list = catchAsync(async (req, res) =>
    ok(res, "Notifications retrieved", await notificationService.listNotifications(req.user!.id, res.locals.query as TListNotificationsQuery)),
);
const unreadCount = catchAsync(async (req, res) => ok(res, "Unread notifications", await notificationService.unreadCount(req.user!.id)));
const markRead = catchAsync(async (req, res) =>
    ok(res, "Notification marked as read", await notificationService.markRead(req.user!.id, req.params.id as string)),
);
const markAllRead = catchAsync(async (req, res) => ok(res, "All notifications marked as read", await notificationService.markAllRead(req.user!.id)));

export const notificationController = { list, unreadCount, markRead, markAllRead };
