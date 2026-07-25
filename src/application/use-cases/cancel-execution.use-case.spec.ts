import { CancelExecutionUseCase } from './cancel-execution.use-case';
import { IExecutionJobRepository } from '../ports/execution-job.repository.interface';
import { ExecutionJob } from '@/domain/execution/execution-job.entity';
import { ExecutionStatus } from '@/domain/execution/execution-status.enum';

describe('CancelExecutionUseCase', () => {
  let repo: jest.Mocked<IExecutionJobRepository>;
  let useCase: CancelExecutionUseCase;

  beforeEach(() => {
    repo = {
      create: jest.fn(),
      findByServiceOrderId: jest.fn(),
      save: jest.fn((j) => Promise.resolve(j)),
      list: jest.fn(),
    };
    useCase = new CancelExecutionUseCase(repo);
  });

  it('cancela um job Queued existente', async () => {
    repo.findByServiceOrderId.mockResolvedValue(
      ExecutionJob.enqueue('so-1', []),
    );
    const job = await useCase.execute('so-1');
    expect(job.status).toBe(ExecutionStatus.Cancelled);
    expect(repo.save).toHaveBeenCalled();
  });

  it('cria placeholder Cancelled quando job não existe', async () => {
    repo.findByServiceOrderId.mockResolvedValue(null);
    const job = await useCase.execute('so-2');
    expect(job.status).toBe(ExecutionStatus.Cancelled);
    expect(repo.save).toHaveBeenCalled();
  });

  it('ignora cancel de job já Completed', async () => {
    const j = ExecutionJob.enqueue('so-3', []);
    j.advance();
    j.advance();
    repo.findByServiceOrderId.mockResolvedValue(j);

    const job = await useCase.execute('so-3');
    expect(job.status).toBe(ExecutionStatus.Completed);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('idempotente: cancelar job já Cancelled não quebra', async () => {
    const j = ExecutionJob.enqueue('so-4', []);
    j.cancel();
    repo.findByServiceOrderId.mockResolvedValue(j);
    const job = await useCase.execute('so-4');
    expect(job.status).toBe(ExecutionStatus.Cancelled);
  });
});
