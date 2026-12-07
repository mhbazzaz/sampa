# Architecture

This document explains the internal architecture of the Notification Management Service in technical detail.

It complements `README.md` by focusing on:

- module boundaries
- dependency relationships
- worker execution flow
- persistence behavior
- provider resolution
- external integrations
- operational characteristics

## Goals

The service is built to provide:

- durable notification scheduling
- schema-driven payload validation
- decoupled execution from request handling
- multi-provider delivery
- retry and recovery behavior
- health visibility for both API and worker layers

## System Overview

At a high level, the application has two major responsibilities:

1. Accept and persist notification definitions and notification jobs through the API.
2. Execute stored jobs asynchronously through a polling worker.

## Top-Level Runtime View

```mermaid
flowchart TD
    A[Clients / Internal Services] --> B[HTTP API]
    B --> C[Guards + Validation + Controllers]
    C --> D[Application Services]
    D --> E[Repositories]
    E --> F[(PostgreSQL)]

    F --> G[Polling Worker]
    G --> H[Job Executor]
    H --> I[Handlers]
    I --> J[Provider Resolver]
    J --> K[Email Providers]
    J --> L[SMS Providers]

    M[Vault] --> J
    M --> N[Guards]
    M --> O[Logger]
```

## Architectural Style

The application follows a layered NestJS architecture with an event-driven execution model:

- presentation layer: controllers, guards, interceptors, filters
- application layer: services and orchestration logic
- persistence layer: repositories and TypeORM entities
- execution layer: worker, handlers, providers
- infrastructure layer: Vault, database, IDP, SMTP, SMS APIs, logging

This is not a queue broker based design. Instead, the database is used as the durable event store and the worker polls for ready work.

## Module Map

## `AppModule`

`AppModule` is the composition root.

Primary responsibilities:

- initialize TypeORM
- register shared infrastructure modules
- load business modules
- apply the request logger middleware globally

Imported modules:

- `TypeOrmModule.forRoot(typeOrmConfig)`
- `AppI18nModule`
- `LoggerModule`
- `HealthModule`
- `EventCategoryModule`
- `EventTypeModule`
- `EventModule`
- `EventProcessingModule`

## `EventCategoryModule`

Owns notification categories.

Responsibilities:

- create and manage delivery categories such as `EMAIL` and `SMS`
- enforce uniqueness through validators and repository lookups

Exposes:

- `EventCategoryRepository`

## `EventTypeModule`

Owns event type definitions.

Responsibilities:

- create and manage event type contracts
- validate and persist `dataSchema`
- link event types to categories
- expose event type lookups for other modules

Exposes:

- `EventTypeRepository`

## `EventModule`

Owns notification event persistence and API operations.

Responsibilities:

- create one or many events in a transaction
- validate event payloads against the selected event type schema
- convert cron DTOs into executable cron strings
- compute `scheduledAt`
- update event state
- paginate and retrieve events

Exposes:

- `EventRepository`
- `ValidationService`

## `EventProcessingModule`

Owns background processing.

Responsibilities:

- schedule worker ticks
- recover stale events
- claim ready events
- route events to the correct handler
- resolve providers dynamically
- apply retry policy

Main providers:

- `EventWorkerService`
- `JobExecutorService`
- `RetryPolicyService`
- `ProviderConfigService`
- `ProviderResolver`
- `EmailEventHandler`
- `SmsEventHandler`
- `EmailProviderDefault`
- `EmailProviderSampa`
- `EmailProviderDarfa`
- `SmsProvider`

Special multi-provider tokens:

- `EVENT_HANDLER`
- `NOTIFICATION_PROVIDER`

Exports:

- `EventWorkerService`

## `HealthModule`

Provides health endpoints and worker metrics.

Responsibilities:

- liveness check
- readiness check
- database health
- worker metrics exposure

## `LoggerModule`

Provides a global `LoggerService`.

Responsibilities:

- forward structured logs to an external logger service
- support app-wide injection via global module registration

## `AppI18nModule`

Provides translated validation and error messages.

Responsibilities:

- i18n setup
- locale resolution
- translation file loading

## Module Dependency Graph

```mermaid
flowchart TD
    A[AppModule] --> B[EventCategoryModule]
    A --> C[EventTypeModule]
    A --> D[EventModule]
    A --> E[EventProcessingModule]
    A --> F[HealthModule]
    A --> G[LoggerModule]
    A --> H[AppI18nModule]

    B --> C
    C --> D
    D --> C
    E --> D
    F --> E
```

