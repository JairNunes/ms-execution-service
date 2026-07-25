import { AdvanceExecutionUseCase } from './advance-execution.use-case';
import { IExecutionJobRepository } from '../ports/execution-job.repository.interface';
import { MessagePublisher } from '@/shared/messaging/messaging.ports';
import { ExecutionJob } from '@/domain/execution/execution-job.entity';
import { ExecutionStatus } from '@/domain/execution/execution-status.enum';
import { NotFoundError } from '@/shared/errors/domain.error';
import { Events } from '@/shared/messaging/contracts';

describe('AdvanceExecutionUseCase', () => {
  let repo: jest.Mocked<IExecutionJobRepository>;
  let publisher: jest.Mocked<MessagePublisher>;
  let useCase: AdvanceExecutionUseCase;

  beforeEach(() => {
    repo = {
      create: jest.fn(),
      findByServiceOrderId: jest.fn(),
      save: jest.fn((j) => Promise.resolve(j)),
      list: jest.fn(),
    };
    publisher = { publish: jest.fn().mockResolvedValue(undefined) };
    useCase = new AdvanceExecutionUseCase(repo, publisher);
  });

  it('lança NotFound quando job não existe', async () => {
    repo.findByServiceOrderId.mockResolvedValue(null);
    await expect(useCase.execute('nope')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('Queued -> InProgress: salva sem publicar evento', async () => {
    repo.findByServiceOrderId.mockResolvedValue(
      ExecutionJob.enqueue('so-1', []),
    );
    const job = await useCase.execute('so-1');
    expect(job.status).toBe(ExecutionStatus.InProgress);
    expect(publisher.publish).not.toHaveBeenCalled();
    expect(repo.save).toHaveBeenCalled();
  });

  it('InProgress -> Completed: publica execution.completed', async () => {
    const j = ExecutionJob.enqueue('so-2', []);
    j.advance(); // -> InProgress
    repo.findByServiceOrderId.mockResolvedValue(j);

    const job = await useCase.execute('so-2', 'corr-2');

    expect(job.status).toBe(ExecutionStatus.Completed);
    expect(publisher.publish).toHaveBeenCalledTimes(1);
    const env = publisher.publish.mock.calls[0][0];
    expect(env.type).toBe(Events.ExecutionCompleted);
    expect(env.correlationId).toBe('corr-2');
  });

  it('no-op quando job já é terminal', async () => {
    const j = ExecutionJob.enqueue('so-3', []);
    j.advance();
    j.advance(); // Completed
    repo.findByServiceOrderId.mockResolvedValue(j);

    const job = await useCase.execute('so-3');
    expect(job.status).toBe(ExecutionStatus.Completed);
    expect(publisher.publish).not.toHaveBeenCalled();
    expect(repo.save).not.toHaveBeenCalled();
  });
});
