/**
 * Event API for React Query (throws client-side with the backend message).
 * Raw, non-throwing versions live in "./event.actions".
 */
import { unwrap } from "@/lib/api/unwrap";
import type { EventStatus } from "@/types/event.types";
import {
  createEventAction,
  getOwnerEventByIdAction,
  getOwnerEventsAction,
  getPublicEventsAction,
  updateActiveStatusAction,
  updateEventAction,
  updateEventStatusAction,
} from "./event.actions";

export const getPublicEvents = (queryString?: string) => unwrap(getPublicEventsAction(queryString));

export const getOwnerEvents = (queryString?: string) => unwrap(getOwnerEventsAction(queryString));

export const getOwnerEventById = (id: string) => unwrap(getOwnerEventByIdAction(id));

export const updateActiveStatus = (id: string, isActive?: boolean) =>
  unwrap(updateActiveStatusAction(id, isActive));

export const updateEventStatus = (id: string, status: EventStatus) =>
  unwrap(updateEventStatusAction(id, status));

export const createEvent = (data: FormData) => unwrap(createEventAction(data));

export const updateEvent = (id: string, data: FormData) => unwrap(updateEventAction(id, data));
