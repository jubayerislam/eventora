"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import type { ApiResult } from "@/types/api.types";
import type { IAdmin, ICustomer } from "@/types/account.types";

export async function getCustomerProfileAction(): Promise<ApiResult<ICustomer>> {
  return safeRequest(() => httpClient.get<ICustomer>("/customer/profile"), "Failed to load profile");
}

export async function updateCustomerProfileAction(formData: FormData): Promise<ApiResult<ICustomer>> {
  return safeRequest(
    () =>
      httpClient.patch<ICustomer>("/customer/profile", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      }),
    "Failed to update profile",
  );
}

export async function getAdminProfileAction(): Promise<ApiResult<IAdmin>> {
  return safeRequest(() => httpClient.get<IAdmin>("/admin/profile"), "Failed to load profile");
}

export async function updateAdminProfileAction(formData: FormData): Promise<ApiResult<IAdmin>> {
  return safeRequest(
    () =>
      httpClient.patch<IAdmin>("/admin/profile", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      }),
    "Failed to update profile",
  );
}
