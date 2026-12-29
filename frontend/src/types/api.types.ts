export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
}

export interface ApiResponse<TData = unknown> {
  success: true;
  message: string;
  data: TData;
  meta?: PaginationMeta;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  /** HTTP status returned by the API (when available), e.g. 404, 401. */
  statusCode?: number;
}

/** Result of a server action / service call: never throws, always one of these. */
export type ApiResult<TData = unknown> = ApiResponse<TData> | ApiErrorResponse;
