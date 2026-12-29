import type { UserRole } from "@/types/auth.types";

export const Roles = {
  customer: "CUSTOMER",
  owner: "OWNER",
  admin: "ADMIN",
  staff: "STAFF",
} as const satisfies Record<string, UserRole>;

/** Default landing page for each role after login. */
export const ROLE_HOME: Record<UserRole, string> = {
  ADMIN: "/admin-dashboard",
  OWNER: "/owner-dashboard",
  CUSTOMER: "/customer-dashboard",
  STAFF: "/staff-dashboard",
};

export const isUserRole = (value: unknown): value is UserRole =>
  value === "ADMIN" || value === "OWNER" || value === "CUSTOMER" || value === "STAFF";
