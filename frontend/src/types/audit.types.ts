/** C6: audit log entry */
export interface IAuditLog {
  id: string;
  actor_id: string | null;
  actor_role: "ADMIN" | "OWNER" | "CUSTOMER" | null;
  actor_name: string | null;
  actor_email: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  before: unknown;
  after: unknown;
  ip: string | null;
  user_agent: string | null;
  createdAt: string;
}

export interface IAuditLogList {
  meta: { page: number; limit: number; total: number };
  filters: { actions: string[]; entities: string[] };
  data: IAuditLog[];
}
