import { ApiProperty } from '@nestjs/swagger';
import { ExecutionJob } from '@/domain/execution/execution-job.entity';
import { ExecutionStatus } from '@/domain/execution/execution-status.enum';

export class ExecutionHistoryDto {
  @ApiProperty({ enum: ExecutionStatus })
  status: ExecutionStatus;

  @ApiProperty()
  at: Date;

  @ApiProperty({ required: false })
  note?: string;
}

export class ExecutionItemDto {
  @ApiProperty()
  description: string;
}

export class ExecutionResponseDto {
  @ApiProperty()
  serviceOrderId: string;

  @ApiProperty({ enum: ExecutionStatus })
  status: ExecutionStatus;

  @ApiProperty({ type: [ExecutionItemDto] })
  items: ExecutionItemDto[];

  @ApiProperty({ type: [ExecutionHistoryDto] })
  history: ExecutionHistoryDto[];

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  static from(job: ExecutionJob): ExecutionResponseDto {
    return {
      serviceOrderId: job.serviceOrderId,
      status: job.status,
      items: job.items,
      history: job.history,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
    };
  }
}
