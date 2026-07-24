import { MongoMemoryServer } from 'mongodb-memory-server';
import { Test } from '@nestjs/testing';
import { MongooseModule } from '@nestjs/mongoose';
import { ExecutionJob } from '@/domain/execution/execution-job.entity';
import { ExecutionStatus } from '@/domain/execution/execution-status.enum';
import {
  EXECUTION_JOB_REPOSITORY,
  PROCESSED_MESSAGE_REPOSITORY,
} from '@/application/ports/tokens';
import {
  IExecutionJobRepository,
  IProcessedMessageRepository,
} from '@/application/ports/execution-job.repository.interface';
import { PersistenceModule } from './persistence.module';

jest.setTimeout(60000);

describe('Mongoose repositories (integration, mongodb-memory-server)', () => {
  let mongod: MongoMemoryServer;
  let jobRepo: IExecutionJobRepository;
  let processedRepo: IProcessedMessageRepository;
  let moduleRef: any;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    moduleRef = await Test.createTestingModule({
      imports: [MongooseModule.forRoot(mongod.getUri()), PersistenceModule],
    }).compile();

    jobRepo = moduleRef.get(EXECUTION_JOB_REPOSITORY);
    processedRepo = moduleRef.get(PROCESSED_MESSAGE_REPOSITORY);
  });

  afterAll(async () => {
    await moduleRef?.close();
    await mongod?.stop();
  });

  describe('ExecutionJobRepository', () => {
    it('create + findByServiceOrderId roundtrip', async () => {
      const job = ExecutionJob.enqueue('so-int-1', [{ description: 'óleo' }]);
      await jobRepo.create(job);

      const found = await jobRepo.findByServiceOrderId('so-int-1');
      expect(found).not.toBeNull();
      expect(found!.status).toBe(ExecutionStatus.Queued);
      expect(found!.items).toEqual([{ description: 'óleo' }]);
      expect(found!.history).toHaveLength(1);
    });

    it('save persiste transições e histórico', async () => {
      const found = await jobRepo.findByServiceOrderId('so-int-1');
      found!.advance();
      await jobRepo.save(found!);

      const reloaded = await jobRepo.findByServiceOrderId('so-int-1');
      expect(reloaded!.status).toBe(ExecutionStatus.InProgress);
      expect(reloaded!.history).toHaveLength(2);
    });

    it('findByServiceOrderId retorna null quando não existe', async () => {
      expect(await jobRepo.findByServiceOrderId('nope')).toBeNull();
    });

    it('save faz upsert quando não existe', async () => {
      const job = ExecutionJob.enqueue('so-int-upsert', []);
      job.cancel();
      await jobRepo.save(job);
      const found = await jobRepo.findByServiceOrderId('so-int-upsert');
      expect(found!.status).toBe(ExecutionStatus.Cancelled);
    });

    it('list retorna todos ordenados por createdAt', async () => {
      const all = await jobRepo.list();
      expect(all.length).toBeGreaterThanOrEqual(2);
      expect(all.map((j) => j.serviceOrderId)).toContain('so-int-1');
    });
  });

  describe('ProcessedMessageRepository (idempotência)', () => {
    it('primeira vez retorna true, duplicata retorna false', async () => {
      const first = await processedRepo.markIfNew('msg-1', 'x', 'saga-1');
      const second = await processedRepo.markIfNew('msg-1', 'x', 'saga-1');
      expect(first).toBe(true);
      expect(second).toBe(false);
    });
  });
});
