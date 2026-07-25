import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class FailExecutionDto {
  @ApiPropertyOptional({
    description: 'Motivo da falha (propagado em execution.failed)',
    example: 'peça indisponível na bancada',
  })
  @IsOptional()
  @IsString()
  reason?: string;
}
