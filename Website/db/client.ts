import type { DatabaseSync as DatabaseSyncType, SQLInputValue } from "node:sqlite";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { DatabaseLike, Prepared } from "../src/shared/types";

const require = createRequire(import.meta.url);
const { DatabaseSync } = require("node:sqlite") as typeof import("node:sqlite");

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_DB_PATH = resolve(__dirname, "..", "musafir_cafe.db");
const SCHEMA_PATH = resolve(__dirname, "schema.sql");

let singletonDb: DatabaseSyncType | null = null;

/**
 * Open (or return the cached) node:sqlite DatabaseSync connection and ensure
 * the unified schema is applied idempotently.
 */
export function getSqlite(dbPath?: string): DatabaseSyncType {
  const target = dbPath
    ? resolve(dbPath)
    : process.env.DB_PATH
      ? resolve(process.env.DB_PATH)
      : DEFAULT_DB_PATH;

  if (singletonDb && !dbPath) {
    return singletonDb;
  }

  if (target !== ":memory:") {
    mkdirSync(dirname(target), { recursive: true });
  }

  const db = new DatabaseSync(target);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");

  const schemaSql = readFileSync(SCHEMA_PATH, "utf8");
  db.exec(schemaSql);

  if (!dbPath) {
    singletonDb = db;
  }
  return db;
}

/**
 * Wrap a node:sqlite DatabaseSync instance in the async DatabaseLike interface
 * expected by the AI chatbot retrieval, validation, and admin modules.
 */
export function wrapSqlite(db: DatabaseSyncType): DatabaseLike {
  return {
    prepare(sql: string): Prepared {
      const stmt = db.prepare(sql);
      let boundValues: SQLInputValue[] = [];

      const wrapper: Prepared = {
        bind(...values: unknown[]): Prepared {
          boundValues = values as SQLInputValue[];
          return wrapper;
        },
        async run(): Promise<unknown> {
          return stmt.run(...boundValues);
        },
        async first(): Promise<unknown> {
          const row = stmt.get(...boundValues);
          return row ?? null;
        },
        async all(): Promise<unknown[]> {
          return stmt.all(...boundValues) as unknown[];
        },
      };
      return wrapper;
    },
  };
}

export function getDatabaseLike(dbPath?: string): DatabaseLike {
  return wrapSqlite(getSqlite(dbPath));
}
