# Sehati Clinic Group — Antre App Monorepo

This monorepo contains the three containerized microservices of **Antre**, the clinic queue platform used in the **LKS Jawa Timur Cloud Computing 2027 (practice)** module *Infrastructure as Code & Automation*.

| Service      | Directory    | Port | Runtime        | Description                                                        |
| ------------ | ------------ | ---- | -------------- | ------------------------------------------------------------------ |
| **queue-api** | `queue-api/` | 3000 | Node.js 22     | Ticket creation, calling the next patient, queue status (`/api/*`) |
| **notifier** | `notifier/`  | 3001 | Go 1.25        | SQS consumer, notification log in DynamoDB (`/api/notify/*`)       |
| **frontend** | `frontend/`  | 80   | nginx (static) | Clinic dashboard                                                   |

> **Important:** Do **not** modify any file inside `<service-name>/src/`. Read each service's `README.md` to find the port, the health check path and the required environment variables.

## Required GitHub Secrets

Add these secrets to the repository (`Settings → Secrets and variables → Actions`):

- `AWS_ACCOUNT_ID`
- `AWS_REGION` (`us-east-1`)
- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`
- `AWS_SESSION_TOKEN`

## CI/CD Setup Instructions

1. Use `.github/workflows/deploy-template.yml` as the base to create three service-specific workflows:
   - `.github/workflows/deploy-queue-api.yml`
   - `.github/workflows/deploy-notifier.yml`
   - `.github/workflows/deploy-frontend.yml`
2. Resolve every `TODO:` in each workflow (path filter, ECR repository, build context, task definition family, container name, ECS cluster and service).
3. Every image must be pushed with **two tags**: the full commit SHA (`${{ github.sha }}`) and `latest`. The ECS service must run the **SHA-tagged** image.
4. Delete `.github/workflows/deploy-template.yml` once the three workflows are created and verified.
5. Do **not** modify `.github/workflows/classroom.yml`, `.github/classroom/` or `.github/scripts/`.

## Run locally with Docker Compose

```bash
docker compose up --build
```

| Component                     | Local URL / port        |
| ----------------------------- | ----------------------- |
| Dashboard (through gateway)   | <http://localhost:8080> |
| queue-api                     | <http://localhost:3000> |
| notifier                      | <http://localhost:3001> |

Local stand-ins: PostgreSQL 17 (RDS), Redis 7 (ElastiCache), ElasticMQ (SQS), DynamoDB Local (DynamoDB) and an nginx gateway that copies the ALB listener rules (`local-dev/gateway.conf`).

```bash
docker compose down -v
```
