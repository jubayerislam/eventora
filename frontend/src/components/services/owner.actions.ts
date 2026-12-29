"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import type { ApiResult } from "@/types/api.types";
import type { IOwner, IOwnersListData } from "@/types/account.types";

export async function getOwnersAction(queryString?: string): Promise<ApiResult<IOwnersListData>> {
  return safeRequest(
    () => httpClient.get<IOwnersListData>(queryString ? `/owner?${queryString}` : "/owner"),
    "Failed to load owners",
  );
}

export async function getOwnerByIdAction(id: string): Promise<ApiResult<IOwner>> {
  if (!id) return { success: false, message: "Owner id is required", statusCode: 404 };
  return safeRequest(
    () => httpClient.get<IOwner>(`/owner/${encodeURIComponent(id)}`),
    "Failed to load owner details",
  );
}

/**
 * Set an owner's approval. Pass `isApproved` explicitly; when omitted (legacy
 * callers) the current value is fetched and toggled.
 */
export async function updateOwnerApprovalStatusAction(
  id: string,
  isApproved?: boolean,
): Promise<ApiResult<IOwner>> {
  let next = isApproved;
  if (typeof next !== "boolean") {
    const current = await getOwnerByIdAction(id);
    if (!current.success) return current;
    next = !current.data.isApproved;
  }
  const value = next;
  return safeRequest(
    () => httpClient.patch<IOwner>(`/owner/approval/${encodeURIComponent(id)}`, { isApproved: value }),
    "Failed to update owner approval status",
  );
}

export async function getMyOwnerProfileAction(): Promise<ApiResult<IOwner>> {
  return safeRequest(() => httpClient.get<IOwner>("/owner/profile"), "Failed to load profile");
}

export async function createOwnerAction(formData: FormData): Promise<ApiResult<IOwner>> {
  return safeRequest(
    () =>
      httpClient.post<IOwner>("/user/create-owner", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      }),
    "Failed to create owner",
  );
}

export async function updateOwnerProfileAction(formData: FormData): Promise<ApiResult<IOwner>> {
  return safeRequest(
    () =>
      httpClient.patch<IOwner>("/owner/profile", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      }),
    "Failed to update profile",
  );
}
