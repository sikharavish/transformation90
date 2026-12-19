import { sqliteTable, text } from "drizzle-orm/sqlite-core";
export const trackers = sqliteTable("trackers", {
  userId: text("user_id").primaryKey(),
  data: text("data").notNull(),
  updatedAt: text("updated_at").notNull(),
});
