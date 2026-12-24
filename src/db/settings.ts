import { createHash } from "node:crypto";

/** Supabase signs its own certificates. This is its public "Root 2021 CA", valid to April 2031. */
const SUPABASE_CA = `-----BEGIN CERTIFICATE-----
MIIDxDCCAqygAwIBAgIUbLxMod62P2ktCiAkxnKJwtE9VPYwDQYJKoZIhvcNAQEL
BQAwazELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5l
dyBDYXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJh
c2UgUm9vdCAyMDIxIENBMB4XDTIxMDQyODEwNTY1M1oXDTMxMDQyNjEwNTY1M1ow
azELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5ldyBD
YXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJhc2Ug
Um9vdCAyMDIxIENBMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAqQXW
QyHOB+qR2GJobCq/CBmQ40G0oDmCC3mzVnn8sv4XNeWtE5XcEL0uVih7Jo4Dkx1Q
DmGHBH1zDfgs2qXiLb6xpw/CKQPypZW1JssOTMIfQppNQ87K75Ya0p25Y3ePS2t2
GtvHxNjUV6kjOZjEn2yWEcBdpOVCUYBVFBNMB4YBHkNRDa/+S4uywAoaTWnCJLUi
cvTlHmMw6xSQQn1UfRQHk50DMCEJ7Cy1RxrZJrkXXRP3LqQL2ijJ6F4yMfh+Gyb4
O4XajoVj/+R4GwywKYrrS8PrSNtwxr5StlQO8zIQUSMiq26wM8mgELFlS/32Uclt
NaQ1xBRizkzpZct9DwIDAQABo2AwXjALBgNVHQ8EBAMCAQYwHQYDVR0OBBYEFKjX
uXY32CztkhImng4yJNUtaUYsMB8GA1UdIwQYMBaAFKjXuXY32CztkhImng4yJNUt
aUYsMA8GA1UdEwEB/wQFMAMBAf8wDQYJKoZIhvcNAQELBQADggEBAB8spzNn+4VU
tVxbdMaX+39Z50sc7uATmus16jmmHjhIHz+l/9GlJ5KqAMOx26mPZgfzG7oneL2b
VW+WgYUkTT3XEPFWnTp2RJwQao8/tYPXWEJDc0WVQHrpmnWOFKU/d3MqBgBm5y+6
jB81TU/RG2rVerPDWP+1MMcNNy0491CTL5XQZ7JfDJJ9CCmXSdtTl4uUQnSuv/Qx
Cea13BX2ZgJc7Au30vihLhub52De4P/4gonKsNHYdbWjg7OWKwNv/zitGDVDB9Y2
CMTyZKG3XEu5Ghl1LEnI3QmEKsqaCLv12BnVjbkSeZsMnevJPs1Ye6TjjJwdik5P
o/bKiIz+Fq8=
-----END CERTIFICATE-----
`;
type Env = Record<string, string | undefined>;

/** The database's address. Hosts that connect Supabase for you call it POSTGRES_URL. */
export const databaseUrl = (env: Env = process.env) => env.DATABASE_URL || env.POSTGRES_URL || undefined;

/** How to connect: address, trusted certificate and number of connections. */
export function databaseOptions(url: string, env: Env = process.env) {
  const u = new URL(url);
  const supabase = /\.supabase\.(co|com)$/.test(u.hostname);
  // Some hosts store the certificate on one line.
  const ca = env.DATABASE_CA?.replaceAll("\\n", "\n") || (supabase ? SUPABASE_CA : undefined);
  if (supabase) for (const p of ["sslmode", "supa", "pgbouncer"]) u.searchParams.delete(p); // "sslmode" would override the certificate.
  return {
    connectionString: supabase ? u.toString() : url,
    // Vercel runs many small copies of the site, which share the database's limit.
    max: Number(env.DATABASE_POOL || (env.VERCEL ? 3 : 10)),
    idleTimeoutMillis: env.VERCEL ? 5_000 : 10_000,
    connectionTimeoutMillis: 10_000,
    ssl: ca ? { ca } : env.DATABASE_SSL === "require" ? { rejectUnauthorized: env.DATABASE_SSL_NO_VERIFY !== "1" } : undefined,
  };
}

/** Keys the hashes used to limit repeated tries. Without APP_SECRET it comes from the database address, which holds a password. */
export function appSecret(env: Env = process.env) {
  if ((env.APP_SECRET ?? "").length >= 24) return env.APP_SECRET;
  const url = databaseUrl(env);
  return url && new URL(url).password.length >= 12 ? createHash("sha256").update(`app-secret:${url}`).digest("hex") : undefined;
}
