import { Inject, Injectable, Logger } from '@nestjs/common';
import { ExecutionJob } from '@/domain/execution/execution-job.entity';
import { ExecutionStatus } from '@/domain/execution/execution-status.enum';
import { IExecutionJobRepository } from '../ports/execution-job.repository.interface';
import { EXECUTION_JOB_REPOSITORY } from '../ports/tokens';

/**
 * Se a compensação chega antes do start, cria um placeholder já Cancelled para não
 * travar a saga. Não publica evento (o contrato não define cancel confirmado do Execution).
 */
@Injectable()
export class CancelExecutionUseCase {
  private readonly logger = new Logger(CancelExecutionUseCase.name);

  constructor(
    @Inject(EXECUTION_JOB_REPOSITORY)
    private readonly repo: IExecutionJobRepository,
  ) {}

  async execute(serviceOrderId: string): Promise<ExecutionJob> {
    let job = await this.repo.findByServiceOrderId(serviceOrderId);

    if (!job) {
      job = new ExecutionJob({
        serviceOrderId,
        status: ExecutionStatus.Cancelled,
        items: [],
        history: [
          {
            status: ExecutionStatus.Cancelled,
            at: new Date(),
            note: 'cancelled before start (saga)',
          },
        ],
      });
      const saved = await this.repo.save(job);
      this.logger.log(
        `cancel: job inexistente criado já Cancelled saga=${serviceOrderId}`,
      );
      return saved;
    }

    if (job.status === ExecutionStatus.Completed) {
      this.logger.warn(
        `cancel ignorado: job já Completed saga=${serviceOrderId}`,
      );
      return job;
    }

    const changed = job.cancel();
    const saved = await this.repo.save(job);
    this.logger.log(
      `cancel aplicado (changed=${changed}) saga=${serviceOrderId}`,
    );
    return saved;
  }
}
