/**
 * Admin / customer profile API (throws client-side with the backend message).
 * Raw, non-throwing versions live in "./user.actions".
 */
import { unwrap } from "@/lib/api/unwrap";
import {
  getAdminProfileAction,
  getCustomerProfileAction,
  updateAdminProfileAction,
  updateCustomerProfileAction,
} from "./user.actions";

export const getCustomerProfile = () => unwrap(getCustomerProfileAction());

export const updateCustomerProfile = (formData: FormData) => unwrap(updateCustomerProfileAction(formData));

export const getAdminProfile = () => unwrap(getAdminProfileAction());

export const updateAdminProfile = (formData: FormData) => unwrap(updateAdminProfileAction(formData));
