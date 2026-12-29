/**
 * Owner API for React Query (throws client-side with the backend message).
 * Raw, non-throwing versions live in "./owner.actions".
 */
import { unwrap } from "@/lib/api/unwrap";
import {
  createOwnerAction,
  getMyOwnerProfileAction,
  getOwnerByIdAction,
  getOwnersAction,
  updateOwnerApprovalStatusAction,
  updateOwnerProfileAction,
} from "./owner.actions";

export const getOwners = (queryString?: string) => unwrap(getOwnersAction(queryString));

export const getOwnerById = (id: string) => unwrap(getOwnerByIdAction(id));

export const updateOwnerApprovalStatus = (id: string, isApproved?: boolean) =>
  unwrap(updateOwnerApprovalStatusAction(id, isApproved));

export const getMyProfileOwner = () => unwrap(getMyOwnerProfileAction());

export const createOwner = (formData: FormData) => unwrap(createOwnerAction(formData));

export const updateOwnerProfile = (formData: FormData) => unwrap(updateOwnerProfileAction(formData));
