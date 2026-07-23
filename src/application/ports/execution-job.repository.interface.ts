import { ExecutionJob } from '@/domain/execution/execution-job.entity';

export interface IExecutionJobRepository {
  create(job: ExecutionJob): Promise<ExecutionJob>;
  findByServiceOrderId(serviceOrderId: string): Promise<ExecutionJob | null>;
  save(job: ExecutionJob): Promise<ExecutionJob>;
  list(): Promise<ExecutionJob[]>;
}

export interface IProcessedMessageRepository {
  /**
   * Marca um messageId como processado. Retorna `true` se foi a PRIMEIRA vez
   * (deve processar) ou `false` se já existia (duplicata → pular).
   */
  markIfNew(messageId: string, type: string, sagaId: string): Promise<boolean>;
}
