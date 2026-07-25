import { Inject, Injectable, Logger } from '@nestjs/common';
import { ExecutionJob } from '@/domain/execution/execution-job.entity';
import { ExecutionStatus } from '@/domain/execution/execution-status.enum';
import { NotFoundError } from '@/shared/errors/domain.error';
import { IExecutionJobRepository } from '../ports/execution-job.repository.interface';
import { EXECUTION_JOB_REPOSITORY } from '../ports/tokens';
import {
  MESSAGE_PUBLISHER,
  MessagePublisher,
} from '@/shared/messaging/messaging.ports';
import { buildEnvelope } from '@/shared/messaging/message.factory';
import { Events } from '@/shared/messaging/contracts';

@Injectable()
export class AdvanceExecutionUseCase {
  private readonly logger = new Logger(AdvanceExecutionUseCase.name);

  constructor(
    @Inject(EXECUTION_JOB_REPOSITORY)
    private readonly repo: IExecutionJobRepository,
    @Inject(MESSAGE_PUBLISHER)
    private readonly publisher: MessagePublisher,
  ) {}

  async execute(
    serviceOrderId: string,
    correlationId?: string,
  ): Promise<ExecutionJob> {
    const job = await this.repo.findByServiceOrderId(serviceOrderId);
    if (!job) {
      throw new NotFoundError(
        `ExecutionJob não encontrado para serviceOrderId=${serviceOrderId}`,
      );
    }

    if (!job.canAdvance()) {
      this.logger.log(
        `advance no-op (job em ${job.status}) saga=${serviceOrderId}`,
      );
      return job;
    }

    const newStatus = job.advance();
    const saved = await this.repo.save(job);

    if (newStatus === ExecutionStatus.Completed) {
      await this.publisher.publish(
        buildEnvelope({
          type: Events.ExecutionCompleted,
          serviceOrderId,
          payload: { serviceOrderId },
          correlationId,
        }),
      );
      this.logger.log(`execution.completed publicado saga=${serviceOrderId}`);
    }
    return saved;
  }
}
