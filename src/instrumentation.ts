/** Runs once when the server starts, so a missing setting stops the deploy instead of the first visitor. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production" || process.env.ALLOW_EMBEDDED_DB === "1") return;
  const { appSecret, databaseUrl } = await import("./db/settings");
  const wrong = [
    !databaseUrl() && "DATABASE_URL is not set",
    !appSecret() && "APP_SECRET must be a random text of at least 24 characters",
    (!process.env.NEXT_PUBLIC_SITE_URL || /\/\/(localhost|127\.|\[::1\])/.test(process.env.NEXT_PUBLIC_SITE_URL)) && "NEXT_PUBLIC_SITE_URL must be the public address, set before building",
  ].filter(Boolean);
  if (wrong.length) throw new Error(`The site cannot start: ${wrong.join("; ")}. See README.md.`);
}
