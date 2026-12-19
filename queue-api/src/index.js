import { serve } from "@hono/node-server";
import Redis from "ioredis";
import { loadConfig } from "./config.js";
import { createPool, migrate } from "./db.js";
import { createPublisher } from "./events.js";
import { createApp } from "./app.js";

const cfg = loadConfig();
const pool = createPool(cfg);
const redis = new Redis(cfg.redisUrl, { maxRetriesPerRequest: 2, lazyConnect: false });
const publish = createPublisher(cfg);

async function start() {
  for (let attempt = 1; attempt <= 10; attempt++) {
    try { await migrate(pool); break; } catch (err) {
      console.error(`migration attempt ${attempt} failed: ${err.message}`);
      if (attempt === 10) process.exit(1);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  const app = createApp({ cfg, pool, redis, publish });
  serve({ fetch: app.fetch, port: cfg.port, hostname: "0.0.0.0" }, (info) =>
    console.log(`queue-api listening on :${info.port} (${cfg.nodeEnv})`)
  );
}

process.on("SIGTERM", async () => { await pool.end().catch(() => {}); redis.disconnect(); process.exit(0); });
start();
