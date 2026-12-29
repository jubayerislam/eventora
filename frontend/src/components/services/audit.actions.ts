"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import type { ApiResult } from "@/types/api.types";
import type { IAuditLogList } from "@/types/audit.types";

export async function getAuditLogsAction(queryString = ""): Promise<ApiResult<IAuditLogList>> {
  return safeRequest(
    () => httpClient.get<IAuditLogList>(`/audit-logs${queryString ? `?${queryString}` : ""}`),
    "Failed to load the audit log",
  );
}
