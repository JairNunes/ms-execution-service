import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AdvanceExecutionUseCase } from './use-cases/advance-execution.use-case';
import { ListExecutionsUseCase } from './use-cases/query-execution.use-case';

/**
 * Esteira de produção simulada: a cada AUTO_ADVANCE_MS avança os jobs que ainda podem
 * progredir. Desligada por padrão (AUTO_ADVANCE_MS ausente/0).
 */
@Injectable()
export class AutoAdvanceWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AutoAdvanceWorker.name);
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly config: ConfigService,
    private readonly advance: AdvanceExecutionUseCase,
    private readonly list: ListExecutionsUseCase,
  ) {}

  onModuleInit(): void {
    const ms = Number(this.config.get('AUTO_ADVANCE_MS', 0));
    if (!ms || ms <= 0) {
      this.logger.log('auto-advance desligado (AUTO_ADVANCE_MS ausente/0)');
      return;
    }
    this.logger.log(`auto-advance ligado a cada ${ms}ms`);
    this.timer = setInterval(() => void this.tick(), ms);
  }

  async tick(): Promise<void> {
    try {
      const jobs = await this.list.execute();
      for (const job of jobs) {
        if (job.canAdvance()) {
          await this.advance.execute(job.serviceOrderId);
        }
      }
    } catch (err) {
      this.logger.error(`auto-advance tick error: ${(err as Error).message}`);
    }
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }
}
