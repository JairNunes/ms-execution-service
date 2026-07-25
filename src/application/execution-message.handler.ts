import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  Commands,
  ExecutionCancelRequestedPayload,
  ExecutionStartRequestedPayload,
  MessageEnvelope,
} from '@/shared/messaging/contracts';
import {
  MESSAGE_CONSUMER,
  MessageConsumer,
} from '@/shared/messaging/messaging.ports';
import { runWithCorrelation } from '@/shared/logging/correlation-id';
import { IProcessedMessageRepository } from './ports/execution-job.repository.interface';
import { PROCESSED_MESSAGE_REPOSITORY } from './ports/tokens';
import { StartExecutionUseCase } from './use-cases/start-execution.use-case';
import { CancelExecutionUseCase } from './use-cases/cancel-execution.use-case';

@Injectable()
export class ExecutionMessageHandler implements OnModuleInit {
  private readonly logger = new Logger(ExecutionMessageHandler.name);

  constructor(
    @Inject(MESSAGE_CONSUMER) private readonly consumer: MessageConsumer,
    @Inject(PROCESSED_MESSAGE_REPOSITORY)
    private readonly processed: IProcessedMessageRepository,
    private readonly startUseCase: StartExecutionUseCase,
    private readonly cancelUseCase: CancelExecutionUseCase,
  ) {}

  onModuleInit(): void {
    this.consumer.subscribe(Commands.ExecutionStartRequested, (env) =>
      this.handleStart(env),
    );
    this.consumer.subscribe(Commands.ExecutionCancelRequested, (env) =>
      this.handleCancel(env),
    );
  }

  private async withGuard(
    env: MessageEnvelope,
    fn: () => Promise<void>,
  ): Promise<void> {
    await runWithCorrelation(env.correlationId, async (): Promise<void> => {
      const isNew = await this.processed.markIfNew(
        env.messageId,
        env.type,
        env.sagaId,
      );
      if (!isNew) {
        this.logger.log(
          `duplicata ignorada messageId=${env.messageId} type=${env.type}`,
        );
        return;
      }
      await fn();
    });
  }

  async handleStart(env: MessageEnvelope): Promise<void> {
    const payload = env.payload as ExecutionStartRequestedPayload;
    await this.withGuard(env, async () => {
      await this.startUseCase.execute({
        serviceOrderId: payload.serviceOrderId,
        items: payload.items ?? [],
        correlationId: env.correlationId,
      });
    });
  }

  async handleCancel(env: MessageEnvelope): Promise<void> {
    const payload = env.payload as ExecutionCancelRequestedPayload;
    await this.withGuard(env, async () => {
      await this.cancelUseCase.execute(payload.serviceOrderId);
    });
  }
}