Notes:

- `EventCategoryModule` depends on `EventTypeModule` for relation checks.
- `EventTypeModule` and `EventModule` are logically related because event creation needs type definitions and event type deletion checks existing events.
- `EventProcessingModule` depends on `EventModule` because the worker operates on persisted events.
- `HealthModule` depends on `EventProcessingModule` to expose worker metrics.

## Request Processing Pipeline

For a normal HTTP request, the execution path is:

```text
HTTP Request
  -> Guard
  -> Validation Pipe
  -> Controller
  -> Service
  -> Repository
  -> Database
  -> Response Generator
  -> HTTP Response
```

Cross-cutting components:

- `LoggerMiddleware` logs requests and responses
- `I18nValidationPipe` handles DTO validation
- `ClassSerializerInterceptor` serializes response objects
- `GlobalHttpExceptionFilter` converts thrown exceptions into structured responses

## Event Creation Internals

The event creation path is persistence-heavy and transactional.

### Flow

```mermaid
sequenceDiagram
    participant Client
    participant Controller as EventController
    participant Service as EventService
    participant Repo as EventRepository
    participant DB as PostgreSQL

    Client->>Controller: POST /event
    Controller->>Service: create(dto)
    Service->>Repo: createEventsInTransaction(sourceId, events)
    Repo->>Repo: validate sourceId and events
    Repo->>Repo: pre-validate cron expressions
    Repo->>DB: load EventType
    Repo->>Repo: validate payload with EventType.dataSchema
    Repo->>Repo: compute schedule
    Repo->>DB: save Event
    DB-->>Repo: saved rows
    Repo-->>Service: Event[]
    Service-->>Controller: Event[]
```

### Event Creation Rules

For each event item:

- event type must exist
- event type must be active
- event type must define a schema
- payload must satisfy that schema
- cron expressions must be valid if present
- maxRetryCount and retryAttempt must be non-negative

### Scheduling Rules

`scheduledAt` is determined by this precedence:

1. use explicit `scheduledAt` from request if provided
2. else compute next date from cron expressions
3. else use `now + defaultDelaySeconds`

## Event Update Internals

Update processing is also transactional.

Important behaviors:

- locks the event row pessimistically
- resolves the effective `eventTypeId`
- validates updated payload against the event type schema
- reprocesses cron expressions if they changed
- recalculates `scheduledAt` if necessary

This reduces the risk of race conditions and invalid intermediate state.

## Event Worker Architecture

The worker is driven by Nest schedule intervals.

### Tick Responsibilities

Each tick does the following:

1. skip if a previous tick is still running
2. update `lastRunAt`
3. recover stale `PROCESSING` events
4. claim ready `SCHEDULED` events
5. process them in limited concurrency batches
6. update metrics

### Worker Flow

```mermaid
flowchart TD
    A[Interval Tick] --> B{Already Running?}
    B -->|Yes| C[Skip]
    B -->|No| D[Set isRunning]
    D --> E[Update lastRunAt]
    E --> F[Recover Stale Events]
    F --> G[Claim Ready Events]
    G --> H{Any Events?}
    H -->|No| I[Finish Tick]
    H -->|Yes| J[Process In Batches]
    J --> K[Finalize State]
    K --> I
```

### Metrics Owned By Worker

The worker keeps in-memory metrics:

- `totalProcessed`
- `totalSucceeded`
- `totalFailed`
- `totalRecovered`
- `lastRunAt`

These are exposed through `/health/metrics`.

### Concurrency Model

Processing uses controlled concurrency.

Current behavior:

- split events into chunks
- process each chunk with `Promise.allSettled`
- max parallelism per chunk is 10

This avoids overwhelming SMTP or SMS providers while keeping throughput reasonable.

## State Machine

```mermaid
stateDiagram-v2
    [*] --> SCHEDULED
    SCHEDULED --> PROCESSING
    PROCESSING --> PROCESSED
    PROCESSING --> SCHEDULED : retry
    PROCESSING --> SCHEDULED : recurring next run
    PROCESSING --> DEAD
    PROCESSED --> [*]
    DEAD --> [*]
```

## Claiming And Locking Strategy

The worker claims events using database transactions and pessimistic locking.

Important details:

- only `SCHEDULED` events are considered
- `scheduledAt` must be due
- `nextRetryAt` must be due or null
- locked rows are skipped using `skip_locked`
- claimed events are updated to `PROCESSING`

