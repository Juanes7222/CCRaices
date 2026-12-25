import { Pool } from "pg";

export function createPostgresProbe(connectionString: string) {
  const pool = new Pool({
    connectionString,
    connectionTimeoutMillis: 2_000,
    query_timeout: 2_000,
  });

  pool.on("error", () => console.error("An idle PostgreSQL connection closed unexpectedly."));

  return {
    async ping() {
      await pool.query("SELECT 1");
    },
    close() {
      return pool.end();
    },
  };
}
