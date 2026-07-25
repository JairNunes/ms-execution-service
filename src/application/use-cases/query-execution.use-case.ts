import { Inject, Injectable } from '@nestjs/common';
import { ExecutionJob } from '@/domain/execution/execution-job.entity';
import { NotFoundError } from '@/shared/errors/domain.error';
import { IExecutionJobRepository } from '../ports/execution-job.repository.interface';
import { EXECUTION_JOB_REPOSITORY } from '../ports/tokens';

@Injectable()
export class GetExecutionUseCase {
  constructor(
    @Inject(EXECUTION_JOB_REPOSITORY)
    private readonly repo: IExecutionJobRepository,
  ) {}

  async execute(serviceOrderId: string): Promise<ExecutionJob> {
    const job = await this.repo.findByServiceOrderId(serviceOrderId);
    if (!job) {
      throw new NotFoundError(
        `ExecutionJob não encontrado para serviceOrderId=${serviceOrderId}`,
      );
    }
    return job;
  }
}

@Injectable()
export class ListExecutionsUseCase {
  constructor(
    @Inject(EXECUTION_JOB_REPOSITORY)
    private readonly repo: IExecutionJobRepository,
  ) {}

  async execute(): Promise<ExecutionJob[]> {
    return this.repo.list();
  }
}
