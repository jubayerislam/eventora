import "server-only";

import { cookies } from "next/headers";
import { authCookieOptions } from "@/lib/auth/authCookies";

export { authCookieOptions };

export const setCookie = async (name: string, value: string, maxAgeInSeconds: number) => {
  const cookieStore = await cookies();
  cookieStore.set(name, value, authCookieOptions(maxAgeInSeconds));
};

export const getCookie = async (name: string) => {
  const cookieStore = await cookies();
  return cookieStore.get(name)?.value;
};

export const deleteCookie = async (name: string) => {
  const cookieStore = await cookies();
  cookieStore.delete(name);
};
