import { sql } from "drizzle-orm";
import {
  type AnyPgColumn, boolean, check, date, doublePrecision, index, integer, jsonb, pgEnum, pgTable,
  primaryKey, text, timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import type { JamaatTimes, Slot } from "@/lib/times";
import type { MosqueChanges } from "@/lib/mosque-fields";

const at = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => at("created_at").notNull().defaultNow();

export const userRole = pgEnum("user_role", ["member", "moderator"]);
/** pending: not public yet. hidden: taken off the site by a moderator. */
export const mosqueStatus = pgEnum("mosque_status", ["pending", "published", "hidden"]);
export const verifiedVia = pgEnum("verified_via", ["claim", "invite"]);
export const reviewStatus = pgEnum("review_status", ["pending", "approved", "rejected", "closed"]);
export const suggestionKind = pgEnum("suggestion_kind", ["edit", "report"]);
export const timesSource = pgEnum("times_source", ["admin", "community"]);

// Row level security is on for every table, with no policies: hosts such as Supabase also offer tables over the web,
// and this keeps that door shut. The site connects as the tables' owner, which the rule does not bind.

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  phone: text("phone").unique(),
  email: text("email").unique(),
  passwordHash: text("password_hash").notNull(),
  role: userRole("role").notNull().default("member"),
  createdAt: createdAt(),
}, (t) => [check("users_contact", sql`${t.phone} is not null or ${t.email} is not null`)]).enableRLS();

export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: at("expires_at").notNull(),
  createdAt: createdAt(),
}, (t) => [index("sessions_user").on(t.userId)]).enableRLS();

export const passwordResets = pgTable("password_resets", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  expiresAt: at("expires_at").notNull(),
  usedAt: at("used_at"),
}).enableRLS();

export const mosques = pgTable("mosques", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  nameEn: text("name_en"),
  nameUr: text("name_ur"),
  address: text("address"),
  area: text("area"),
  town: text("town"),
  latitude: doublePrecision("latitude").notNull(),
  longitude: doublePrecision("longitude").notNull(),
  osmId: text("osm_id").unique(),
  /** Set on a listing that came from Google Maps, so they can all be found, or taken off, together. */
  googleId: text("google_id").unique(),
  /** From Google Maps, and neither a moderator nor a caretaker has looked at it. */
  unchecked: boolean("unchecked").notNull().default(false),
  status: mosqueStatus("status").notNull().default("published"),

  isVerified: boolean("is_verified").notNull().default(false),
  verifiedVia: verifiedVia("verified_via"),
  verifiedAt: at("verified_at"),
  vouchedBy: uuid("vouched_by").references((): AnyPgColumn => mosques.id, { onDelete: "set null" }),
  /** Set when the mosque that vouched for this one loses its own verification. */
  needsReview: boolean("needs_review").notNull().default(false),

  phone: text("phone"),
  website: text("website"),
  times: jsonb("times").$type<JamaatTimes>().notNull().default({}),
  timesSource: timesSource("times_source"),
  timesUpdatedAt: at("times_updated_at"),
  timesConfirmedAt: at("times_confirmed_at"),
  /** When each prayer's time was last set or confirmed, so changing one does not make the rest look fresh. */
  timesDates: jsonb("times_dates").$type<Partial<Record<Slot, string>>>().notNull().default({}),
  /** null means nobody has told us, which the site says plainly. Same for every facility below. */
  holdsJumuah: boolean("holds_jumuah"),
  womensSpace: boolean("womens_space"),
  womensNote: text("womens_note"),
  parking: boolean("parking"),
  wheelchair: boolean("wheelchair"),
  jumuahLanguage: text("jumuah_language"),
  notes: text("notes"),
  createdAt: createdAt(),
  updatedAt: at("updated_at").notNull().defaultNow(),
}, (t) => [
  index("mosques_status_town").on(t.status, t.town),
  index("mosques_vouched_by").on(t.vouchedBy),
  check("mosques_name", sql`${t.nameEn} is not null or ${t.nameUr} is not null`),
]).enableRLS();

/** Who runs which mosque. One caretaker per mosque in V1, which the unique index enforces. */
export const memberships = pgTable("memberships", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  mosqueId: uuid("mosque_id").notNull().references(() => mosques.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.mosqueId] }), uniqueIndex("memberships_one_per_mosque").on(t.mosqueId)]).enableRLS();

