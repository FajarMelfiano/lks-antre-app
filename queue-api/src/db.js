import pg from "pg";

export function createPool(cfg) {
  return new pg.Pool({
    connectionString: cfg.databaseUrl,
    max: 10,
    ssl: cfg.dbSsl ? { rejectUnauthorized: false } : false,
  });
}

// Idempotent schema migration, executed on every container start.
export async function migrate(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tickets (
      id            BIGSERIAL PRIMARY KEY,
      ticket_number VARCHAR(16)  NOT NULL,
      poli          VARCHAR(16)  NOT NULL,
      patient_name  VARCHAR(120) NOT NULL,
      service_date  CHAR(8)      NOT NULL,
      status        VARCHAR(16)  NOT NULL DEFAULT 'WAITING',
      created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
      called_at     TIMESTAMPTZ,
      UNIQUE (ticket_number, service_date)
    );
    CREATE INDEX IF NOT EXISTS idx_tickets_poli_status ON tickets (poli, status, service_date);
  `);
}
