import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { IProcessedMessageRepository } from '@/application/ports/execution-job.repository.interface';
import {
  ProcessedMessageModel,
  ProcessedMessageDocument,
} from './processed-message.schema';

@Injectable()
export class MongooseProcessedMessageRepository implements IProcessedMessageRepository {
  constructor(
    @InjectModel(ProcessedMessageModel.name)
    private readonly model: Model<ProcessedMessageDocument>,
  ) {}

  async markIfNew(
    messageId: string,
    type: string,
    sagaId: string,
  ): Promise<boolean> {
    try {
      await this.model.create({ messageId, type, sagaId });
      return true;
    } catch (err: any) {
      // E11000 (duplicate key) = messageId já processado → duplicata
      if (err?.code === 11000) {
        return false;
      }
      throw err;
    }
  }
}
