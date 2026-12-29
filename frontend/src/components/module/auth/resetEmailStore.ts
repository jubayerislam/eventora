/**
 * Keeps the email between "forgot password" and "reset password" in
 * sessionStorage instead of the URL (URLs end up in history, logs and
 * Referer headers).
 */
const KEY = "eventora:reset-email";

export const saveResetEmail = (email: string) => {
  try {
    sessionStorage.setItem(KEY, email);
  } catch {
    // storage unavailable (private mode) — user will type the email again
  }
};

export const readResetEmail = (): string => {
  try {
    return sessionStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
};

export const clearResetEmail = () => {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // ignore
  }
};
