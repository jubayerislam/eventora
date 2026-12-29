import { AxiosError } from "axios";
import { ApiErrorResponse } from "@/types/api.types";

/** Convert any thrown error (usually an AxiosError) into an ApiErrorResponse. */
export const toApiError = (error: unknown, fallback: string): ApiErrorResponse => {
  if (error instanceof AxiosError) {
    const data = error.response?.data as { message?: unknown; error?: unknown } | undefined;
    const message =
      (typeof data?.message === "string" && data.message) ||
      (typeof data?.error === "string" && data.error) ||
      (error.code === "ECONNABORTED" ? "The server took too long to respond." : "") ||
      (error.response ? fallback : "Unable to reach the server. Please try again.");
    return { success: false, message, statusCode: error.response?.status };
  }
  if (error instanceof Error && error.name === "MissingEnvError") {
    return { success: false, message: "Server is misconfigured. Please contact support." };
  }
  return { success: false, message: fallback };
};