This allows multiple worker processes to scale horizontally with reduced collision risk, provided the database honors row-level locks correctly.

## Stale Recovery Strategy

If an event stays in `PROCESSING` beyond `JOB_STALE_THRESHOLD_MS`, it is considered stale.

Recovery behavior:

- increment `retryAttempt`
- if `retryAttempt <= maxRetryCount`, move back to `SCHEDULED`
- compute `nextRetryAt`
- otherwise move to `DEAD`

This protects the system from crashes, deployment restarts, or stuck external calls.

## Job Execution Layer

`JobExecutorService` is the orchestration point between stored events and concrete delivery handlers.

Responsibilities:

- inspect `event.eventType`
- determine category
- select a matching handler from injected handler collection
- parse stored event JSON payload
- invoke the handler

### Handler Selection

Handlers implement a common interface and advertise support by category.

Current handlers:

- `EmailEventHandler`
- `SmsEventHandler`

### Execution Flow

```mermaid
flowchart LR
    A[Event] --> B[JobExecutorService]
    B --> C{Category}
    C -->|EMAIL| D[EmailEventHandler]
    C -->|SMS| E[SmsEventHandler]
    D --> F[ProviderResolver]
    E --> F
    F --> G[Concrete Provider]
```

## Provider Resolution & Configuration

`ProviderResolver` receives an injected list of notification providers through the `NOTIFICATION_PROVIDER` token.

Resolution strategy:

1. normalize category
2. filter providers that support the category
3. if `providerKey` exists, match by key
4. otherwise choose the first compatible provider
5. throw a translated error if no provider matches

`ProviderConfigService` fetches per-provider configuration dynamically from Vault:

- **Keys Managed**: `RESPONSE_TIMEOUT_MS`, `RETRY_MARGIN_MS`, `MAX_RETRY`, `BASE_DELAY_MS`.
- **Lookup Order**: `NOTIFICATION_PROVIDER_[KEY]_[VAR]` -> `PROVIDER_[KEY]_[VAR]` -> `[KEY]_[VAR]` -> Global category fallbacks.

### Why This Design Works

This allows:

- pluggable providers
- provider-specific routing
- provider-specific timeouts and backoff margins without hardcoding
- category isolation
- extension without changing worker orchestration logic

## Email Path

Email processing is composed of:

- `EmailEventHandler`
- `ProviderConfigService`
- `ProviderResolver`
- `EmailProviderDefault`
- `EmailProviderSampa`
- `EmailProviderDarfa`

Runtime behavior:

- validate payload fields like `to`, `subject`, `body`
- resolve provider from category + `providerKey`
- fetch provider-specific `RESPONSE_TIMEOUT_MS`
- load SMTP credentials from Vault
- build Nodemailer transport with timeouts
- verify connection
- send mail

## SMS Path

SMS processing is composed of:

- `SmsEventHandler`
- `ProviderConfigService`
- `ProviderResolver`
- `SmsProvider`

Runtime behavior:

- validate fields like `to`, `message`, `username`, `personnelCode`
- resolve provider
- fetch provider-specific `RESPONSE_TIMEOUT_MS`
- load cached SMS credentials from Vault
- send HTTP request to SMS API using Axios with timeout

## Persistence Architecture

The app uses TypeORM repositories plus a shared abstract repository base.

### Main Entities

- `EventCategory`
- `EventType`
- `Event`
- `EventExecutionHistory`

### Relationship Model

```mermaid
erDiagram
    EVENT_CATEGORY ||--o{ EVENT_TYPE : has
    EVENT_TYPE ||--o{ EVENT : defines
    EVENT ||--o{ EVENT_EXECUTION_HISTORY : tracks
```

### Repository Responsibilities

`AbstractRepository`

- common CRUD
- pagination
- soft delete helpers

`EventRepository`

- event-specific transactional operations
- cron handling
- claim locking
- stale detection
- state transitions
- event execution history logging (writes an `EventExecutionHistory` record containing success state, error message, execution timestamp, retry attempt, and the step where the error occurred)

`EventTypeRepository`

- event type persistence through shared repository behavior

`EventCategoryRepository`

- category persistence through shared repository behavior

## Validation Architecture

Validation exists at multiple layers.

### DTO Validation

Handled by:

- `class-validator`
- `I18nValidationPipe`

Used for:

- request shape
- required fields
- primitive value checks
- uniqueness validators

### Payload Schema Validation

Handled by:

