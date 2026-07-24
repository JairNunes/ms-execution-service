import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type ProcessedMessageDocument = HydratedDocument<ProcessedMessageModel>;

@Schema({ collection: 'processed_messages', timestamps: true })
export class ProcessedMessageModel {
  @Prop({ required: true, unique: true, index: true })
  messageId: string;

  @Prop({ required: true })
  type: string;

  @Prop({ required: true })
  sagaId: string;
}

export const ProcessedMessageSchema = SchemaFactory.createForClass(
  ProcessedMessageModel,
);
