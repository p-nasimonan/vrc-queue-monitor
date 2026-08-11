import { sql } from "./db/index";

type ColumnMigration = [table: string, column: string, ddl: string];

const COLUMN_MIGRATIONS: ColumnMigration[] = [
  ["instances", "world_thumbnail_url", "ALTER TABLE instances ADD COLUMN world_thumbnail_url TEXT"],
  ["instances", "world_image_url",     "ALTER TABLE instances ADD COLUMN world_image_url TEXT"],
  ["instances", "instance_type",       "ALTER TABLE instances ADD COLUMN instance_type TEXT"],
  ["instances", "region",              "ALTER TABLE instances ADD COLUMN region TEXT"],
  ["instances", "display_name",        "ALTER TABLE instances ADD COLUMN display_name TEXT"],
  ["metrics",   "pc_users",            "ALTER TABLE metrics ADD COLUMN pc_users SMALLINT NOT NULL DEFAULT 0"],
  ["metrics",   "n_users",             "ALTER TABLE metrics ADD COLUMN n_users SMALLINT NOT NULL DEFAULT 0"],
  ["metrics",   "queue_enabled",       "ALTER TABLE metrics ADD COLUMN queue_enabled BOOLEAN NOT NULL DEFAULT FALSE"],
];

export async function runMigrations(): Promise<void> {
  await sql.begin(async (tx) => {
    // Set timeouts within the transaction (matching Python behavior)
    await tx`SET LOCAL lock_timeout = '3s'`;
    await tx`SET LOCAL statement_timeout = '10s'`;

    let applied = 0;

    for (const [table, column, ddl] of COLUMN_MIGRATIONS) {
      if (!(await columnExists(tx, table, column))) {
        await tx.unsafe(ddl);
        applied++;
      }
    }

    if (!(await columnHasDefault(tx, "metrics", "current_users"))) {
      await tx`ALTER TABLE metrics ALTER COLUMN current_users SET DEFAULT 0`;
      applied++;
    }

    if (applied > 0) {
      console.log(`[migrate] Applied ${applied} migration(s)`);
    } else {
      console.log("[migrate] Already up to date");
    }
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function columnExists(tx: any, table: string, column: string): Promise<boolean> {
  const rows = await tx`
    SELECT 1 FROM information_schema.columns
    WHERE table_name = ${table} AND column_name = ${column}
  `;
  return rows.length > 0;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function columnHasDefault(tx: any, table: string, column: string): Promise<boolean> {
  const rows = await tx<{ column_default: string | null }[]>`
    SELECT column_default FROM information_schema.columns
    WHERE table_name = ${table} AND column_name = ${column}
  `;
  return rows.length > 0 && rows[0].column_default != null;
}
