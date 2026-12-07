# Notification Management Service

Notification Management Service is a NestJS application for creating, scheduling, executing, retrying, and monitoring notification events across multiple channels such as email and SMS.

It is designed around an event-driven workflow:

- Admins define notification categories and event types.
- Clients create events using those event types.
- The application stores events in PostgreSQL.
- A background worker polls the database, claims ready events, executes them through channel-specific handlers, and updates their final state.

This README explains the system in detail, includes architecture visuals, and provides concrete API examples.

## Table Of Contents

- [What This App Does](#what-this-app-does)
- [Core Concepts](#core-concepts)
- [Architecture](#architecture)
- [How A Request Flows Through The System](#how-a-request-flows-through-the-system)
- [Main Modules](#main-modules)
- [Data Model](#data-model)
- [Provider Resolution](#provider-resolution)
- [Scheduling And Retry Logic](#scheduling-and-retry-logic)
- [API Surface](#api-surface)
- [Authentication Model](#authentication-model)
- [Environment And Dependencies](#environment-and-dependencies)
- [Local Setup](#local-setup)
- [Running The App](#running-the-app)
- [Example Workflows](#example-workflows)
- [Health And Monitoring](#health-and-monitoring)
- [Project Structure](#project-structure)
- [Troubleshooting](#troubleshooting)

## What This App Does

This app manages notifications as persistent events rather than sending them immediately in controller code.

That gives you:

- delayed execution
- recurring schedules with cron expressions
- retry with backoff
- dead-letter style handling for permanently failed events
- runtime provider selection per event type
- worker metrics and health endpoints

In practice, the platform works like this:

1. Create an `EventCategory` such as `EMAIL` or `SMS`.
2. Create an `EventType` such as `welcome_email` or `otp_sms`.
3. Define the payload contract with `dataSchema`.
4. Submit one or more `Event` records.
5. The worker claims ready events and executes them.
6. The system marks them as `PROCESSED`, reschedules them, or moves them to `DEAD`.

## Core Concepts

### EventCategory

Represents the delivery channel.

Examples:

- `EMAIL`
- `SMS`

### EventType

Defines the business meaning and behavior of a notification.

Examples:

- `welcome_email`
- `password_reset_email`
- `otp_sms`

An event type stores:

- `code`
- `eventCategoryId`
- `providerKey`
- `dataSchema`
- `defaultDelaySeconds`
- `defaultScheduleCronType`
- `isActive`
- `isFinite`
- `isMultiValue`

### Event

Represents a real notification job waiting to be executed or already processed.

An event stores:

- the selected `eventTypeId`
- the raw payload as JSON string
- execution state
- retry metadata
- optional cron schedule
- timestamps for scheduling and processing
- linked execution history (`EventExecutionHistory`)

### Event Execution History

Logs the lifecycle of every execution attempt for an event.

A history record stores:

- `isSuccess`
- `retryAttempt`
- `executedAt`
- `step`
- `errorMessage` (if failed)

### Worker

The worker is the background engine that:

- finds ready events
- locks them for processing
- executes the correct handler
- retries or fails them safely
- exposes processing metrics

## Architecture

### High-Level Diagram

```mermaid
flowchart TD
    A[Client Or Internal Service] --> B[REST API]
    B --> C[Controllers]
    C --> D[Services]
    D --> E[Repositories]
    E --> F[(PostgreSQL)]

    F --> G[Event Worker]
    G --> H[Job Executor]
    H --> I{Event Category}
    I -->|EMAIL| J[Email Handler]
    I -->|SMS| K[SMS Handler]

    J --> L[Provider Resolver]
    K --> L
    L --> M[Email Providers]
    L --> N[SMS Providers]

    M --> O[SMTP Or Email Vendor]
    N --> P[SMS Gateway]

    Q[Vault] --> M
    Q --> N
    Q --> R[Guards And Logger]
```

### Runtime Layers

```text
+------------------------------+
| HTTP API                     |
| Controllers + Guards         |
+--------------+---------------+
               |
               v
+------------------------------+
| Application Layer            |
| Services + Validation        |
+--------------+---------------+
               |
               v
+------------------------------+
| Persistence Layer            |
| Repositories + TypeORM       |
+--------------+---------------+
               |
               v
+------------------------------+
| Worker Layer                 |
| Claim -> Execute -> Finalize |
+--------------+---------------+
               |
               v
+------------------------------+
| External Systems             |
| Vault + SMTP + SMS + IDP     |
+------------------------------+
```

## How A Request Flows Through The System

### Event Creation Flow

```mermaid
sequenceDiagram
    participant Client
    participant API as Event Controller
    participant Service as Event Service
    participant Repo as Event Repository
    participant DB as PostgreSQL

    Client->>API: POST /event
    API->>Service: create(dto)
    Service->>Repo: createEventsInTransaction()
    Repo->>DB: load EventType
    Repo->>Repo: validate data against EventType.dataSchema
    Repo->>Repo: compute scheduledAt / crons / maxRetryCount / retryAttempt
    Repo->>DB: insert Event rows
    DB-->>Repo: saved events
    Repo-->>Service: events
    Service-->>API: response
    API-->>Client: 200 + created events
```

### Background Processing Flow

```mermaid
flowchart LR
    A[Worker Tick] --> B[Recover Stale Events]
    B --> C[Claim Ready Events]
    C --> D{Any Events?}
    D -->|No| E[Update Metrics]
    D -->|Yes| F[Execute In Batches]
    F --> G[Resolve Handler]
    G --> H[Resolve Provider]
    H --> I[Send Notification]
    I --> J{Success?}
    J -->|Yes| K[Mark Processed Or Reschedule]
    J -->|No| L[Retry Or Mark Dead]
    K --> E
    L --> E
```

## Main Modules

### `AppModule`

Top-level module that wires together:

- TypeORM
- i18n
- logger
- health
- category, type, event, and processing modules

### `EventCategoryModule`

Responsible for CRUD on notification categories.

Typical admin usage:

- create `EMAIL`
- create `SMS`

### `EventTypeModule`

Responsible for CRUD on event types and payload contracts.

Important role:

- validates `dataSchema` before saving
- connects each type to an `EventCategory`
- selects provider behavior using `providerKey`

### `EventModule`

Responsible for event CRUD and event persistence logic.

Important responsibilities:

- bulk event creation
- payload validation against `EventType.dataSchema`
- cron conversion and validation
- schedule calculation
- transaction handling

### `EventProcessingModule`

Contains the worker and execution pipeline.

Key components:

- `EventWorkerService`
- `JobExecutorService`
- `ProviderResolver`
- email handlers and providers
- SMS handlers and providers
- retry policy

### `HealthModule`

Exposes:

- liveness endpoint
- readiness endpoint
- worker metrics endpoint

## Data Model

### Entity Relationship View

```mermaid
erDiagram
    EVENT_CATEGORY ||--o{ EVENT_TYPE : contains
    EVENT_TYPE ||--o{ EVENT : defines

    EVENT_CATEGORY {
        uuid id
        string name
        string nameFa
        string description
    }

    EVENT_TYPE {
        uuid id
        string code
        string name
        string nameFa
        string dataSchema
        string providerKey
        string defaultScheduleCronType
        boolean isActive
        boolean isFinite
        boolean isMultiValue
        number defaultDelaySeconds
        uuid eventCategoryId
    }

    EVENT {
        uuid id
        uuid eventTypeId
        string sourceId
        json data
        json crons
        string status
        number maxRetryCount
        number retryAttempt
        timestamptz scheduledAt
        timestamptz nextRetryAt
        timestamptz processedAt
    }

    EVENT_EXECUTION_HISTORY {
        uuid id
        uuid eventId
        boolean isSuccess
        number retryAttempt
        timestamptz executedAt
        string errorMessage
    }
```

### Status Lifecycle

```text
SCHEDULED  -> PROCESSING -> PROCESSED
                     |
                     +-> SCHEDULED   (retry)
                     |
                     +-> SCHEDULED   (recurring event next run)
                     |
                     +-> DEAD
```

### Event Status Meaning

| Status       | Meaning                                               |
| ------------ | ----------------------------------------------------- |
| `SCHEDULED`  | Waiting for `scheduledAt` or `nextRetryAt`            |
| `PROCESSING` | Claimed by worker and currently executing             |
| `PROCESSED`  | Successfully completed                                |
| `DEAD`       | Failed permanently after retry limit or invalid state |

## Provider Resolution

The app does not hard-code a single notification provider. Instead it resolves providers at runtime.

### How Resolution Works

1. An event loads its `eventType`.
2. The event type points to a category like `EMAIL` or `SMS`.
3. The handler is selected by category.
4. The provider is selected by `providerKey`.
5. Provider credentials are loaded from Vault.

### Provider Selection Table

| Category | `providerKey`        | Result                |
| -------- | -------------------- | --------------------- |
| `EMAIL`  | `null` or `default`  | Default SMTP provider |
| `EMAIL`  | `sampaEmailProvider` | Email Provider Sampa  |
| `EMAIL`  | `darfaEmailProvider` | Email Provider Darfa  |
| `SMS`    | `smsProvider`        | Default SMS Provider  |

### Provider Configuration

Providers can load dynamic timeout and retry settings directly from Vault, mapped to their specific provider keys or globally as a fallback.

**Configuration Variables Supported:**

- `RESPONSE_TIMEOUT_MS` (Default: `30000`)
- `RETRY_MARGIN_MS` (Default: `0`)
- `MAX_RETRY` (Default: `.env` value or `3`)
- `BASE_DELAY_MS` (Default: `.env` value or `1000`)

**Vault Key Lookup Priority Example (`sampaEmailProvider`):**

1. `NOTIFICATION_PROVIDER_SAMPA_EMAIL_PROVIDER_RESPONSE_TIMEOUT_MS`
2. `PROVIDER_SAMPA_EMAIL_PROVIDER_RESPONSE_TIMEOUT_MS`
3. `SAMPA_EMAIL_PROVIDER_RESPONSE_TIMEOUT_MS`
4. `NOTIFICATION_EMAIL_RESPONSE_TIMEOUT_MS`
5. `EMAIL_RESPONSE_TIMEOUT_MS`
6. `RESPONSE_TIMEOUT_MS`

### Visual

```mermaid
flowchart TD
    A[Event] --> B[EventType]
    B --> C[Category]
    B --> D[providerKey]
    C --> E[Handler]
    D --> F[ProviderResolver]
    E --> F
    F --> G[Concrete Provider]
```

## Scheduling And Retry Logic

### Scheduling Rules

When an event is created:

1. If `scheduledAt` is provided, use it.
2. Else if cron definitions are provided, compute the next valid run time.
3. Else use `now + defaultDelaySeconds`.

### Retry Rules

The `Event` entity uses two distinct retry fields:

- **`maxRetryCount`** — configured maximum retries allowed for this event (default: 3, set at creation)
- **`retryAttempt`** — current number of retry attempts made so far (starts at 0, incremented on each failure)

On failure:

1. Increment `retryAttempt`
2. If `retryAttempt <= maxRetryCount`, compute `nextRetryAt`
3. Otherwise mark the event as `DEAD`

On success (including recurring events), `retryAttempt` resets to `0` so the limit remains intact for the next run.

### Backoff Formula

Current retry behavior uses exponential backoff combined with a provider-specific margin:

```text
delay = (BASE_DELAY_MS * 2^retryAttempt) + RETRY_MARGIN_MS
```

Example with `BASE_DELAY_MS = 1000` and `RETRY_MARGIN_MS = 0`:

| Retry Attempt | Delay      |
| ------------- | ---------- |
| 1             | 2 seconds  |
| 2             | 4 seconds  |
| 3             | 8 seconds  |
| 4             | 16 seconds |

### Worker Tick Behavior

The worker runs on an interval configured by `JOB_POLLING_INTERVAL_MS`.

Each tick:

- updates `lastRunAt`
- recovers stale events
- claims ready events with database locking
- processes events in batches
- updates metrics

## API Surface

All routes are served under:

```text
/notification-management/api/v1
```

Swagger UI is available at:

```text
/doc
```

### Endpoint Overview

| Area           | Method   | Path                        |
| -------------- | -------- | --------------------------- |
| Health         | `GET`    | `/health`                   |
| Health         | `GET`    | `/health/live`              |
| Health         | `GET`    | `/health/ready`             |
| Health         | `GET`    | `/health/metrics`           |
| Event Category | `POST`   | `/admin/event-category`     |
| Event Category | `GET`    | `/admin/event-category`     |
| Event Category | `GET`    | `/admin/event-category/:id` |
| Event Category | `PATCH`  | `/admin/event-category/:id` |
| Event Category | `DELETE` | `/admin/event-category/:id` |
| Event Type     | `POST`   | `/admin/event-type`         |
| Event Type     | `GET`    | `/admin/event-type`         |
| Event Type     | `GET`    | `/admin/event-type/:id`     |
| Event Type     | `PATCH`  | `/admin/event-type/:id`     |
| Event Type     | `DELETE` | `/admin/event-type/:id`     |
| Event Type     | `GET`    | `/event-type`               |
| Event          | `POST`   | `/event`                    |
| Event          | `GET`    | `/event`                    |
| Event          | `GET`    | `/event/:id`                |
| Event          | `PATCH`  | `/event/:id`                |
| Event          | `DELETE` | `/event/:id`                |

## Authentication Model

### Admin Routes

Protected by `AdminGuard`.

Used for:

- category management
- event type management

### User Routes

Protected by `UserGuard`.

Used for:

- creating and reading events
- reading event-type user scope

### Internal Communication

The app also contains `InternalCommunicationGuard` for trusted service-to-service scenarios.

## Environment And Dependencies

### Main Infrastructure

The app depends on:

- Node.js
- PostgreSQL
- HashiCorp Vault
- an IDP service for admin and user validation
- SMTP providers and SMS gateway providers

### Important Environment Variables

```env
APPLICATION_PORT=7070
NODE_ENV=development

DATABASE_TYPE=postgres
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_USERNAME=postgres
DATABASE_PASSWORD=password
DATABASE_NAME=notification_db
DATABASE_SYNCHRONIZE=false
DATABASE_LOGGING=false

SWAGGER_USERNAME=admin
SWAGGER_PASSWORD=admin

HASHICORP_VAULT_URL=http://localhost:8200
HASHICORP_VAULT_USERNAME=admin
HASHICORP_VAULT_PASSWORD=password
HASHICORP_VAULT_DIRECTORY=notification-management

JOB_POLLING_INTERVAL_MS=5000
JOB_STALE_THRESHOLD_MS=300000
JOB_MAX_RETRY=3
JOB_BASE_DELAY_MS=1000
JOB_BATCH_SIZE=50
```

### Vault Secrets Used By The App

Examples:

```text
IDP_SERVICE_URL
LOGGER_SERVICE_URL
LOG_MODE

SMTP_HOST
SMTP_PORT
SMTP_USER
SMTP_PASSWORD
SMTP_FROM

SMTP_HOST_SAMPA
SMTP_PORT_SAMPA
SMTP_USER_SAMPA
SMTP_PASSWORD_SAMPA
SMTP_FROM_SAMPA

SMTP_HOST_DARFA
SMTP_PORT_DARFA
SMTP_USER_DARFA
SMTP_PASSWORD_DARFA
SMTP_FROM_DARFA

SMS_API_URL
SMS_API_USERNAME
SMS_API_PASSWORD

NOTIFICATION_PROVIDER_SAMPA_EMAIL_PROVIDER_RESPONSE_TIMEOUT_MS
NOTIFICATION_PROVIDER_SMS_PROVIDER_MAX_RETRY
```

## Local Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Create Environment File

```bash
cp .env.development.example .env.development.local
```

### 3. Start PostgreSQL

Example using Docker:

```bash
docker run -d \
  --name postgres-nm \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=password \
  -e POSTGRES_DB=notification_db \
  -p 5432:5432 \
  postgres:13
```

### 4. Start Vault

Example using Docker:

```bash
docker run -d \
  --name vault-nm \
  --cap-add=IPC_LOCK \
  -e VAULT_DEV_ROOT_TOKEN_ID=root \
  -e VAULT_DEV_LISTEN_ADDRESS=0.0.0.0:8200 \
  -p 8200:8200 \
  vault:latest
```

### 5. Apply Migrations

```bash
npm run development:migration:run
```

### 6. Seed If Needed

```bash
npm run development:seed
```

## Running The App

### Development

```bash
npm run start:dev
```

### Production Build

```bash
npm run build
npm run start:prod
```

### Useful Scripts

| Script                              | Purpose                         |
| ----------------------------------- | ------------------------------- |
| `npm run start:dev`                 | Start in development watch mode |
| `npm run build`                     | Build Nest app                  |
| `npm run test`                      | Run unit tests                  |
| `npm run test:e2e`                  | Run e2e tests                   |
| `npm run development:migration:run` | Run development migrations      |
| `npm run development:seed`          | Run development seed            |

## Example Workflows

### Example 1: Create An Email Category

```bash
curl -X POST http://localhost:7070/notification-management/api/v1/admin/event-category \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ADMIN_TOKEN" \
  -d '{
    "name": "EMAIL",
    "nameFa": "Email",
    "description": "Email notifications"
  }'
```

### Example 2: Create An Event Type

This event type uses a JSON Schema payload contract.

```bash
curl -X POST http://localhost:7070/notification-management/api/v1/admin/event-type \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ADMIN_TOKEN" \
  -d '{
    "code": "welcome_email",
    "name": "Welcome Email",
    "nameFa": "Welcome Email",
    "description": "Sent after registration",
    "providerKey": null,
    "defaultScheduleCronType": "NONE",
    "dataSchema": "{\"type\":\"object\",\"properties\":{\"to\":{\"type\":\"string\",\"format\":\"email\"},\"subject\":{\"type\":\"string\"},\"body\":{\"type\":\"string\"}},\"required\":[\"to\",\"subject\",\"body\"]}",
    "isMultiValue": false,
    "isFinite": true,
    "isActive": true,
    "defaultDelaySeconds": 0,
    "eventCategoryId": "CATEGORY_ID"
  }'
```

### Example 3: Create A One-Time Event

```bash
curl -X POST http://localhost:7070/notification-management/api/v1/event \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer USER_TOKEN" \
  -d '{
    "sourceId": "signup-1001",
    "events": [
      {
        "eventTypeId": "EVENT_TYPE_ID",
        "maxRetryCount": 3,
        "retryAttempt": 0,
        "data": {
          "to": "user@example.com",
          "subject": "Welcome",
          "body": "Thanks for registering"
        }
      }
    ]
  }'
```

### Example 4: Create A Scheduled Event

```bash
curl -X POST http://localhost:7070/notification-management/api/v1/event \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer USER_TOKEN" \
  -d '{
    "sourceId": "invoice-2001",
    "events": [
      {
        "eventTypeId": "EVENT_TYPE_ID",
        "scheduledAt": "2026-01-01T09:00:00.000Z",
        "maxRetryCount": 3,
        "retryAttempt": 0,
        "data": {
          "to": "finance@example.com",
          "subject": "Invoice Ready",
          "body": "Your invoice is ready"
        }
      }
    ]
  }'
```

### Example 5: Create A Recurring Event

```bash
curl -X POST http://localhost:7070/notification-management/api/v1/event \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer USER_TOKEN" \
  -d '{
    "sourceId": "daily-report",
    "events": [
      {
        "eventTypeId": "EVENT_TYPE_ID",
        "maxRetryCount": 3,
        "retryAttempt": 0,
        "crons": [
          {
            "minute": "0",
            "hour": "9",
            "dayOfMonth": "*",
            "month": "*",
            "dayOfWeek": "*"
          }
        ],
        "data": {
          "to": "admin@example.com",
          "subject": "Daily Report",
          "body": "The daily report is ready"
        }
      }
    ]
  }'
```

### Example 6: Read Worker Metrics

```bash
curl http://localhost:7070/notification-management/api/v1/health/metrics
```

Example response:

```json
{
  "worker": {
    "totalProcessed": 128,
    "totalSucceeded": 123,
    "totalFailed": 5,
    "totalRecovered": 2,
    "lastRunAt": "2026-01-01T12:00:05.000Z"
  },
  "timestamp": "2026-01-01T12:00:05.100Z"
}
```

## Health And Monitoring

### Health Endpoints

| Endpoint          | Meaning                                         |
| ----------------- | ----------------------------------------------- |
| `/health/live`    | Process is running                              |
| `/health/ready`   | App can serve traffic and database is reachable |
| `/health`         | Overall health summary                          |
| `/health/metrics` | Worker metrics and last tick info               |

### What To Watch

The most useful metrics are:

- `lastRunAt`
- `totalProcessed`
- `totalSucceeded`
- `totalFailed`
- `totalRecovered`

### Monitoring Interpretation

| Signal                       | What It Suggests                                            |
| ---------------------------- | ----------------------------------------------------------- |
| `lastRunAt` keeps moving     | Worker scheduler is alive                                   |
| `totalFailed` rising quickly | provider issue, payload issue, or upstream dependency issue |
| `totalRecovered` rising      | worker crashes or long-running processing                   |
| readiness failing            | usually database or infrastructure issue                    |

## Project Structure

```text
src/
  app.module.ts
  main.ts
  common/
    filters/
    guards/
    helpers/
    interceptors/
    middlewares/
    validations/
  config/
  database/
  event/
  event-category/
  event-type/
  event-processing/
    handlers/
    interfaces/
    providers/
    services/
  health/
  i18n/
  logger/
  notifications/
  vault/
```

### Directory Roles

| Directory           | Purpose                                             |
| ------------------- | --------------------------------------------------- |
| `common/`           | shared filters, guards, interceptors, validators    |
| `config/`           | env loading, TypeORM config, config validation      |
| `database/`         | abstract repository and seeding support             |
| `event/`            | event API, repository, and service                  |
| `event-category/`   | event category management                           |
| `event-type/`       | event type management and payload schema contracts  |
| `event-processing/` | worker, handlers, provider resolution, retry policy |
| `health/`           | liveness, readiness, metrics                        |
| `i18n/`             | translation files and i18n setup                    |
| `logger/`           | log forwarding service                              |
| `vault/`            | Vault access wrapper                                |

## Troubleshooting

### App Fails During Startup

Check:

- `.env.*` file exists for the current `NODE_ENV`
- PostgreSQL is reachable
- Vault is reachable
- required Vault secrets exist
- dependencies are installed with `npm install`

### Events Stay In `SCHEDULED`

Check:

- worker is running
- `scheduledAt` is in the past
- `nextRetryAt` is not blocking execution
- `health/metrics` shows `lastRunAt` moving

### Events Move To `DEAD`

Check:

- payload matches `EventType.dataSchema`
- provider credentials exist in Vault
- external SMTP or SMS provider is reachable
- retry count and failure reason in logs

### Readiness Fails

Check:

- database host, port, user, password, name
- migrations have been applied
- database accepts incoming connections

## Summary

This app is a notification orchestration service, not just a send-email API.

Its main value comes from:

- typed event definitions
- schema-validated payloads
- durable event storage
- background execution
- retries and stale recovery
- health visibility
- provider abstraction
