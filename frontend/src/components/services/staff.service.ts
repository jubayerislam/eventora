/** C5 staff API for React Query — throws client-side with the backend message. */
import { unwrap } from "@/lib/api/unwrap";
import type { ICreateStaff } from "@/types/staff.types";
import { createStaffAction, getMyStaffProfileAction, getStaffListAction, removeStaffAction, updateStaffAction } from "./staff.actions";

export const getStaffList = () => unwrap(getStaffListAction());
export const createStaff = (payload: ICreateStaff) => unwrap(createStaffAction(payload));
export const updateStaff = (id: string, payload: { is_active?: boolean; name?: string; phone_number?: string | null }) =>
  unwrap(updateStaffAction(id, payload));
export const removeStaff = (id: string) => unwrap(removeStaffAction(id));
export const getMyStaffProfile = () => unwrap(getMyStaffProfileAction());
