import { Pool } from "pg";

let _pool: Pool | null = null;

export function getPool() {
  if (_pool) return _pool;
  // Default local connection so the app works without env setup
  // Align with run.sh docker port
  const defaultUrl = "postgres://fanduel:fanduel@localhost:5433/fanduel";
  const url = process.env.DATABASE_URL || defaultUrl;
  _pool = new Pool({
    connectionString: url,
    ssl:
      process.env.PGSSL === "true" ? { rejectUnauthorized: false } : undefined,
  });
  return _pool;
}

export async function query<T = any>(
  text: string,
  params?: any[]
): Promise<{ rows: T[] }> {
  const pool = getPool();
  return pool.query(text, params);
}
