import status from "http-status";
import { Prisma } from "../../../generated/prisma/client.js";
import AppError from "../../errorHelpers/AppError.js";
import { prisma } from "../../lib/prisma.js";
import { calculatePagination } from "../../utils/calculatePagination.js";
import { TListNotificationsQuery } from "./notification.validation.js";

/** A5: the logged-in user's in-app notifications (bell icon). Every query is scoped to the user. */
const notificationSelect = {
    id: true,
    type: true,
    title: true,
    body: true,
    link: true,
    data: true,
    read_at: true,
    createdAt: true,
} satisfies Prisma.NotificationSelect;

const unreadCount = async (userId: string) => ({
    unread: await prisma.notification.count({ where: { user_id: userId, read_at: null } }),
});

const listNotifications = async (userId: string, query: TListNotificationsQuery) => {
    const { page, limit, skip } = calculatePagination({ page: query.page, limit: query.limit ?? 20 });
    const where: Prisma.NotificationWhereInput = {
        user_id: userId,
        ...(query.unread === "true" ? { read_at: null } : query.unread === "false" ? { read_at: { not: null } } : {}),
    };
    const [data, total, unread] = await Promise.all([
        prisma.notification.findMany({ where, select: notificationSelect, orderBy: { createdAt: "desc" }, skip, take: limit }),
        prisma.notification.count({ where }),
        prisma.notification.count({ where: { user_id: userId, read_at: null } }),
    ]);
    return { meta: { page, limit, total, unread }, data };
};

const markRead = async (userId: string, id: string) => {
    const result = await prisma.notification.updateMany({
        where: { id, user_id: userId, read_at: null },
        data: { read_at: new Date() },
    });
    if (result.count === 0) {
        const exists = await prisma.notification.findFirst({ where: { id, user_id: userId }, select: { id: true } });
        if (!exists) throw new AppError(status.NOT_FOUND, "Notification not found");
    }
    return unreadCount(userId);
};

const markAllRead = async (userId: string) => {
    const result = await prisma.notification.updateMany({ where: { user_id: userId, read_at: null }, data: { read_at: new Date() } });
    return { marked: result.count, unread: 0 };
};

export const notificationService = { unreadCount, listNotifications, markRead, markAllRead };
