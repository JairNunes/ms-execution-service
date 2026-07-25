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
export class FailExecutionUseCase {
  private readonly logger = new Logger(FailExecutionUseCase.name);

  constructor(
    @Inject(EXECUTION_JOB_REPOSITORY)
    private readonly repo: IExecutionJobRepository,
    @Inject(MESSAGE_PUBLISHER)
    private readonly publisher: MessagePublisher,
  ) {}

  async execute(
    serviceOrderId: string,
    reason: string,
    correlationId?: string,
  ): Promise<ExecutionJob> {
    const job = await this.repo.findByServiceOrderId(serviceOrderId);
    if (!job) {
      throw new NotFoundError(
        `ExecutionJob não encontrado para serviceOrderId=${serviceOrderId}`,
      );
    }

    const wasFailedBefore = job.status === ExecutionStatus.Failed;
    job.fail(reason || 'unspecified failure');
    const saved = await this.repo.save(job);

    if (!wasFailedBefore) {
      await this.publisher.publish(
        buildEnvelope({
          type: Events.ExecutionFailed,
          serviceOrderId,
          payload: { serviceOrderId, reason: reason || 'unspecified failure' },
          correlationId,
        }),
      );
      this.logger.warn(
        `execution.failed publicado saga=${serviceOrderId} reason=${reason}`,
      );
    }
    return saved;
  }
}
