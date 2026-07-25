import { FailExecutionUseCase } from './fail-execution.use-case';
import { IExecutionJobRepository } from '../ports/execution-job.repository.interface';
import { MessagePublisher } from '@/shared/messaging/messaging.ports';
import { ExecutionJob } from '@/domain/execution/execution-job.entity';
import { ExecutionStatus } from '@/domain/execution/execution-status.enum';
import { NotFoundError } from '@/shared/errors/domain.error';
import { Events } from '@/shared/messaging/contracts';

describe('FailExecutionUseCase', () => {
  let repo: jest.Mocked<IExecutionJobRepository>;
  let publisher: jest.Mocked<MessagePublisher>;
  let useCase: FailExecutionUseCase;

  beforeEach(() => {
    repo = {
      create: jest.fn(),
      findByServiceOrderId: jest.fn(),
      save: jest.fn((j) => Promise.resolve(j)),
      list: jest.fn(),
    };
    publisher = { publish: jest.fn().mockResolvedValue(undefined) };
    useCase = new FailExecutionUseCase(repo, publisher);
  });

  it('lança NotFound quando job não existe', async () => {
    repo.findByServiceOrderId.mockResolvedValue(null);
    await expect(useCase.execute('nope', 'x')).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('falha o job e publica execution.failed com reason', async () => {
    repo.findByServiceOrderId.mockResolvedValue(
      ExecutionJob.enqueue('so-1', []),
    );

    const job = await useCase.execute('so-1', 'peça em falta', 'corr-1');

    expect(job.status).toBe(ExecutionStatus.Failed);
    expect(publisher.publish).toHaveBeenCalledTimes(1);
    const env = publisher.publish.mock.calls[0][0];
    expect(env.type).toBe(Events.ExecutionFailed);
    expect(env.payload).toEqual({
      serviceOrderId: 'so-1',
      reason: 'peça em falta',
    });
    expect(env.correlationId).toBe('corr-1');
  });

  it('usa reason default quando vazio', async () => {
    repo.findByServiceOrderId.mockResolvedValue(
      ExecutionJob.enqueue('so-2', []),
    );
    await useCase.execute('so-2', '');
    const env = publisher.publish.mock.calls[0][0];
    expect((env.payload as any).reason).toBe('unspecified failure');
  });

  it('idempotente: job já Failed não republica', async () => {
    const j = ExecutionJob.enqueue('so-3', []);
    j.fail('primeiro');
    repo.findByServiceOrderId.mockResolvedValue(j);

    await useCase.execute('so-3', 'segundo');

    expect(publisher.publish).not.toHaveBeenCalled();
  });
});
