import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { getCorrelationId } from '@/shared/logging/correlation-id';
import {
  GetExecutionUseCase,
  ListExecutionsUseCase,
} from '@/application/use-cases/query-execution.use-case';
import { AdvanceExecutionUseCase } from '@/application/use-cases/advance-execution.use-case';
import { FailExecutionUseCase } from '@/application/use-cases/fail-execution.use-case';
import { ExecutionResponseDto } from './dto/execution-response.dto';
import { FailExecutionDto } from './dto/fail-execution.dto';

@ApiTags('executions')
@Controller('executions')
export class ExecutionsController {
  constructor(
    private readonly getExecution: GetExecutionUseCase,
    private readonly listExecutions: ListExecutionsUseCase,
    private readonly advanceExecution: AdvanceExecutionUseCase,
    private readonly failExecution: FailExecutionUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Lista a fila de execução (todos os jobs)' })
  @ApiResponse({ status: 200, type: [ExecutionResponseDto] })
  async list(): Promise<ExecutionResponseDto[]> {
    const jobs = await this.listExecutions.execute();
    return jobs.map(ExecutionResponseDto.from);
  }

  @Get(':serviceOrderId')
  @ApiOperation({ summary: 'Consulta um job de execução pela OS' })
  @ApiParam({ name: 'serviceOrderId' })
  @ApiResponse({ status: 200, type: ExecutionResponseDto })
  @ApiResponse({ status: 404, description: 'Job não encontrado' })
  async get(
    @Param('serviceOrderId') serviceOrderId: string,
  ): Promise<ExecutionResponseDto> {
    const job = await this.getExecution.execute(serviceOrderId);
    return ExecutionResponseDto.from(job);
  }

  @Post(':serviceOrderId/advance')
  @ApiOperation({
    summary:
      'Avança a esteira (Queued→InProgress→Completed). Publica execution.completed ao concluir.',
  })
  @ApiParam({ name: 'serviceOrderId' })
  @ApiResponse({ status: 201, type: ExecutionResponseDto })
  async advance(
    @Param('serviceOrderId') serviceOrderId: string,
  ): Promise<ExecutionResponseDto> {
    const job = await this.advanceExecution.execute(
      serviceOrderId,
      getCorrelationId(),
    );
    return ExecutionResponseDto.from(job);
  }

  @Post(':serviceOrderId/fail')
  @ApiOperation({
    summary:
      'Força falha da execução e publica execution.failed (dispara compensação no orquestrador).',
  })
  @ApiParam({ name: 'serviceOrderId' })
  @ApiResponse({ status: 201, type: ExecutionResponseDto })
  async fail(
    @Param('serviceOrderId') serviceOrderId: string,
    @Body() body: FailExecutionDto,
  ): Promise<ExecutionResponseDto> {
    const job = await this.failExecution.execute(
      serviceOrderId,
      body?.reason ?? 'manual failure',
      getCorrelationId(),
    );
    return ExecutionResponseDto.from(job);
  }
}
