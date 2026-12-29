/**
 * Public event data helpers (used by React Query on both server and client).
 *
 * `getEvents` / `getEventsById` throw an Error carrying the backend message
 * (React Query needs a throw for `isError`). For a non-throwing result —
 * e.g. to call `notFound()` in a Server Component — use
 * `getEventsResult` / `getEventByIdResult`, which return
 * `ApiResponse | ApiErrorResponse` (with `statusCode`).
 */
import { unwrap } from "@/lib/api/unwrap";
import {
  getEventByIdAction,
  getPublicEventsAction,
} from "@/components/services/event.actions";

export const getEventsResult = (queryString?: string) => getPublicEventsAction(queryString);

export const getEventByIdResult = (id: string) => getEventByIdAction(id);

export const getEvents = (queryString: string | undefined) =>
  unwrap(getPublicEventsAction(queryString));

export const getEventsById = (id: string) => unwrap(getEventByIdAction(id));
