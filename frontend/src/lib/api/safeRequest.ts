import "server-only";

import { ApiResponse, ApiResult } from "@/types/api.types";
import { toApiError } from "./errors";

/**
 * Run an API call and return an ApiResult instead of throwing. Errors thrown
 * from server actions are hidden by Next.js in production, so actions must
 * return `{ success: false, message }` for the UI to show the backend message.
 */
export const safeRequest = async <T>(
  fn: () => Promise<ApiResponse<T>>,
  fallbackMessage: string,
): Promise<ApiResult<T>> => {
  try {
    return await fn();
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      console.error(`[api] ${fallbackMessage}:`, error instanceof Error ? error.message : error);
    }
    return toApiError(error, fallbackMessage);
  }
};
