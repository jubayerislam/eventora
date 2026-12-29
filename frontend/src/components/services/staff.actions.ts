"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import type { ApiResult } from "@/types/api.types";
import type { ICreatedStaff, ICreateStaff, IStaff, IStaffProfile } from "@/types/staff.types";

const enc = encodeURIComponent;

export async function getStaffListAction(): Promise<ApiResult<IStaff[]>> {
  return safeRequest(() => httpClient.get<IStaff[]>("/staff"), "Failed to load your staff");
}

export async function createStaffAction(payload: ICreateStaff): Promise<ApiResult<ICreatedStaff>> {
  return safeRequest(() => httpClient.post<ICreatedStaff>("/staff", payload), "Failed to add the staff member");
}

export async function updateStaffAction(id: string, payload: { is_active?: boolean; name?: string; phone_number?: string | null }): Promise<ApiResult<IStaff>> {
  return safeRequest(() => httpClient.patch<IStaff>(`/staff/${enc(id)}`, payload), "Failed to update the staff member");
}

export async function removeStaffAction(id: string): Promise<ApiResult<{ id: string }>> {
  return safeRequest(() => httpClient.delete<{ id: string }>(`/staff/${enc(id)}`), "Failed to remove the staff member");
}

export async function getMyStaffProfileAction(): Promise<ApiResult<IStaffProfile>> {
  return safeRequest(() => httpClient.get<IStaffProfile>("/staff/me"), "Failed to load your profile");
}
