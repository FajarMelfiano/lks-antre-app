# Antre — queue-api

Core service of Antre. Creates queue tickets, calls the next waiting patient and reports the current queue per *poli*. Ticket numbers are generated with an atomic Redis counter that resets every day (Asia/Jakarta). Every ticket change is published to Amazon SQS for the notifier service.

## Tech stack

- Node.js 22 (ES modules), [Hono](https://hono.dev) + `@hono/node-server`
- PostgreSQL 17 (`pg`), table `tickets` is created automatically on start-up
- Redis 7 (`ioredis`) — Amazon ElastiCache in AWS
- AWS SDK v3 — Amazon SQS

## Endpoints

| Method | Path                          | Description                                        |
| ------ | ----------------------------- | -------------------------------------------------- |
| GET    | `/api/health`                 | Health check (200 healthy, 503 if DB or cache down) |
| GET    | `/api/info`                   | Clinic name and version                            |
| GET    | `/api/polis`                  | List of polis                                      |
| POST   | `/api/tickets`                | Create ticket `{"patient_name":"Budi","poli":"UMUM"}` |
| GET    | `/api/tickets?poli=&status=`  | Today's tickets                                    |
| POST   | `/api/queues/{poli}/call`     | Call the next waiting ticket                       |
| GET    | `/api/queues/{poli}/current`  | Ticket currently called (from Redis) + waiting count |

## Environment variables

| Variable       | Required | Source in AWS                          | Description                                              |
| -------------- | -------- | -------------------------------------- | -------------------------------------------------------- |
| `DATABASE_URL` | Yes      | SSM `/lks-antre/database-url`          | `postgres://USER:PASSWORD@HOST:5432/DBNAME`              |
| `REDIS_URL`    | Yes      | SSM `/lks-antre/redis-url`             | `redis://PRIMARY_ENDPOINT:6379`                          |
| `SQS_URL`      | Yes      | SSM `/lks-antre/sqs-url`               | URL of the primary ticket event queue                    |
| `AWS_REGION`   | No       | SSM `/lks-antre/aws-region`            | Default `us-east-1`                                      |
| `PORT`         | No       | SSM `/lks-antre/port-api`              | Default `3000`                                           |
| `CLINIC_NAME`  | No       | SSM `/lks-antre/clinic-name`           | Shown on the dashboard                                   |
| `NODE_ENV`     | No       | plain environment value                | Must be `production` in AWS                              |
| `DB_SSL`       | No       | plain environment value                | Defaults to `true` when `NODE_ENV=production` (RDS PostgreSQL 17 enforces SSL) |
| `SQS_ENDPOINT` | No       | —                                      | Local development only (ElasticMQ). Do not set in AWS.   |

## Run locally

```bash
npm install
cp .env.example .env   # then export the variables
npm test               # unit tests
npm start              # http://localhost:3000
```
