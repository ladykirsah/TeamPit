import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

/**
 * Tests only: a real SQLite built from every migration in apply order, foreign keys on as in D1,
 * and the slice of D1 the Worker uses (prepare → bind → all/first/run, plus an atomic batch).
 * Several older test files carry their own copy of these two; new tests use this one.
 */

const migrationsDir = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../../packages/db/migrations",
);

export function migratedDb(): DatabaseSync {
  const raw = new DatabaseSync(":memory:");
  for (const f of readdirSync(migrationsDir)
    .filter((n) => n.endsWith(".sql"))
    .sort()) {
    raw.exec(readFileSync(join(migrationsDir, f), "utf8"));
  }
  raw.exec("PRAGMA foreign_keys = ON");
  return raw;
}

/** D1 refuses a statement with more than 100 bound values; plain SQLite does not. */
const D1_MAX_BINDS = 100;

export function asD1(raw: DatabaseSync): D1Database {
  const make = (sql: string) => {
    let binds: unknown[] = [];
    const stmt = {
      bind(...args: unknown[]) {
        if (args.length > D1_MAX_BINDS) {
          throw new Error("D1_ERROR: too many SQL variables: SQLITE_ERROR");
        }
        binds = args;
        return stmt;
      },
      async all<T = unknown>(): Promise<{ results: T[] }> {
        return { results: raw.prepare(sql).all(...(binds as never[])) as T[] };
      },
      async first<T = unknown>(): Promise<T | null> {
        return (raw.prepare(sql).get(...(binds as never[])) as T | undefined) ?? null;
      },
      async run() {
        return stmt.__exec();
      },
      /** D1 answers with the row count under `meta`; SQLite's own figure stays beside it. */
      __exec() {
        const done = raw.prepare(sql).run(...(binds as never[]));
        return { ...done, meta: { changes: Number(done.changes) } };
      },
    };
    return stmt;
  };
  return {
    prepare: (sql: string) => make(sql),
    async batch(stmts: { __exec: () => unknown }[]) {
      raw.exec("BEGIN");
      try {
        const out = stmts.map((s) => s.__exec());
        raw.exec("COMMIT");
        return out;
      } catch (err) {
        raw.exec("ROLLBACK");
        throw err;
      }
    },
  } as unknown as D1Database;
}

/** Tests only: the slice of an R2 bucket the Worker uses, kept in memory. */
export function memoryBucket() {
  type Kept = {
    bytes: Uint8Array;
    contentType: string;
    uploaded?: Date;
    customMetadata?: Record<string, string>;
  };
  const objects = new Map<string, Kept>();
  const bucket = {
    async put(
      key: string,
      value: ArrayBuffer,
      opts?: {
        httpMetadata?: { contentType?: string };
        customMetadata?: Record<string, string>;
      },
    ) {
      objects.set(key, {
        bytes: new Uint8Array(value),
        contentType: opts?.httpMetadata?.contentType ?? "application/octet-stream",
        uploaded: new Date(),
        ...(opts?.customMetadata ? { customMetadata: opts.customMetadata } : {}),
      });
    },
    async get(key: string) {
      const o = objects.get(key);
      if (!o) return null;
      return {
        body: o.bytes,
        httpMetadata: { contentType: o.contentType },
        customMetadata: o.customMetadata,
        uploaded: o.uploaded ?? new Date(),
        arrayBuffer: async () => o.bytes.buffer,
      };
    },
    async delete(keys: string | string[]) {
      for (const key of [keys].flat()) objects.delete(key);
    },
    async list({ prefix = "" }: { prefix?: string } = {}) {
      const found = [...objects].filter(([key]) => key.startsWith(prefix));
      return {
        objects: found.map(([key, o]) => ({ key, uploaded: o.uploaded ?? new Date() })),
        truncated: false,
      };
    },
  };
  return { objects, bucket: bucket as unknown as R2Bucket };
}

/** Tests only: the slice of a KV namespace the Worker uses, kept in memory. */
export function memoryKv(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  const kv = {
    async get(key: string) {
      return store.get(key) ?? null;
    },
    async put(key: string, value: string) {
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
  };
  return { store, kv: kv as unknown as KVNamespace };
}
