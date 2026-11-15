import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { gameSessionsTable, userProfilesTable } from "./community";

export type LocalScorekeeperMode = {
  id: string;
  name: string;
  strategy: "points" | "winner" | "target" | "rounds";
  direction?: "highest" | "lowest";
  targetScore?: number;
};

export const gameNightsTable = pgTable("game_nights", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 80 }).notNull(),
  joinCode: varchar("join_code", { length: 4 }).notNull(),
  hostUserId: text("host_user_id").notNull().references(() => userProfilesTable.userId, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  uniqueIndex("game_nights_join_code_unique").on(table.joinCode),
  index("game_nights_host_idx").on(table.hostUserId),
  check("game_nights_join_code_format", sql`${table.joinCode} ~ '^[A-Z]{4}$'`),
]);

export const gnMembersTable = pgTable("gn_members", {
  gameNightId: uuid("game_night_id").notNull().references(() => gameNightsTable.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => userProfilesTable.userId, { onDelete: "cascade" }),
  role: varchar("role", { length: 16 }).notNull().default("member"),
  joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.gameNightId, table.userId], name: "gn_members_pk" }),
  index("gn_members_user_idx").on(table.userId),
  check("gn_members_role_check", sql`${table.role} in ('host', 'member')`),
]);

export const activeGameNightTable = pgTable("active_game_nights", {
  userId: text("user_id").primaryKey().references(() => userProfilesTable.userId, { onDelete: "cascade" }),
  gameNightId: uuid("game_night_id").notNull().references(() => gameNightsTable.id, { onDelete: "cascade" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  index("active_game_nights_night_idx").on(table.gameNightId),
]);

export const gameNightEventsTable = pgTable("game_night_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  gameNightId: uuid("game_night_id").notNull().references(() => gameNightsTable.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 120 }),
  playedAt: timestamp("played_at", { withTimezone: true }).notNull().defaultNow(),
  note: text("note"),
  createdByUserId: text("created_by_user_id").notNull().references(() => userProfilesTable.userId, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("game_night_events_night_date_idx").on(table.gameNightId, table.playedAt),
]);

export const familyHouseRulesTable = pgTable("family_house_rules", {
  id: uuid("id").primaryKey().defaultRandom(),
  gameNightId: uuid("game_night_id").notNull().references(() => gameNightsTable.id, { onDelete: "cascade" }),
  gameSlug: varchar("game_slug", { length: 160 }).notNull(),
  rules: text("rules").notNull(),
  updatedByUserId: text("updated_by_user_id").notNull().references(() => userProfilesTable.userId, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  uniqueIndex("family_house_rules_night_game_unique").on(table.gameNightId, table.gameSlug),
]);

export const localGamesTable = pgTable("local_games", {
  id: uuid("id").primaryKey().defaultRandom(),
  gameNightId: uuid("game_night_id").notNull().references(() => gameNightsTable.id, { onDelete: "cascade" }),
  slug: varchar("slug", { length: 160 }).notNull(),
  title: varchar("title", { length: 120 }).notNull(),
  description: text("description").notNull().default(""),
  players: varchar("players", { length: 80 }).notNull().default(""),
  duration: varchar("duration", { length: 80 }).notNull().default(""),
  rules: jsonb("rules").$type<string[]>().notNull().default([]),
  scorekeeperModes: jsonb("scorekeeper_modes").$type<LocalScorekeeperMode[]>().notNull(),
  createdByUserId: text("created_by_user_id").notNull().references(() => userProfilesTable.userId, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  uniqueIndex("local_games_night_slug_unique").on(table.gameNightId, table.slug),
  index("local_games_night_title_idx").on(table.gameNightId, table.title),
]);

export const gameVariationsTable = pgTable("game_variations", {
  id: uuid("id").primaryKey().defaultRandom(),
  gameNightId: uuid("game_night_id").references(() => gameNightsTable.id, { onDelete: "cascade" }),
  gameSlug: varchar("game_slug", { length: 160 }),
  localGameId: uuid("local_game_id").references(() => localGamesTable.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 80 }).notNull(),
  createdByUserId: text("created_by_user_id").notNull().references(() => userProfilesTable.userId, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("game_variations_global_unique").on(table.gameSlug, table.name)
    .where(sql`${table.gameNightId} is null and ${table.localGameId} is null`),
  uniqueIndex("game_variations_night_unique").on(table.gameNightId, table.gameSlug, table.name)
    .where(sql`${table.gameNightId} is not null and ${table.localGameId} is null`),
  uniqueIndex("game_variations_local_unique").on(table.localGameId, table.name)
    .where(sql`${table.localGameId} is not null`),
  index("game_variations_game_idx").on(table.gameSlug),
  index("game_variations_night_idx").on(table.gameNightId),
  check(
    "game_variations_target_check",
    sql`(${table.gameSlug} is not null and ${table.localGameId} is null and ${table.gameNightId} is null) or (${table.gameSlug} is not null and ${table.localGameId} is null and ${table.gameNightId} is not null) or (${table.gameSlug} is null and ${table.localGameId} is not null and ${table.gameNightId} is not null)`,
  ),
]);

export const gnInventoryItemsTable = pgTable("gn_inventory_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  gameNightId: uuid("game_night_id").notNull().references(() => gameNightsTable.id, { onDelete: "cascade" }),
  gameSlug: varchar("game_slug", { length: 160 }).notNull(),
  catalogItemId: varchar("catalog_item_id", { length: 200 }).notNull(),
  isOwned: boolean("is_owned").notNull().default(true),
  quantity: integer("quantity").notNull().default(1),
  updatedByUserId: text("updated_by_user_id").notNull().references(() => userProfilesTable.userId, { onDelete: "restrict" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  uniqueIndex("gn_inventory_item_unique").on(table.gameNightId, table.gameSlug, table.catalogItemId),
  check("gn_inventory_quantity_check", sql`${table.quantity} >= 0`),
]);

export const gameLogContextTable = pgTable("game_log_context", {
  gameSessionId: uuid("game_session_id").primaryKey().references(() => gameSessionsTable.id, { onDelete: "cascade" }),
  gameNightId: uuid("game_night_id").notNull().references(() => gameNightsTable.id, { onDelete: "cascade" }),
  gameNightEventId: uuid("game_night_event_id").references(() => gameNightEventsTable.id, { onDelete: "set null" }),
  localGameId: uuid("local_game_id").references(() => localGamesTable.id, { onDelete: "set null" }),
  variationId: uuid("variation_id").references(() => gameVariationsTable.id, { onDelete: "set null" }),
  playedAt: timestamp("played_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("game_log_context_night_played_idx").on(table.gameNightId, table.playedAt),
]);

export const insertGameNightSchema = createInsertSchema(gameNightsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertGameNight = z.infer<typeof insertGameNightSchema>;
export type GameNightRow = typeof gameNightsTable.$inferSelect;
export type GNMemberRow = typeof gnMembersTable.$inferSelect;
export type ActiveGameNightRow = typeof activeGameNightTable.$inferSelect;
export type FamilyHouseRuleRow = typeof familyHouseRulesTable.$inferSelect;
export type LocalGameRow = typeof localGamesTable.$inferSelect;
export type GameVariationRow = typeof gameVariationsTable.$inferSelect;
export type GameNightEventRow = typeof gameNightEventsTable.$inferSelect;
export type GNInventoryItemRow = typeof gnInventoryItemsTable.$inferSelect;
export type GameLogContextRow = typeof gameLogContextTable.$inferSelect;
