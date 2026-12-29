import "server-only";

import axios, { AxiosError, AxiosRequestConfig, AxiosResponse } from "axios";
import { cookies } from "next/headers";
import { ApiResponse } from "@/types/api.types";
import { getApiBaseUrl } from "@/lib/env";
import {
  ACCESS_TOKEN_COOKIE,
  AuthTokens,
  REFRESH_TOKEN_COOKIE,
  SESSION_TOKEN_COOKIE,
  extractAuthTokens,
  setAuthCookies,
} from "@/lib/token.utils";

const REQUEST_TIMEOUT_MS = 30_000;

export interface ApiRequestOptions {
  params?: Record<string, unknown>;
  headers?: Record<string, string>;
}

type CookieMap = Record<string, string>;

const serializeCookies = (map: CookieMap) =>
  Object.entries(map)
    .map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
    .join("; ");

const readCookieMap = async (): Promise<CookieMap> => {
  const cookieStore = await cookies();
  const map: CookieMap = {};
  for (const cookie of cookieStore.getAll()) map[cookie.name] = cookie.value;
  return map;
};

const createInstance = (cookieHeader: string) =>
  axios.create({
    baseURL: getApiBaseUrl(),
    timeout: REQUEST_TIMEOUT_MS,
    headers: {
      "Content-Type": "application/json",
      ...(cookieHeader ? { Cookie: cookieHeader } : {}),
    },
  });

// De-duplicate concurrent refreshes that use the same refresh token.
const inFlightRefreshes = new Map<string, Promise<AuthTokens | null>>();

/**
 * Exchange the refresh token for new tokens. Returns null when refresh is not
 * possible. Never throws.
 */
export const refreshAuthTokens = async (cookieMap: CookieMap): Promise<AuthTokens | null> => {
  const refreshToken = cookieMap[REFRESH_TOKEN_COOKIE];
  if (!refreshToken) return null;

  const existing = inFlightRefreshes.get(refreshToken);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const cookieHeader = serializeCookies({
        [REFRESH_TOKEN_COOKIE]: refreshToken,
        ...(cookieMap[SESSION_TOKEN_COOKIE]
          ? { [SESSION_TOKEN_COOKIE]: cookieMap[SESSION_TOKEN_COOKIE] }
          : {}),
      });
      const response = await createInstance(cookieHeader).post("/auth/refresh-token", {});
      const tokens = extractAuthTokens(response.headers["set-cookie"], response.data?.data);
      return tokens.accessToken ? tokens : null;
    } catch {
      return null;
    } finally {
      // Keep the result briefly so parallel requests reuse it.
      setTimeout(() => inFlightRefreshes.delete(refreshToken), 5_000);
    }
  })();

  inFlightRefreshes.set(refreshToken, promise);
  return promise;
};

/** Try to persist refreshed tokens. Fails silently while rendering a Server Component. */
const tryPersistTokens = async (tokens: AuthTokens) => {
  try {
    await setAuthCookies(tokens);
  } catch {
    // cookies().set is only allowed in Server Actions / Route Handlers.
  }
};

/**
 * Perform a request with the caller's cookies. On a 401 it refreshes the
 * access token ONCE and retries; a second 401 is returned to the caller
 * (no infinite loop).
 */
const request = async <T>(config: AxiosRequestConfig): Promise<AxiosResponse<T>> => {
  const cookieMap = await readCookieMap();

  try {
    return await createInstance(serializeCookies(cookieMap)).request<T>(config);
  } catch (error) {
    const status = (error as AxiosError).response?.status;
    if (status !== 401 || !cookieMap[REFRESH_TOKEN_COOKIE]) throw error;

    const tokens = await refreshAuthTokens(cookieMap);
    if (!tokens) throw error;

    await tryPersistTokens(tokens);

    const retriedCookies: CookieMap = { ...cookieMap };
    if (tokens.accessToken) retriedCookies[ACCESS_TOKEN_COOKIE] = tokens.accessToken;
    if (tokens.refreshToken) retriedCookies[REFRESH_TOKEN_COOKIE] = tokens.refreshToken;
    if (tokens.sessionToken) retriedCookies[SESSION_TOKEN_COOKIE] = tokens.sessionToken;

    return createInstance(serializeCookies(retriedCookies)).request<T>(config);
  }
};

const httpGet = async <TData>(endpoint: string, options?: ApiRequestOptions) =>
  (await request<ApiResponse<TData>>({ method: "GET", url: endpoint, ...options })).data;

const httpPost = async <TData>(endpoint: string, data: unknown, options?: ApiRequestOptions) =>
  (await request<ApiResponse<TData>>({ method: "POST", url: endpoint, data, ...options })).data;

const httpPut = async <TData>(endpoint: string, data: unknown, options?: ApiRequestOptions) =>
  (await request<ApiResponse<TData>>({ method: "PUT", url: endpoint, data, ...options })).data;

const httpPatch = async <TData>(endpoint: string, data: unknown, options?: ApiRequestOptions) =>
  (await request<ApiResponse<TData>>({ method: "PATCH", url: endpoint, data, ...options })).data;

const httpDelete = async <TData>(endpoint: string, options?: ApiRequestOptions) =>
  (await request<ApiResponse<TData>>({ method: "DELETE", url: endpoint, ...options })).data;

/** POST that returns the full axios response (needed to read Set-Cookie headers). */
const httpPostRaw = async <TData>(endpoint: string, data: unknown, options?: ApiRequestOptions) =>
  request<ApiResponse<TData>>({ method: "POST", url: endpoint, data, ...options });

export const httpClient = {
  get: httpGet,
  post: httpPost,
  put: httpPut,
  patch: httpPatch,
  delete: httpDelete,
  postRaw: httpPostRaw,
};
