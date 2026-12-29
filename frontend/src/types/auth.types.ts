/** STAFF (C5): an owner's staff member / guide — check-in only */
export type UserRole = "CUSTOMER" | "ADMIN" | "OWNER" | "STAFF";
export type UserStatus = "ACTIVE" | "DELETED" | "BLOCKED";

export interface VerifyUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  createdAt: string;
  updatedAt: string;
  role: string;
  status: string;
  needPasswordChange: boolean;
  isDeleted: boolean;
  deletedAt: string | null;
}

/**
 * Raw login/register response from the API. Token fields are optional: the
 * server sets them as cookies and may stop echoing them in the JSON body.
 */
export interface ILoginApiResponse {
  token?: string;
  accessToken?: string;
  refreshToken?: string;
  user: VerifyUser;
}

/** What the login server action returns to the browser (never any tokens). */
export interface ILoginResponse {
  user: ICurrentUser;
}

export interface IRegisterResponse {
  user: VerifyUser;
  requiresEmailVerification?: boolean;
}

// * -------- OTP verification -------- *//
export interface IVerifyOtpResponse {
  user: VerifyUser | ICurrentUser;
  /** True when the API also signed the user in (session cookies were stored). */
  signedIn: boolean;
}

// * -------- Change password -------- *//
export interface IChangePasswordResponse {
  user?: VerifyUser;
  /** True when the server did not return a new session (user must sign in again). */
  reauthRequired?: boolean;
}

// * -------- Forgot / reset password -------- *//
export interface IForgotPasswordResponse {
  status?: boolean;
}

export interface IResetPasswordResponse {
  status?: boolean;
}

// * -------- JWT / current user -------- *//
export interface DecodedToken {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
  isDeleted: boolean;
  iat: number;
  exp: number;
}

/** Minimal, non-sensitive user info safe to expose to client components. */
export interface ICurrentUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  image: string | null;
}
