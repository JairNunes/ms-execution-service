import { Inject, Injectable, Logger } from '@nestjs/common';
import { ExecutionJob } from '@/domain/execution/execution-job.entity';
import { IExecutionJobRepository } from '../ports/execution-job.repository.interface';
import { EXECUTION_JOB_REPOSITORY } from '../ports/tokens';
import {
  MESSAGE_PUBLISHER,
  MessagePublisher,
} from '@/shared/messaging/messaging.ports';
import { buildEnvelope } from '@/shared/messaging/message.factory';
import { Events } from '@/shared/messaging/contracts';

export interface StartExecutionInput {
  serviceOrderId: string;
  items: { description: string }[];
  correlationId?: string;
}

@Injectable()
export class StartExecutionUseCase {
  private readonly logger = new Logger(StartExecutionUseCase.name);

  constructor(
    @Inject(EXECUTION_JOB_REPOSITORY)
    private readonly repo: IExecutionJobRepository,
    @Inject(MESSAGE_PUBLISHER)
    private readonly publisher: MessagePublisher,
  ) {}

  async execute(input: StartExecutionInput): Promise<ExecutionJob> {
    const existing = await this.repo.findByServiceOrderId(input.serviceOrderId);
    if (existing) {
      this.logger.log(
        `start ignorado (job já existe) saga=${input.serviceOrderId}`,
      );
      return existing;
    }

    const job = ExecutionJob.enqueue(input.serviceOrderId, input.items);
    const saved = await this.repo.create(job);

    await this.publisher.publish(
      buildEnvelope({
        type: Events.ExecutionStarted,
        serviceOrderId: saved.serviceOrderId,
        payload: { serviceOrderId: saved.serviceOrderId },
        correlationId: input.correlationId,
      }),
    );
    this.logger.log(`execution.started publicado saga=${saved.serviceOrderId}`);
    return saved;
  }
}
