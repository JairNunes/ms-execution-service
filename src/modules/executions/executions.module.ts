import { Module } from '@nestjs/common';
import { ExecutionsController } from './executions.controller';
import { PersistenceModule } from '@/infrastructure/persistence/persistence.module';
import { MessagingModule } from '@/infrastructure/messaging/messaging.module';
import { StartExecutionUseCase } from '@/application/use-cases/start-execution.use-case';
import { AdvanceExecutionUseCase } from '@/application/use-cases/advance-execution.use-case';
import { FailExecutionUseCase } from '@/application/use-cases/fail-execution.use-case';
import { CancelExecutionUseCase } from '@/application/use-cases/cancel-execution.use-case';
import {
  GetExecutionUseCase,
  ListExecutionsUseCase,
} from '@/application/use-cases/query-execution.use-case';
import { ExecutionMessageHandler } from '@/application/execution-message.handler';
import { AutoAdvanceWorker } from '@/application/auto-advance.worker';

@Module({
  imports: [PersistenceModule, MessagingModule],
  controllers: [ExecutionsController],
  providers: [
    StartExecutionUseCase,
    AdvanceExecutionUseCase,
    FailExecutionUseCase,
    CancelExecutionUseCase,
    GetExecutionUseCase,
    ListExecutionsUseCase,
    ExecutionMessageHandler,
    AutoAdvanceWorker,
  ],
})
export class ExecutionsModule {}
