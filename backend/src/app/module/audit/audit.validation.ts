import z from "zod";

const name = z.string().trim().min(1).max(80).regex(/^[A-Za-z0-9_.-]+$/);

export const listAuditQuerySchema = z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    action: name.optional(),
    entity: name.optional(),
    entity_id: z.string().trim().max(100).optional(),
    actor_id: z.string().trim().max(100).optional(),
    actor_role: z.enum(["ADMIN", "OWNER", "CUSTOMER"]).optional(),
    from: z.string().trim().max(40).optional(),
    to: z.string().trim().max(40).optional(),
    searchTerm: z.string().trim().max(100).optional(),
});

export type TListAuditQuery = z.infer<typeof listAuditQuerySchema>;
