/**
 * Runs once when the Next.js server starts. Used to fail fast with a clear
 * message when required environment variables are missing, instead of the
 * app silently redirecting every login back to /login.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { getMissingRequiredEnv } = await import("./lib/env");
  const missing = getMissingRequiredEnv();
  if (missing.length === 0) return;

  const message =
    `[Eventora] Missing required environment variables: ${missing.join(", ")}. ` +
    `Copy .env.example to .env.local and fill them in. ` +
    `JWT_ACCESS_SECRET must equal the server's ACCESS_TOKEN_SECRET.`;

  if (process.env.NEXT_PHASE === "phase-production-build") {
    console.warn(message);
    return;
  }

  throw new Error(message);
}
