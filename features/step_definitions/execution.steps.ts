import * as assert from 'node:assert';
import { Given, When, Then, Before } from '@cucumber/cucumber';
import { ExecutionJob } from '../../src/domain/execution/execution-job.entity';
import {
  IExecutionJobRepository,
  IProcessedMessageRepository,
} from '../../src/application/ports/execution-job.repository.interface';
import { InMemoryMessaging } from '../../src/infrastructure/messaging/in-memory-messaging';
import { StartExecutionUseCase } from '../../src/application/use-cases/start-execution.use-case';
import { CancelExecutionUseCase } from '../../src/application/use-cases/cancel-execution.use-case';
import { AdvanceExecutionUseCase } from '../../src/application/use-cases/advance-execution.use-case';
import { FailExecutionUseCase } from '../../src/application/use-cases/fail-execution.use-case';
import { ExecutionMessageHandler } from '../../src/application/execution-message.handler';
import { buildEnvelope } from '../../src/shared/messaging/message.factory';
import { Commands } from '../../src/shared/messaging/contracts';

/** Repositório em memória — evita Mongo no BDD (o BDD prova o fluxo do saga, não a persistência). */
class InMemoryJobRepo implements IExecutionJobRepository {
  private store = new Map<string, ExecutionJob>();
  async create(job: ExecutionJob) {
    this.store.set(job.serviceOrderId, job);
    return job;
  }
  async findByServiceOrderId(id: string) {
    return this.store.get(id) ?? null;
  }
  async save(job: ExecutionJob) {
    this.store.set(job.serviceOrderId, job);
    return job;
  }
  async list() {
    return [...this.store.values()];
  }
}

class InMemoryProcessedRepo implements IProcessedMessageRepository {
  private seen = new Set<string>();
  async markIfNew(messageId: string) {
    if (this.seen.has(messageId)) return false;
    this.seen.add(messageId);
    return true;
  }
}

interface World {
  bus: InMemoryMessaging;
  repo: InMemoryJobRepo;
  advance: AdvanceExecutionUseCase;
  fail: FailExecutionUseCase;
}

const world: World = {} as World;

Given('um Execution Service com barramento em memória', function () {
  const bus = new InMemoryMessaging();
  const repo = new InMemoryJobRepo();
  const processed = new InMemoryProcessedRepo();

  const start = new StartExecutionUseCase(repo, bus);
  const cancel = new CancelExecutionUseCase(repo);
  const advance = new AdvanceExecutionUseCase(repo, bus);
  const fail = new FailExecutionUseCase(repo, bus);

  const handler = new ExecutionMessageHandler(bus, processed, start, cancel);
  handler.onModuleInit();

  world.bus = bus;
  world.repo = repo;
  world.advance = advance;
  world.fail = fail;
});

Before(function () {
  // world é reconstruído no Given de cada cenário (Contexto)
});

When(
  'chega o comando {string} para a OS {string}',
  async function (type: string, soId: string) {
    const payload =
      type === Commands.ExecutionStartRequested
        ? { serviceOrderId: soId, items: [{ description: 'serviço' }] }
        : { serviceOrderId: soId };
    await world.bus.publish(
      buildEnvelope({ type: type as any, serviceOrderId: soId, payload }),
    );
  },
);

When('a execução da OS {string} avança', async function (soId: string) {
  await world.advance.execute(soId);
});

When(
  'a execução da OS {string} falha com motivo {string}',
  async function (soId: string, reason: string) {
    await world.fail.execute(soId, reason);
  },
);

Then(
  'o job {string} fica no estado {string}',
  async function (soId: string, status: string) {
    const job = await world.repo.findByServiceOrderId(soId);
    assert.ok(job, `job ${soId} não encontrado`);
    assert.strictEqual(job!.status, status);
  },
);

Then(
  'o evento {string} é publicado para a OS {string}',
  function (type: string, soId: string) {
    const found = world.bus
      .publishedOfType(type)
      .some((m) => m.sagaId === soId);
    assert.ok(found, `evento ${type} para ${soId} não publicado`);
  },
);

Then(
  'o evento {string} é publicado para a OS {string} com motivo {string}',
  function (type: string, soId: string, reason: string) {
    const found = world.bus
      .publishedOfType(type)
      .some((m) => m.sagaId === soId && (m.payload as any).reason === reason);
    assert.ok(
      found,
      `evento ${type} para ${soId} com motivo "${reason}" não publicado`,
    );
  },
);
