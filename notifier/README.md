# Antre — notifier

Consumes ticket events from Amazon SQS (long polling, 10 messages per batch), turns them into patient notifications and stores them in Amazon DynamoDB. A message that fails processing is **not** deleted, so after the queue's `maxReceiveCount` it moves to the dead-letter queue.

## Tech stack

- Go 1.25, `net/http`
- AWS SDK for Go v2 — Amazon SQS, Amazon DynamoDB

## Endpoints

| Method | Path                        | Description                                           |
| ------ | --------------------------- | ----------------------------------------------------- |
| GET    | `/api/notify/health`        | Health check (200 healthy, 503 if table unreachable)  |
| GET    | `/api/notify/stats`         | Totals per event type and per poli                     |
| GET    | `/api/notify/recent?poli=`  | Latest 20 notifications                               |

## DynamoDB item

| Attribute       | Type   | Notes                                   |
| --------------- | ------ | --------------------------------------- |
| `ticket_id`     | String | Partition key                           |
| `event_at`      | String | Sort key (`<ISO time>#<event type>`)    |
| `type`          | String | `TICKET_CREATED` / `TICKET_CALLED`      |
| `ticket_number` | String |                                         |
| `poli`          | String |                                         |
| `message`       | String | Text shown to the patient               |
| `expires_at`    | Number | Epoch seconds, used as the table TTL    |

## Environment variables

| Variable            | Required | Source in AWS                   | Description                                  |
| ------------------- | -------- | ------------------------------- | -------------------------------------------- |
| `SQS_URL`           | Yes      | SSM `/lks-antre/sqs-url`        | Primary ticket event queue URL               |
| `DYNAMODB_TABLE`    | Yes      | SSM `/lks-antre/dynamodb-table` | Notification table name                      |
| `AWS_REGION`        | No       | SSM `/lks-antre/aws-region`     | Default `us-east-1`                          |
| `PORT`              | No       | SSM `/lks-antre/port-notifier`  | Default `3001`                               |
| `APP_ENV`           | No       | plain environment value         | Must be `production` in AWS                  |
| `RETENTION_DAYS`    | No       | plain environment value         | TTL in days, default `30`                    |
| `SQS_ENDPOINT`      | No       | —                               | Local development only. Do not set in AWS.   |
| `DYNAMODB_ENDPOINT` | No       | —                               | Local development only. Do not set in AWS.   |

## Run locally

```bash
cd src
go test ./...
go run .
```
