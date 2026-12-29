import z from "zod";

export const listNotificationsQuerySchema = z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    unread: z.enum(["true", "false"]).optional(),
});

export type TListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;
