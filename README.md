# ms-execution-service

Saga participant for an auto repair shop: it queues the repair job of a service order when the orchestrator asks, moves the job through its own state machine on MongoDB, and reports the result as an event over SNS/SQS.

[![CI](https://github.com/JairNunes/ms-execution-service/actions/workflows/ci.yml/badge.svg)](https://github.com/JairNunes/ms-execution-service/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)
![NestJS](https://img.shields.io/badge/NestJS-10-E0234E?style=flat-square&logo=nestjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-7-47A248?style=flat-square&logo=mongodb&logoColor=white)
![AWS SNS and SQS](https://img.shields.io/badge/AWS-SNS%20%2B%20SQS-FF9900?style=flat-square)

## What this project shows

- **The job is a state machine that keeps its own history.** [`execution-job.entity.ts`](src/domain/execution/execution-job.entity.ts) imports no framework. Each transition appends to `history[]`, and the whole job is stored as one document ([`execution-job.schema.ts`](src/infrastructure/persistence/execution-job.schema.ts)).
- **Consumers are idempotent with one atomic write.** [`mongoose-processed-message.repository.ts`](src/infrastructure/persistence/mongoose-processed-message.repository.ts) inserts the `messageId` under a unique index and reads a duplicate-key error as "already processed". [`execution-message.handler.ts`](src/application/execution-message.handler.ts) runs the use case only when the insert succeeds.
- **A compensation that arrives early is handled.** [`cancel-execution.use-case.ts`](src/application/use-cases/cancel-execution.use-case.ts) stores a `Cancelled` placeholder when the cancel command comes before the start. [`start-execution.use-case.ts`](src/application/use-cases/start-execution.use-case.ts) then ignores a start for a job that exists.
- **Persistence is tested on a real MongoDB engine.** [`mongoose-repositories.integration.spec.ts`](src/infrastructure/persistence/mongoose-repositories.integration.spec.ts) runs the repositories, the dedupe insert included, on `mongodb-memory-server`.
- **The correlation id follows the work into the logs.** [`correlation-id.ts`](src/shared/logging/correlation-id.ts) keeps it in `AsyncLocalStorage` for HTTP requests and consumed messages. [`winston.config.ts`](src/shared/logging/winston.config.ts) adds it to every record written in that context.

## Architecture

The saga from this service's point of view, with the names from [`contracts.ts`](src/shared/messaging/contracts.ts). Solid arrows are commands and HTTP calls. Dashed arrows are events.

```mermaid
sequenceDiagram
    participant OS as ms-os-service
    participant Exec as ms-execution-service
    actor Operator
    OS->>Exec: execution.start.requested
    Exec-->>OS: execution.started
    Operator->>Exec: POST /executions/{serviceOrderId}/advance
    Note over Exec: InProgress
    alt job completes
        Operator->>Exec: POST /executions/{serviceOrderId}/advance
        Exec-->>OS: execution.completed
    else job fails
        Operator->>Exec: POST /executions/{serviceOrderId}/fail
        Exec-->>OS: execution.failed
    end
    opt compensation
        OS->>Exec: execution.cancel.requested
        Note over Exec: Cancelled, no event published
    end
```

Job states, from [`execution-job.entity.ts`](src/domain/execution/execution-job.entity.ts):

```mermaid
stateDiagram-v2
    [*] --> Queued: execution.start.requested
    Queued --> InProgress: advance
    InProgress --> Completed: advance
    Queued --> Failed: fail
    InProgress --> Failed: fail
    Queued --> Cancelled: execution.cancel.requested
    InProgress --> Cancelled: execution.cancel.requested
    Completed --> [*]
    Failed --> [*]
    Cancelled --> [*]
```

- The repair work is simulated. A job advances through the REST routes, or on a timer when `AUTO_ADVANCE_MS` is greater than zero ([`auto-advance.worker.ts`](src/application/auto-advance.worker.ts)).
- MongoDB fits the aggregate: one document per order, read by `serviceOrderId`, with a history of variable length and no relational queries.
- A cancel command for a `Completed` job is ignored. The work is done and cannot be undone here.
- With `MESSAGING_DRIVER=awssqs` the service long-polls one SQS queue for commands and publishes events to one SNS topic. It deletes a message only after the handler returns without error.

## Tech stack

- Node.js 20, TypeScript 5, NestJS 10, MongoDB 7 with Mongoose 8
- AWS SNS and SQS through AWS SDK v3, LocalStack 3 in `docker-compose.yml`
- REST with class-validator, Swagger UI at `/docs`, health check with `@nestjs/terminus` at `/health`, Winston logs
- Jest 29, `mongodb-memory-server` and Cucumber 10 for tests; Docker multi-stage image, Kubernetes manifests, GitHub Actions, SonarQube project file

## Run it locally

```bash
# Option A: everything in containers
docker compose up --build

# Option B: database in a container, app with hot reload
cp .env.example .env
docker compose up -d mongo
npm install
npm run start:dev
```

Either way the API listens on `http://localhost:3000` (Swagger at `/docs`, health at `/health`), with MongoDB on port 27017. Option A sets `MESSAGING_DRIVER=awssqs` and starts LocalStack on port 4566, where [`localstack-init.sh`](scripts/localstack-init.sh) creates the `execution-events` topic and the `execution-commands` queue. Option B uses `MESSAGING_DRIVER=inmemory`. A Postman collection for the routes is in [`postman/`](postman), and the configuration is listed in [`.env.example`](.env.example).

A job exists only after a start command. With option A, send one to the queue and drive the job over REST:

```bash
docker compose exec localstack awslocal sqs send-message \
  --queue-url http://localhost:4566/000000000000/execution-commands \
  --message-body '{"messageId":"m-1","sagaId":"so-1","correlationId":"c-1","type":"execution.start.requested","occurredAt":"2026-01-01T00:00:00Z","source":"os-service","payload":{"serviceOrderId":"so-1","items":[{"description":"Oil change"}]}}'
curl -X POST http://localhost:3000/executions/so-1/advance   # Queued -> InProgress
curl -X POST http://localhost:3000/executions/so-1/advance   # InProgress -> Completed, publishes execution.completed
```

**Running the whole saga.** Jobs are created only by saga commands, and in `inmemory` mode nothing delivers a command to a running instance. No compose file starts the three services together, and each repository's compose brings its own LocalStack on port 4566. To run the flow end to end, set `MESSAGING_DRIVER=awssqs` in all three, point them at one LocalStack or AWS account, and create the wiring by hand: topic `saga-commands` delivers to queues `billing-commands` and `execution-commands`; topics `billing-events` and `execution-events` deliver to queue `os-events`. The names are the defaults in each `.env.example`.

## Tests

```bash
npm run lint        # ESLint with --fix
npm test            # unit and integration tests (Jest)
npm run test:cov    # the same with coverage, fails under 80%
npm run test:bdd    # Cucumber scenarios
```

- **Unit:** the job entity, use cases, the message handler, the auto-advance worker, the in-memory bus and the correlation id helper.
- **Integration:** the Mongoose repositories on `mongodb-memory-server`, which downloads a MongoDB binary on first use.
- **BDD:** three scenarios in [`features/execution.feature`](features/execution.feature): the happy path, a failure that publishes `execution.failed`, and a cancel applied twice. The Gherkin text is in Portuguese.
- The 80% threshold in [`package.json`](package.json) covers the domain, application and in-memory messaging code. The SNS/SQS adapter has no automated tests.

## Project structure

```
src/
  domain/                  # ExecutionJob entity and status enum
  application/             # use cases, ports, message handler, auto-advance worker
  infrastructure/          # Mongoose schemas and repositories, in-memory and SNS/SQS messaging adapters
  modules/                 # NestJS controllers: executions, health
  shared/                  # message contracts, envelope factory, logging, errors, HTTP filter
features/                  # Gherkin feature and step definitions
scripts/                   # LocalStack init script
k8s/                       # namespace, configmap, secret, deployment, service, HPA
postman/                   # Postman collection
```

## Design decisions and trade-offs

- **Orchestration over choreography.** This service does not know the order lifecycle. It handles two commands and reports three events, so the saga rules stay in the orchestrator. Cost: it cannot act on its own. A job exists only after the orchestrator sends the start command.
- **Idempotent consumers.** SQS delivers at least once, so the handler records the `messageId` before it runs the use case, and the unique index decides which delivery wins. Cost: if the use case fails after the insert, the redelivered message is skipped. The effect is at most once.
- **Compensations as explicit commands.** `execution.cancel.requested` cancels a job and can arrive twice or before the start. Cost: the contract has no cancel confirmation event, and the orchestrator in [ms-os-service](https://github.com/JairNunes/ms-os-service) does not send this command yet.
- **In-memory versus SNS/SQS adapter.** One port ([`messaging.ports.ts`](src/shared/messaging/messaging.ports.ts)) has both, selected in [`messaging.module.ts`](src/infrastructure/messaging/messaging.module.ts). Cost: the in-memory bus delivers synchronously in process, so it does not reproduce redelivery or visibility timeouts.
- **Database per service.** MongoDB here, PostgreSQL in the other two services. The job is one document with a unique `serviceOrderId` ([`execution-job.schema.ts`](src/infrastructure/persistence/execution-job.schema.ts)). Cost: there are no cross-service queries, and there is a second database technology to operate.

**Limits.** The message contracts are one file copied into each of the three repositories, not a shared package. There is no outbox: the job is saved and the event is published in two steps. The init script subscribes the queue to a local topic named `execution-commands-topic`, not to the orchestrator's `saga-commands`. No dead-letter queue or retry policy is defined. The REST API has no authentication. There is no deployment pipeline.

## CI/CD

[`ci.yml`](.github/workflows/ci.yml) runs on push and pull request: install, lint, unit tests with coverage, BDD with Cucumber, build. The Docker image build runs on pushes to `main`. The SonarQube scan step runs only when the `SONAR_TOKEN` and `SONAR_HOST_URL` repository secrets are configured ([`sonar-project.properties`](sonar-project.properties)). There is no deploy step. The manifests in [`k8s/`](k8s) are examples to apply by hand. [`k8s/secret.yaml`](k8s/secret.yaml) holds placeholders, not real credentials, and the image in the deployment is a template variable.

## Related repositories

- [ms-os-service](https://github.com/JairNunes/ms-os-service): orchestrator. Service order state machine, commands and compensations, PostgreSQL.
- [ms-billing-service](https://github.com/JairNunes/ms-billing-service): participant. Quotes and Mercado Pago payments, PostgreSQL.
- The three services share no code. Each keeps its own copy of [`src/shared/messaging/contracts.ts`](src/shared/messaging/contracts.ts).

## Context

Started as a capstone project for a postgraduate program in software architecture (FIAP, 2026). I keep it public as a sample of how I design and build.

## License

MIT. See [LICENSE](LICENSE).
