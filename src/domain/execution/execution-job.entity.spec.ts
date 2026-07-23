import { ExecutionJob } from './execution-job.entity';
import { ExecutionStatus } from './execution-status.enum';
import { InvalidTransitionError } from '@/shared/errors/domain.error';

describe('ExecutionJob (domain)', () => {
  const items = [{ description: 'Trocar óleo' }, { description: 'Alinhar' }];

  describe('enqueue', () => {
    it('cria job Queued com histórico inicial', () => {
      const now = new Date('2026-07-06T12:00:00.000Z');
      const job = ExecutionJob.enqueue('so-1', items, now);

      expect(job.serviceOrderId).toBe('so-1');
      expect(job.status).toBe(ExecutionStatus.Queued);
      expect(job.items).toEqual(items);
      expect(job.history).toHaveLength(1);
      expect(job.history[0]).toMatchObject({
        status: ExecutionStatus.Queued,
        at: now,
        note: 'enqueued',
      });
      expect(job.createdAt).toBe(now);
      expect(job.updatedAt).toBe(now);
    });

    it('tolera items undefined', () => {
      const job = ExecutionJob.enqueue('so-x', undefined as any);
      expect(job.items).toEqual([]);
    });
  });

  describe('constructor defaults', () => {
    it('preenche defaults quando props parciais', () => {
      const job = new ExecutionJob({
        serviceOrderId: 'so-2',
        status: ExecutionStatus.Queued,
        items: undefined as any,
        history: undefined as any,
      });
      expect(job.items).toEqual([]);
      expect(job.history).toEqual([]);
      expect(job.createdAt).toBeInstanceOf(Date);
      expect(job.updatedAt).toBe(job.createdAt);
    });
  });

  describe('advance', () => {
    it('Queued -> InProgress -> Completed', () => {
      const job = ExecutionJob.enqueue('so-3', items);

      expect(job.canAdvance()).toBe(true);
      expect(job.advance('start')).toBe(ExecutionStatus.InProgress);
      expect(job.status).toBe(ExecutionStatus.InProgress);

      expect(job.canAdvance()).toBe(true);
      expect(job.advance('done')).toBe(ExecutionStatus.Completed);
      expect(job.status).toBe(ExecutionStatus.Completed);

      expect(job.canAdvance()).toBe(false);
      expect(job.isTerminal()).toBe(true);
      expect(job.history.map((h) => h.status)).toEqual([
        ExecutionStatus.Queued,
        ExecutionStatus.InProgress,
        ExecutionStatus.Completed,
      ]);
    });

    it('lança ao avançar job terminal', () => {
      const job = ExecutionJob.enqueue('so-4', items);
      job.advance();
      job.advance();
      expect(() => job.advance()).toThrow(InvalidTransitionError);
    });

    it('atualiza updatedAt ao transicionar', () => {
      const t0 = new Date('2026-07-06T12:00:00.000Z');
      const t1 = new Date('2026-07-06T12:05:00.000Z');
      const job = ExecutionJob.enqueue('so-5', items, t0);
      job.advance('x', t1);
      expect(job.updatedAt).toBe(t1);
    });
  });

  describe('cancel (compensação)', () => {
    it('cancela um job Queued', () => {
      const job = ExecutionJob.enqueue('so-6', items);
      expect(job.cancel()).toBe(true);
      expect(job.status).toBe(ExecutionStatus.Cancelled);
      expect(job.history.at(-1)).toMatchObject({
        status: ExecutionStatus.Cancelled,
      });
    });

    it('cancela um job InProgress', () => {
      const job = ExecutionJob.enqueue('so-7', items);
      job.advance();
      expect(job.cancel('rollback')).toBe(true);
      expect(job.status).toBe(ExecutionStatus.Cancelled);
    });

    it('é idempotente (segundo cancel é no-op)', () => {
      const job = ExecutionJob.enqueue('so-8', items);
      job.cancel();
      const before = job.history.length;
      expect(job.cancel()).toBe(false);
      expect(job.history.length).toBe(before);
    });

    it('não cancela um job Completed', () => {
      const job = ExecutionJob.enqueue('so-9', items);
      job.advance();
      job.advance();
      expect(() => job.cancel()).toThrow(InvalidTransitionError);
    });

    it('não cancela um job Failed', () => {
      const job = ExecutionJob.enqueue('so-9b', items);
      job.fail('boom');
      expect(() => job.cancel()).toThrow(InvalidTransitionError);
    });
  });

  describe('fail', () => {
    it('falha um job Queued', () => {
      const job = ExecutionJob.enqueue('so-10', items);
      job.fail('peça em falta');
      expect(job.status).toBe(ExecutionStatus.Failed);
      expect(job.history.at(-1)).toMatchObject({
        status: ExecutionStatus.Failed,
        note: 'peça em falta',
      });
    });

    it('falha um job InProgress', () => {
      const job = ExecutionJob.enqueue('so-11', items);
      job.advance();
      job.fail('falha na bancada');
      expect(job.status).toBe(ExecutionStatus.Failed);
    });

    it('é idempotente', () => {
      const job = ExecutionJob.enqueue('so-12', items);
      job.fail('x');
      const before = job.history.length;
      job.fail('y');
      expect(job.history.length).toBe(before);
    });

    it('não falha um job Completed', () => {
      const job = ExecutionJob.enqueue('so-13', items);
      job.advance();
      job.advance();
      expect(() => job.fail('tarde demais')).toThrow(InvalidTransitionError);
    });

    it('não falha um job Cancelled', () => {
      const job = ExecutionJob.enqueue('so-13b', items);
      job.cancel();
      expect(() => job.fail('tarde')).toThrow(InvalidTransitionError);
    });
  });
});
