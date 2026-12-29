/**
 * Centralised, fail-fast access to environment variables.
 *
 * Server-only values (e.g. JWT_ACCESS_SECRET) must never be read in
 * client components — they are not prefixed with NEXT_PUBLIC_ and will be
 * `undefined` in the browser.
 */

export class MissingEnvError extends Error {
  constructor(name: string, hint: string) {
    super(
      `[Eventora] Missing required environment variable "${name}". ${hint} ` +
        `See frontend/.env.example.`,
    );
    this.name = "MissingEnvError";
  }
}

export const getApiBaseUrl = (): string => {
  const value = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!value) {
    throw new MissingEnvError(
      "NEXT_PUBLIC_API_BASE_URL",
      "Set it to the API base URL, e.g. http://localhost:5000/api/v1.",
    );
  }
  return value.replace(/\/+$/, "");
};

/** Origin of the API server (used for Better Auth endpoints under /api/auth). */
export const getApiOrigin = (): string => new URL(getApiBaseUrl()).origin;

export const getJwtAccessSecret = (): string => {
  const value = process.env.JWT_ACCESS_SECRET;
  if (!value) {
    throw new MissingEnvError(
      "JWT_ACCESS_SECRET",
      "It must be identical to the server's ACCESS_TOKEN_SECRET.",
    );
  }
  return value;
};

/** Returns the list of required variables that are missing (used at startup). */
export const getMissingRequiredEnv = (): string[] => {
  const required = ["NEXT_PUBLIC_API_BASE_URL", "JWT_ACCESS_SECRET"] as const;
  return required.filter((name) => !process.env[name]);
};


