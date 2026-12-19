import { Hono } from "hono";
import { logger } from "hono/logger";
import { POLIS, isValidPoli, serviceDate, formatTicketNumber, counterKey, currentKey } from "./ticket.js";

export function createApp({ cfg, pool, redis, publish }) {
  const app = new Hono();
  app.use("*", logger());

  app.get("/api/health", async (c) => {
    const checks = { database: "down", cache: "down" };
    try { await pool.query("SELECT 1"); checks.database = "up"; } catch (_) { /* ignore */ }
    try { if ((await redis.ping()) === "PONG") checks.cache = "up"; } catch (_) { /* ignore */ }
    const healthy = checks.database === "up" && checks.cache === "up";
    return c.json({ status: healthy ? "healthy" : "degraded", service: "queue-api", env: cfg.nodeEnv, checks }, healthy ? 200 : 503);
  });

  app.get("/api/info", (c) =>
    c.json({ clinic: cfg.clinicName, service: "queue-api", version: process.env.APP_VERSION || "1.0.0" })
  );

  app.get("/api/polis", (c) =>
    c.json(Object.entries(POLIS).map(([id, p]) => ({ id, code: p.code, name: p.name })))
  );

  app.post("/api/tickets", async (c) => {
    let body;
    try { body = await c.req.json(); } catch (_) { return c.json({ error: "invalid JSON body" }, 400); }
    const poli = String(body.poli || "").toUpperCase();
    const name = String(body.patient_name || "").trim();
    if (!isValidPoli(poli)) return c.json({ error: "poli must be one of " + Object.keys(POLIS).join(", ") }, 400);
    if (name.length < 2 || name.length > 120) return c.json({ error: "patient_name must be 2-120 characters" }, 400);

    const date = serviceDate();
    const seq = await redis.incr(counterKey(poli, date));
    await redis.expire(counterKey(poli, date), 60 * 60 * 36);
    const ticketNumber = formatTicketNumber(poli, seq);
    const { rows } = await pool.query(
      `INSERT INTO tickets (ticket_number, poli, patient_name, service_date)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [ticketNumber, poli, name, date]
    );
    const ticket = rows[0];
    await publish("TICKET_CREATED", ticket);
    return c.json(ticket, 201);
  });

  app.get("/api/tickets", async (c) => {
    const poli = c.req.query("poli");
    const status = c.req.query("status");
    const params = [serviceDate()];
    let sql = "SELECT * FROM tickets WHERE service_date = $1";
    if (poli) { params.push(String(poli).toUpperCase()); sql += ` AND poli = $${params.length}`; }
    if (status) { params.push(String(status).toUpperCase()); sql += ` AND status = $${params.length}`; }
    sql += " ORDER BY id ASC LIMIT 200";
    const { rows } = await pool.query(sql, params);
    return c.json(rows);
  });

  app.post("/api/queues/:poli/call", async (c) => {
    const poli = c.req.param("poli").toUpperCase();
    if (!isValidPoli(poli)) return c.json({ error: "unknown poli" }, 404);
    const { rows } = await pool.query(
      `UPDATE tickets SET status = 'CALLED', called_at = now()
       WHERE id = (
         SELECT id FROM tickets WHERE poli = $1 AND service_date = $2 AND status = 'WAITING'
         ORDER BY id ASC LIMIT 1 FOR UPDATE SKIP LOCKED
       ) RETURNING *`,
      [poli, serviceDate()]
    );
    if (rows.length === 0) return c.json({ message: "no waiting ticket" }, 404);
    const ticket = rows[0];
    await redis.set(currentKey(poli), JSON.stringify(ticket), "EX", 60 * 60 * 12);
    await publish("TICKET_CALLED", ticket);
    return c.json(ticket);
  });

  app.get("/api/queues/:poli/current", async (c) => {
    const poli = c.req.param("poli").toUpperCase();
    if (!isValidPoli(poli)) return c.json({ error: "unknown poli" }, 404);
    const cached = await redis.get(currentKey(poli));
    const { rows } = await pool.query(
      "SELECT count(*)::int AS waiting FROM tickets WHERE poli = $1 AND service_date = $2 AND status = 'WAITING'",
      [poli, serviceDate()]
    );
    return c.json({ poli, current: cached ? JSON.parse(cached) : null, waiting: rows[0].waiting, source: cached ? "cache" : "none" });
  });

  app.notFound((c) => c.json({ error: "not found" }, 404));
  app.onError((err, c) => {
    console.error(JSON.stringify({ level: "error", message: err.message, stack: err.stack }));
    return c.json({ error: "internal server error" }, 500);
  });
  return app;
}
