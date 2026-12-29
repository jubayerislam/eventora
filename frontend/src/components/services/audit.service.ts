/** C6 audit log API for React Query (throws client-side with the backend message). */
import { unwrap } from "@/lib/api/unwrap";
import { getAuditLogsAction } from "./audit.actions";

export const getAuditLogs = (queryString?: string) => unwrap(getAuditLogsAction(queryString));