- `ValidationService`
- AJV

Used for:

- validating event payload data against `EventType.dataSchema`
- validating event type schema definitions before saving

### Cron Validation

Handled in `EventRepository` using `CronTime`.

Used for:

- rejecting invalid cron expressions before DB writes

## Security And Access Boundaries

### `AdminGuard`

Used on admin endpoints.

Behavior:

- reads bearer token
- resolves `IDP_SERVICE_URL` from Vault
- calls admin identity endpoint
- stores admin object on request

### `UserGuard`

Used on user endpoints.

Behavior:

- reads bearer token
- resolves `IDP_SERVICE_URL`
- calls user identity endpoint
- stores user object on request

### `InternalCommunicationGuard`

Used for trusted internal service traffic.

Behavior:

- checks `x-internal-communication-token`
- compares token to Vault secret

## Configuration And Boot Process

Application boot sequence:

1. validate environment using `Dotenv` and `ConfigValidator`
2. create Nest application
3. enable CORS
4. set global prefix
5. install validation pipe, serializer, and exception filter
6. attach Swagger with basic auth
7. start HTTP listener

### Boot Diagram

```mermaid
flowchart TD
    A[Process Start] --> B[Load Env]
    B --> C[Validate Config]
    C --> D[Create Nest App]
    D --> E[Register Global Middleware/Pipes/Filters]
    E --> F[Setup Swagger]
    F --> G[Listen On Port]
```

## Vault Integration

Vault is used as a runtime secret source rather than static application config.

Secrets include:

- provider credentials
- IDP service URL
- logger service URL
- internal communication tokens
- logging mode

Current Vault helper behavior:

- lazy authentication
- cached token
- retry once on `403`
- shared singleton access

## Logging Architecture

There are two distinct logging paths:

### Request Logging

Handled by `LoggerMiddleware`.

Captures:

- request metadata
- user agent
- client IP
- request body
- response body

### Error / External Logging

Handled by:

- `GlobalHttpExceptionFilter`
- `LoggerService`

The filter builds structured metadata and the logger service forwards it to an external logging service.

## Health Model

Health endpoints expose both infrastructure and worker signals.

### Endpoints

- `/health/live`
- `/health/ready`
- `/health`
- `/health/metrics`

### Semantics

`live`

- process exists and API can respond

`ready`

- database connectivity works

`metrics`

- worker-level in-memory counters and `lastRunAt`

## Failure Domains

The app spans multiple failure domains:

- API and DTO validation failures
- schema validation failures
- database failures
- Vault failures
- IDP failures
- external provider failures
- logging system failures

### Failure Containment Pattern

The design tries to isolate failures by:

- storing work durably before execution
- retrying transient execution issues
- marking permanently failed events as `DEAD`
- using health endpoints for visibility

## Trade-Offs

### Strengths

- simple deployment model
- no external queue required
- durable event persistence
- flexible provider abstraction
- strong payload contract model

### Trade-Offs

- polling introduces execution latency relative to message brokers
- DB-backed queue semantics require careful indexing and locking
- worker metrics are in-memory, not persisted across restarts
- external dependencies like Vault and IDP are runtime-critical

## Extension Points

The system is designed to be extended in several places.

### Add A New Channel

To add a new notification channel:

1. create a new handler implementing the event handler interface
2. create one or more providers implementing the notification provider interface
3. register them in `EventProcessingModule`
4. define a matching category in data

### Add A New Email Provider

To add another email provider:

1. implement `INotificationProvider`
2. return `supports('EMAIL')`
3. give it a unique `getKey()`
4. register it under `NOTIFICATION_PROVIDER`

### Add More Observability

You could extend:

- persistent metrics
- Prometheus export
- OpenTelemetry tracing
- audit logs around state transitions

## Recommended Reading Order

If you want to understand the code quickly, start with:

1. `src/main.ts`
2. `src/app.module.ts`
3. `src/event/event.repository.ts`
4. `src/event-processing/services/event-worker.service.ts`
5. `src/event-processing/services/job-executor.service.ts`
6. `src/event-processing/providers/provider.resolver.ts`
7. `src/vault/vault.ts`

## Summary

The application is essentially a database-backed notification orchestration engine built in NestJS.

Its most important architectural ideas are:

- event definitions are separated from event executions
- payloads are schema-validated
- events are stored durably before they are executed
- a scheduled worker performs execution asynchronously
- handlers and providers separate business routing from transport details
- Vault centralizes runtime secrets
