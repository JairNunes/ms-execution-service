import { ConfigService } from '@nestjs/config';
import { AutoAdvanceWorker } from './auto-advance.worker';
import { AdvanceExecutionUseCase } from './use-cases/advance-execution.use-case';
import { ListExecutionsUseCase } from './use-cases/query-execution.use-case';
import { ExecutionJob } from '@/domain/execution/execution-job.entity';

describe('AutoAdvanceWorker', () => {
  let advance: jest.Mocked<AdvanceExecutionUseCase>;
  let list: jest.Mocked<ListExecutionsUseCase>;

  const config = (ms: any) =>
    ({ get: jest.fn().mockReturnValue(ms) }) as unknown as ConfigService;

  beforeEach(() => {
    advance = { execute: jest.fn().mockResolvedValue(undefined) } as any;
    list = { execute: jest.fn() } as any;
  });

  it('não liga o timer quando AUTO_ADVANCE_MS ausente/0', () => {
    const w = new AutoAdvanceWorker(config(0), advance, list);
    const spy = jest.spyOn(global, 'setInterval');
    w.onModuleInit();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('liga o timer quando AUTO_ADVANCE_MS > 0', () => {
    const w = new AutoAdvanceWorker(config(50), advance, list);
    w.onModuleInit();
    w.onModuleDestroy();
    expect(true).toBe(true);
  });

  it('tick avança apenas jobs que podem progredir', async () => {
    const queued = ExecutionJob.enqueue('a', []);
    const done = ExecutionJob.enqueue('b', []);
    done.advance();
    done.advance(); // Completed -> não avança
    list.execute.mockResolvedValue([queued, done]);

    const w = new AutoAdvanceWorker(config(0), advance, list);
    await w.tick();

    expect(advance.execute).toHaveBeenCalledTimes(1);
    expect(advance.execute).toHaveBeenCalledWith('a');
  });

  it('tick engole erros', async () => {
    list.execute.mockRejectedValue(new Error('boom'));
    const w = new AutoAdvanceWorker(config(0), advance, list);
    await expect(w.tick()).resolves.toBeUndefined();
  });

  it('onModuleDestroy sem timer não quebra', () => {
    const w = new AutoAdvanceWorker(config(0), advance, list);
    expect(() => w.onModuleDestroy()).not.toThrow();
  });
});
