import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ExecutionJobModel, ExecutionJobSchema } from './execution-job.schema';
import {
  ProcessedMessageModel,
  ProcessedMessageSchema,
} from './processed-message.schema';
import { MongooseExecutionJobRepository } from './mongoose-execution-job.repository';
import { MongooseProcessedMessageRepository } from './mongoose-processed-message.repository';
import {
  EXECUTION_JOB_REPOSITORY,
  PROCESSED_MESSAGE_REPOSITORY,
} from '@/application/ports/tokens';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ExecutionJobModel.name, schema: ExecutionJobSchema },
      { name: ProcessedMessageModel.name, schema: ProcessedMessageSchema },
    ]),
  ],
  providers: [
    {
      provide: EXECUTION_JOB_REPOSITORY,
      useClass: MongooseExecutionJobRepository,
    },
    {
      provide: PROCESSED_MESSAGE_REPOSITORY,
      useClass: MongooseProcessedMessageRepository,
    },
  ],
  exports: [EXECUTION_JOB_REPOSITORY, PROCESSED_MESSAGE_REPOSITORY],
})
export class PersistenceModule {}