export const claims = pgTable("claims", {
  id: uuid("id").primaryKey().defaultRandom(),
  mosqueId: uuid("mosque_id").notNull().references(() => mosques.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  position: text("position").notNull(),
  contactPhone: text("contact_phone").notNull(),
  evidence: text("evidence").notNull(),
  status: reviewStatus("status").notNull().default("pending"),
  decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
  decidedAt: at("decided_at"),
  createdAt: createdAt(),
}, (t) => [
  index("claims_status").on(t.status, t.createdAt),
  uniqueIndex("claims_one_open").on(t.mosqueId, t.userId).where(sql`${t.status} = 'pending'`),
]).enableRLS();

export const invites = pgTable("invites", {
  id: uuid("id").primaryKey().defaultRandom(),
  tokenHash: text("token_hash").notNull().unique(),
  invitingMosqueId: uuid("inviting_mosque_id").notNull().references(() => mosques.id, { onDelete: "cascade" }),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  /** The listing being vouched for. Null when it is not in the directory yet; then newName is set. */
  targetMosqueId: uuid("target_mosque_id").references(() => mosques.id, { onDelete: "cascade" }),
  newName: text("new_name"),
  expiresAt: at("expires_at").notNull(),
  usedAt: at("used_at"),
  usedBy: uuid("used_by").references(() => users.id, { onDelete: "set null" }),
  revokedAt: at("revoked_at"),
  createdAt: createdAt(),
}, (t) => [
  index("invites_mosque").on(t.invitingMosqueId),
  check("invites_target", sql`(${t.targetMosqueId} is null) <> (${t.newName} is null)`),
]).enableRLS();

export const suggestions = pgTable("suggestions", {
  id: uuid("id").primaryKey().defaultRandom(),
  mosqueId: uuid("mosque_id").notNull().references(() => mosques.id, { onDelete: "cascade" }),
  kind: suggestionKind("kind").notNull(),
  reason: text("reason"),
  changes: jsonb("changes").$type<MosqueChanges>().notNull().default({}),
  note: text("note"),
  /** Name and location changes always go to a moderator, even on a claimed mosque. */
  moderatorOnly: boolean("moderator_only").notNull().default(false),
  status: reviewStatus("status").notNull().default("pending"),
  /** Who sent it. Empty for reports, which need no account, and for what Google Maps shows. */
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  senderHash: text("sender_hash"),
  decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
  decidedAt: at("decided_at"),
  createdAt: createdAt(),
}, (t) => [index("suggestions_open").on(t.status, t.mosqueId)]).enableRLS();

/** One "these times are right" per sender, per mosque, per day. */
export const confirmations = pgTable("confirmations", {
  mosqueId: uuid("mosque_id").notNull().references(() => mosques.id, { onDelete: "cascade" }),
  senderHash: text("sender_hash").notNull(),
  day: date("day").notNull(),
}, (t) => [primaryKey({ columns: [t.mosqueId, t.senderHash, t.day] })]).enableRLS();

/** Every change to a listing, so a moderator can see and undo what happened. */
export const history = pgTable("history", {
  id: uuid("id").primaryKey().defaultRandom(),
  mosqueId: uuid("mosque_id").notNull().references(() => mosques.id, { onDelete: "cascade" }),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  /** Whose correction it was, when somebody else approved it. */
  suggestedBy: uuid("suggested_by").references(() => users.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  before: jsonb("before").$type<Record<string, unknown>>().notNull().default({}),
  after: jsonb("after").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
}, (t) => [index("history_mosque").on(t.mosqueId, t.createdAt)]).enableRLS();

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: at("reset_at").notNull(),
}).enableRLS();

export const settings = pgTable("settings", { key: text("key").primaryKey(), value: text("value").notNull() }).enableRLS();

/** Every place on Google Maps the monthly check has looked at, mosque or not, so that each is weighed only once. */
export const googlePlaces = pgTable("google_places", {
  googleId: text("google_id").primaryKey(),
  latitude: doublePrecision("latitude").notNull(),
  longitude: doublePrecision("longitude").notNull(),
  firstSeen: at("first_seen").notNull().defaultNow(),
}).enableRLS();
/** One row for each part of Karachi in each monthly check. */
export const googleChecks = pgTable("google_checks", {
  runId: text("run_id").primaryKey(),
  area: text("area").notNull(),
  places: integer("places").notNull(),
  added: integer("added").notNull(),
  moved: integer("moved").notNull(),
  createdAt: createdAt(),
}).enableRLS();

export type Mosque = typeof mosques.$inferSelect;
export type User = typeof users.$inferSelect;
