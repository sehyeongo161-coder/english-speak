import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

// Kept for backwards-compatible migrations from the first ChatGPT-login
// version. New PIN accounts write to userProgress below.
export const wordProgress = sqliteTable(
  "word_progress",
  {
    userEmail: text("user_email").notNull(),
    day: integer("day").notNull(),
    wordId: text("word_id").notNull(),
    status: text("status", { enum: ["again", "hard", "known"] }).notNull(),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    primaryKey({ columns: [table.userEmail, table.wordId] }),
    index("word_progress_user_day_idx").on(table.userEmail, table.day),
  ],
);

export const appUsers = sqliteTable(
  "app_users",
  {
    id: text("id").primaryKey(),
    username: text("username").notNull(),
    usernameKey: text("username_key").notNull(),
    pinHash: text("pin_hash").notNull(),
    pinSalt: text("pin_salt").notNull(),
    failedAttempts: integer("failed_attempts").notNull().default(0),
    lockedUntil: text("locked_until"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    uniqueIndex("app_users_username_key_idx").on(table.usernameKey),
  ],
);

export const userSessions = sqliteTable(
  "user_sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: text("user_id").notNull(),
    expiresAt: text("expires_at").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [index("user_sessions_user_idx").on(table.userId)],
);

export const userProgress = sqliteTable(
  "user_progress",
  {
    userId: text("user_id").notNull(),
    day: integer("day").notNull(),
    wordId: text("word_id").notNull(),
    status: text("status", { enum: ["again", "hard", "known"] }).notNull(),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.wordId] }),
    index("user_progress_user_day_idx").on(table.userId, table.day),
  ],
);
