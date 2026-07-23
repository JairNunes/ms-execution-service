import { InvalidTransitionError } from '@/shared/errors/domain.error';
import { ExecutionStatus, TERMINAL_STATUSES } from './execution-status.enum';

export interface ExecutionItem {
  description: string;
}

export interface ExecutionHistoryEntry {
  status: ExecutionStatus;
  at: Date;
  note?: string;
}

export interface ExecutionJobProps {
  serviceOrderId: string;
  status: ExecutionStatus;
  items: ExecutionItem[];
  history: ExecutionHistoryEntry[];
  createdAt?: Date;
  updatedAt?: Date;
}

/**
 * State machine:
 *   Queued ──advance──> InProgress ──advance──> Completed
 *   Queued | InProgress ──cancel──> Cancelled
 *   Queued | InProgress ──fail────> Failed
 *   (Completed | Cancelled | Failed são terminais)
 */
export class ExecutionJob {
  serviceOrderId: string;
  status: ExecutionStatus;
  items: ExecutionItem[];
  history: ExecutionHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;

  constructor(props: ExecutionJobProps) {
    this.serviceOrderId = props.serviceOrderId;
    this.status = props.status;
    this.items = props.items ?? [];
    this.history = props.history ?? [];
    this.createdAt = props.createdAt ?? new Date();
    this.updatedAt = props.updatedAt ?? this.createdAt;
  }

  static enqueue(
    serviceOrderId: string,
    items: ExecutionItem[],
    now: Date = new Date(),
  ): ExecutionJob {
    return new ExecutionJob({
      serviceOrderId,
      status: ExecutionStatus.Queued,
      items: items ?? [],
      history: [{ status: ExecutionStatus.Queued, at: now, note: 'enqueued' }],
      createdAt: now,
      updatedAt: now,
    });
  }

  isTerminal(): boolean {
    return TERMINAL_STATUSES.has(this.status);
  }

  private nextAdvanceStatus(): ExecutionStatus | null {
    switch (this.status) {
      case ExecutionStatus.Queued:
        return ExecutionStatus.InProgress;
      case ExecutionStatus.InProgress:
        return ExecutionStatus.Completed;
      default:
        return null;
    }
  }

  canAdvance(): boolean {
    return this.nextAdvanceStatus() !== null;
  }

  advance(note?: string, now: Date = new Date()): ExecutionStatus {
    const next = this.nextAdvanceStatus();
    if (!next) {
      throw new InvalidTransitionError(this.status, 'advance');
    }
    this.transition(next, note, now);
    return next;
  }

  /**
   * Idempotente: já Cancelled retorna false sem mudar nada. Um job já Completed
   * não pode ser cancelado.
   */
  cancel(note?: string, now: Date = new Date()): boolean {
    if (this.status === ExecutionStatus.Cancelled) {
      return false;
    }
    if (
      this.status === ExecutionStatus.Completed ||
      this.status === ExecutionStatus.Failed
    ) {
      throw new InvalidTransitionError(this.status, ExecutionStatus.Cancelled);
    }
    this.transition(ExecutionStatus.Cancelled, note ?? 'cancelled (saga)', now);
    return true;
  }

  fail(reason: string, now: Date = new Date()): void {
    if (this.status === ExecutionStatus.Failed) {
      return;
    }
    if (this.isTerminal()) {
      throw new InvalidTransitionError(this.status, ExecutionStatus.Failed);
    }
    this.transition(ExecutionStatus.Failed, reason, now);
  }

  private transition(to: ExecutionStatus, note: string | undefined, at: Date) {
    this.status = to;
    this.updatedAt = at;
    this.history.push({ status: to, at, note });
  }
}
