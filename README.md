# Execution Service — FIAP Tech Challenge Fase 4

Microsserviço **participante** do Saga da oficina mecânica. É a **fila de execução / produção**:
recebe a ordem de trabalho aprovada, coloca na esteira, executa e reporta o resultado ao
orquestrador. **Não é o orquestrador** — é burro e idempotente, conforme o
contrato do Saga (`src/shared/messaging/contracts.ts`).

- **Stack:** NestJS 10 + TypeScript, Clean Architecture (domain / application / infrastructure).
- **Banco:** **MongoDB (NoSQL)** via `@nestjs/mongoose`.
- **Mensageria:** SNS/SQS (prod / LocalStack) ou in-memory (dev/testes), selecionável por env.

---

## Papel no Saga (orquestrado)

O **OS Service** orquestra. O Execution só reage a comandos e publica eventos:

| Direção | Mensagem | O que faz |
|---|---|---|
| **consome** | `execution.start.requested` | cria/enfileira o `ExecutionJob` (Queued) e publica `execution.started`; a esteira progride para `InProgress` e, ao concluir, publica `execution.completed` |
| **consome** | `execution.cancel.requested` (compensação) | marca o job `Cancelled` de forma idempotente |
| **publica** | `execution.started` | job entrou na fila |
| **publica** | `execution.completed` | produção concluída → OS vai a `Finalized` |
| **publica** | `execution.failed {serviceOrderId, reason}` | falha → orquestrador **compensa** (refund + cancel quote) → OS `Failed` |

Como "executar de verdade" está fora do escopo, a progressão da esteira é **controlável** para a
demo (endpoints `advance`/`fail`, ou auto-advance por timer).

State machine do job:

```
Queued ──advance──> InProgress ──advance──> Completed
   │                    │
   └────── cancel/fail ─┴──> Cancelled | Failed   (terminais)
```

### Idempotência

- Toda mensagem consumida é registrada em `processed_messages` por `messageId` (índice único).
  Reprocessar a mesma mensagem é no-op.
- As operações de domínio também são idempotentes (`cancel`/`fail` repetidos não duplicam efeito;
  `start` de um job existente não recria nem republica).
- `correlationId` do envelope é propagado para os logs (Winston + AsyncLocalStorage).

---

## Por que NoSQL (MongoDB) aqui

O `ExecutionJob` é um **documento agregado e semiestruturado**, não uma malha relacional:

1. **Histórico embutido e de tamanho variável.** Cada job carrega um array `history[]` (transições
   com timestamp e nota) e `items[]`. Em SQL isso viraria tabelas filhas + joins; em Mongo é um
   único documento coeso, lido/escrito atomicamente — exatamente o padrão *document store*.
2. **Acesso por chave.** A fila é sempre consultada por `serviceOrderId` (o `sagaId`). Não há
   consultas relacionais cruzando entidades de outros serviços — o contrato **proíbe** um serviço
   ler o banco de outro. Um agregado por chave casa perfeitamente com Mongo.
3. **Schema evolutivo.** O que significa "executar" muda (mais campos de telemetria de esteira no
   futuro) sem migração de tabela.
4. **Diversidade de persistência no desafio.** A Fase 4 pede bancos distintos por serviço (OS e
   Billing em PostgreSQL); o Execution em Mongo demonstra poliglot persistence e o isolamento de
   dados por serviço do Saga.

Idempotência é garantida por **índice único** (`serviceOrderId` no job, `messageId` em
`processed_messages`) — o Mongo entrega isso nativamente (erro E11000 na duplicata).

---

## Arquitetura (Clean Architecture)

```
src/
  domain/execution/          # entidade ExecutionJob + state machine (puro, sem framework)
  application/
    use-cases/               # start / advance / fail / cancel / query
    ports/                   # interfaces de repositório + tokens DI
    execution-message.handler.ts  # cola barramento->use-case, com dedupe idempotente
    auto-advance.worker.ts   # timer opcional de esteira
  infrastructure/
    persistence/             # schemas Mongoose + repositórios
    messaging/               # InMemory + SnsSqs adapters, seleção por env
  modules/                   # executions (REST) + health (terminus)
  shared/                    # messaging/contracts.ts (cópia do contrato), logging, errors
features/                    # BDD (cucumber)
```

O domínio não conhece Mongoose nem AWS: depende de **portas** (`IExecutionJobRepository`,
`MessagePublisher`/`MessageConsumer`), e a infraestrutura injeta os adapters.

---

## Endpoints (Swagger em `/docs`)

| Método | Rota | Descrição |
|---|---|---|
| `GET` | `/executions` | lista a fila de execução |
| `GET` | `/executions/:serviceOrderId` | consulta um job |
| `POST` | `/executions/:serviceOrderId/advance` | avança a esteira (publica `execution.completed` ao concluir) |
| `POST` | `/executions/:serviceOrderId/fail` | força falha (publica `execution.failed`) — para demonstrar compensação |
| `GET` | `/health` | health check (MongoDB via `MongooseHealthIndicator` + memória) |

Coleção Postman em [`postman/`](./postman).

---

## Como rodar

### Local (dev, sem AWS)

```bash
cp .env.example .env          # MESSAGING_DRIVER=inmemory por padrão
docker run -d -p 27017:27017 mongo:7   # ou aponte MONGODB_URI para seu Mongo
npm install
npm run start:dev
# Swagger: http://localhost:3000/docs
```

### docker-compose (serviço + MongoDB + LocalStack)

```bash
docker compose up --build
```

Sobe o Execution (`MESSAGING_DRIVER=awssqs` apontando para o LocalStack), um MongoDB e o LocalStack
com SNS/SQS provisionados (`scripts/localstack-init.sh`).

### Demo do fluxo (com in-memory)

```bash
# start chega via comando; para a demo, use os endpoints da esteira:
curl -X POST localhost:3000/executions/so-demo-1/advance   # Queued -> InProgress
curl -X POST localhost:3000/executions/so-demo-1/advance   # InProgress -> Completed (publica execution.completed)
# ou demonstre compensação:
curl -X POST localhost:3000/executions/so-demo-1/fail -H 'Content-Type: application/json' -d '{"reason":"peça em falta"}'
```

Auto-advance opcional: `AUTO_ADVANCE_MS=3000` avança todos os jobs a cada 3s.

---

## Testes e qualidade

```bash
npm run lint
npm test -- --coverage     # unitários + integração Mongoose (mongodb-memory-server); threshold 80%
npm run test:bdd           # cenários Gherkin (feliz + falha + compensação)
```

- **Cobertura mínima 80%** configurada em `coverageThreshold` (`package.json`) e cumprida com folga.
- A camada Mongoose é testada com **`mongodb-memory-server`** (sem Mongo real).
- A mensageria é testada com o adapter **in-memory**.
- **BDD** (`@cucumber/cucumber`) em [`features/execution.feature`](./features/execution.feature).
- CI em [`.github/workflows/ci.yml`](./.github/workflows/ci.yml): install → lint → test (coverage)
  → BDD → build → **SonarQube** (`sonar-project.properties`) → docker build.

---

## Kubernetes

Manifests em [`k8s/`](./k8s): `namespace`, `configmap`, `secret`, `deployment` (probes em `/health`),
`service`, `hpa` (CPU/memória, 2–10 réplicas).

## Contrato

Fonte da verdade:
[`../contracts/messaging-contracts.ts`](../contracts/messaging-contracts.ts) (copiado idêntico em
`src/shared/messaging/contracts.ts`).
