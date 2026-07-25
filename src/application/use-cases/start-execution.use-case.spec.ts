import { StartExecutionUseCase } from './start-execution.use-case';
import { IExecutionJobRepository } from '../ports/execution-job.repository.interface';
import { MessagePublisher } from '@/shared/messaging/messaging.ports';
import { ExecutionJob } from '@/domain/execution/execution-job.entity';
import { ExecutionStatus } from '@/domain/execution/execution-status.enum';
import { Events } from '@/shared/messaging/contracts';

describe('StartExecutionUseCase', () => {
  let repo: jest.Mocked<IExecutionJobRepository>;
  let publisher: jest.Mocked<MessagePublisher>;
  let useCase: StartExecutionUseCase;

  beforeEach(() => {
    repo = {
      create: jest.fn((j) => Promise.resolve(j)),
      findByServiceOrderId: jest.fn(),
      save: jest.fn((j) => Promise.resolve(j)),
      list: jest.fn(),
    };
    publisher = { publish: jest.fn().mockResolvedValue(undefined) };
    useCase = new StartExecutionUseCase(repo, publisher);
  });

  it('cria job Queued e publica execution.started', async () => {
    repo.findByServiceOrderId.mockResolvedValue(null);

    const job = await useCase.execute({
      serviceOrderId: 'so-1',
      items: [{ description: 'Trocar óleo' }],
      correlationId: 'corr-1',
    });

    expect(job.status).toBe(ExecutionStatus.Queued);
    expect(repo.create).toHaveBeenCalled();
    expect(publisher.publish).toHaveBeenCalledTimes(1);
    const env = publisher.publish.mock.calls[0][0];
    expect(env.type).toBe(Events.ExecutionStarted);
    expect(env.correlationId).toBe('corr-1');
    expect(env.payload).toEqual({ serviceOrderId: 'so-1' });
  });

  it('é idempotente: job existente não recria nem republica', async () => {
    const existing = ExecutionJob.enqueue('so-2', []);
    repo.findByServiceOrderId.mockResolvedValue(existing);

    const job = await useCase.execute({ serviceOrderId: 'so-2', items: [] });

    expect(job).toBe(existing);
    expect(repo.create).not.toHaveBeenCalled();
    expect(publisher.publish).not.toHaveBeenCalled();
  });
});
