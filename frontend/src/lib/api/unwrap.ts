import { ApiResponse, ApiResult } from "@/types/api.types";

/** Error carrying the backend message + status, thrown on the CLIENT side. */
export class ApiRequestError extends Error {
  statusCode?: number;
  constructor(message: string, statusCode?: number) {
    super(message);
    this.name = "ApiRequestError";
    this.statusCode = statusCode;
  }
}

/**
 * Turn an ApiResult into a thrown error for React Query (`queryFn` /
 * `mutationFn` should throw so `isError` / `onError` work). Because this runs
 * in the caller (usually the browser), the backend message is preserved.
 */
export const unwrap = async <T>(result: Promise<ApiResult<T>> | ApiResult<T>): Promise<ApiResponse<T>> => {
  const res = await result;
  if (!res.success) throw new ApiRequestError(res.message, res.statusCode);
  return res;
};
