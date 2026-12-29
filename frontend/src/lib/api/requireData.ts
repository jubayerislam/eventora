import "server-only";

import { notFound } from "next/navigation";
import type { ApiResult } from "@/types/api.types";

/**
 * For Server Component pages: return `data`, call `notFound()` for missing
 * resources (404 / invalid id), and throw for other failures so the nearest
 * `error.tsx` boundary shows a retry UI.
 */
export const dataOrNotFound = <T>(result: ApiResult<T>): NonNullable<T> => {
  if (!result.success) {
    if (result.statusCode === 404 || result.statusCode === 400) notFound();
    throw new Error(result.message || "Failed to load data");
  }
  if (result.data === null || result.data === undefined) notFound();
  return result.data as NonNullable<T>;
};
