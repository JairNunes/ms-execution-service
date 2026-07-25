import {
  GetExecutionUseCase,
  ListExecutionsUseCase,
} from './query-execution.use-case';
import { IExecutionJobRepository } from '../ports/execution-job.repository.interface';
import { ExecutionJob } from '@/domain/execution/execution-job.entity';
import { NotFoundError } from '@/shared/errors/domain.error';

describe('Query use-cases', () => {
  let repo: jest.Mocked<IExecutionJobRepository>;

  beforeEach(() => {
    repo = {
      create: jest.fn(),
      findByServiceOrderId: jest.fn(),
      save: jest.fn(),
      list: jest.fn(),
    };
  });

  describe('GetExecutionUseCase', () => {
    it('retorna o job quando existe', async () => {
      const j = ExecutionJob.enqueue('so-1', []);
      repo.findByServiceOrderId.mockResolvedValue(j);
      const got = await new GetExecutionUseCase(repo).execute('so-1');
      expect(got).toBe(j);
    });

    it('lança NotFound quando não existe', async () => {
      repo.findByServiceOrderId.mockResolvedValue(null);
      await expect(
        new GetExecutionUseCase(repo).execute('nope'),
      ).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('ListExecutionsUseCase', () => {
    it('retorna a fila', async () => {
      const jobs = [
        ExecutionJob.enqueue('a', []),
        ExecutionJob.enqueue('b', []),
      ];
      repo.list.mockResolvedValue(jobs);
      const got = await new ListExecutionsUseCase(repo).execute();
      expect(got).toEqual(jobs);
    });
  });
});
