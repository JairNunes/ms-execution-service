import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ExecutionJob } from '@/domain/execution/execution-job.entity';
import { IExecutionJobRepository } from '@/application/ports/execution-job.repository.interface';
import {
  ExecutionJobModel,
  ExecutionJobDocument,
} from './execution-job.schema';

@Injectable()
export class MongooseExecutionJobRepository implements IExecutionJobRepository {
  constructor(
    @InjectModel(ExecutionJobModel.name)
    private readonly model: Model<ExecutionJobDocument>,
  ) {}

  private toDomain(doc: ExecutionJobDocument): ExecutionJob {
    return new ExecutionJob({
      serviceOrderId: doc.serviceOrderId,
      status: doc.status,
      items: doc.items.map((i) => ({ description: i.description })),
      history: doc.history.map((h) => ({
        status: h.status,
        at: h.at,
        note: h.note,
      })),
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    });
  }

  async create(job: ExecutionJob): Promise<ExecutionJob> {
    const created = await this.model.create({
      serviceOrderId: job.serviceOrderId,
      status: job.status,
      items: job.items,
      history: job.history,
    });
    return this.toDomain(created);
  }

  async findByServiceOrderId(
    serviceOrderId: string,
  ): Promise<ExecutionJob | null> {
    const doc = await this.model.findOne({ serviceOrderId }).exec();
    return doc ? this.toDomain(doc) : null;
  }

  async save(job: ExecutionJob): Promise<ExecutionJob> {
    const doc = await this.model
      .findOneAndUpdate(
        { serviceOrderId: job.serviceOrderId },
        {
          status: job.status,
          items: job.items,
          history: job.history,
        },
        { new: true, upsert: true },
      )
      .exec();
    return this.toDomain(doc);
  }

  async list(): Promise<ExecutionJob[]> {
    const docs = await this.model.find().sort({ createdAt: 1 }).exec();
    return docs.map((d) => this.toDomain(d));
  }
}
