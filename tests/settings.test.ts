import { X509Certificate } from "node:crypto";
import { describe, expect, it } from "vitest";
import { appSecret, databaseOptions, databaseUrl } from "@/db/settings";

const HOSTED = "postgres://postgres.abc:a-long-test-password@aws-1-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require&supa=base-pooler.x";
describe("settings", () => {
  it("takes the address a host sets, unless there is one of our own", () => {
    expect(databaseUrl({ POSTGRES_URL: "a" })).toBe("a");
    expect(databaseUrl({ POSTGRES_URL: "a", DATABASE_URL: "b" })).toBe("b");
    expect(databaseUrl({ DATABASE_URL: "" })).toBeUndefined();
  });
  it("checks Supabase's certificate instead of skipping the check", () => {
    const o = databaseOptions(HOSTED, { VERCEL: "1" });
    expect(o.connectionString).toBe(HOSTED.split("?")[0]);
    const ca = new X509Certificate((o.ssl as { ca: string }).ca);
    expect(ca.subject).toContain("Supabase Root 2021 CA");
    expect(ca.verify(ca.publicKey)).toBe(true);
    expect(o.max).toBe(3);
  });
  it("leaves other databases alone", () => {
    const url = "postgres://u:p@localhost:5432/x?sslmode=disable";
    expect(databaseOptions(url, {})).toMatchObject({ connectionString: url, ssl: undefined, max: 10 });
    expect(databaseOptions("postgres://u:p@supabase.com.evil.example/x", {}).ssl).toBeUndefined();
  });
  it("finds a secret without anyone typing one, but never a weak one", () => {
    expect(appSecret({ APP_SECRET: "x".repeat(24) })).toBe("x".repeat(24));
    expect(appSecret({ POSTGRES_URL: HOSTED })).toMatch(/^[0-9a-f]{64}$/);
    expect(appSecret({ POSTGRES_URL: "postgres://u:p@h/x" })).toBeUndefined();
    expect(appSecret({})).toBeUndefined();
  });
});
