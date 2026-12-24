import "server-only";
import { Pool, type PoolClient } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

/** Runs queries as app_user, so row level security limits what they can reach. */
export async function asUser<T>(
  userId: string,
  tenantId: string | null,
  work: (db: PoolClient) => Promise<T>,
): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query("begin");
    await db.query("set local role app_user");
    await db.query(
      "select set_config('app.user_id', $1, true), set_config('app.tenant_id', $2, true)",
      [userId, tenantId ?? ""],
    );
    const result = await work(db);
    await db.query("commit");
    return result;
  } catch (error) {
    await db.query("rollback");
    throw error;
  } finally {
    db.release();
  }
}
