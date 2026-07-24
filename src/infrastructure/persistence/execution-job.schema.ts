import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { ExecutionStatus } from '@/domain/execution/execution-status.enum';

export type ExecutionJobDocument = HydratedDocument<ExecutionJobModel>;

@Schema({ _id: false })
class ExecutionItemSchema {
  @Prop({ required: true })
  description: string;
}

@Schema({ _id: false })
class ExecutionHistorySchema {
  @Prop({ required: true, enum: ExecutionStatus })
  status: ExecutionStatus;

  @Prop({ required: true })
  at: Date;

  @Prop()
  note?: string;
}

@Schema({ collection: 'execution_jobs', timestamps: true })
export class ExecutionJobModel {
  @Prop({ required: true, unique: true, index: true })
  serviceOrderId: string;

  @Prop({
    required: true,
    enum: ExecutionStatus,
    default: ExecutionStatus.Queued,
    index: true,
  })
  status: ExecutionStatus;

  @Prop({ type: [ExecutionItemSchema], default: [] })
  items: { description: string }[];

  @Prop({ type: [ExecutionHistorySchema], default: [] })
  history: { status: ExecutionStatus; at: Date; note?: string }[];

  createdAt: Date;
  updatedAt: Date;
}

export const ExecutionJobSchema =
  SchemaFactory.createForClass(ExecutionJobModel);
