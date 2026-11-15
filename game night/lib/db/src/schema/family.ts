import { index, pgTable, text, timestamp, uuid, boolean, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { userProfilesTable } from "./community";
import { gameNightsTable } from "./game-night";

export const familyMembersTable = pgTable("family_members", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerUserId: text("owner_user_id").notNull().references(() => userProfilesTable.userId, { onDelete: "cascade" }),
  gameNightId: uuid("game_night_id").references(() => gameNightsTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  avatar: varchar("avatar", { length: 120 }),
  color: varchar("color", { length: 7 }),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  index("family_members_owner_idx").on(table.ownerUserId),
  index("family_members_night_idx").on(table.gameNightId),
]);

export const insertFamilyMemberSchema = createInsertSchema(familyMembersTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertFamilyMember = z.infer<typeof insertFamilyMemberSchema>;
export type FamilyMemberRow = typeof familyMembersTable.$inferSelect;