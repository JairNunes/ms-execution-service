import { ExecutionMessageHandler } from './execution-message.handler';
import { IProcessedMessageRepository } from './ports/execution-job.repository.interface';
import { StartExecutionUseCase } from './use-cases/start-execution.use-case';
import { CancelExecutionUseCase } from './use-cases/cancel-execution.use-case';
import { InMemoryMessaging } from '@/infrastructure/messaging/in-memory-messaging';
import { buildEnvelope } from '@/shared/messaging/message.factory';
import { Commands } from '@/shared/messaging/contracts';

describe('ExecutionMessageHandler', () => {
  let bus: InMemoryMessaging;
  let processed: jest.Mocked<IProcessedMessageRepository>;
  let startUseCase: jest.Mocked<StartExecutionUseCase>;
  let cancelUseCase: jest.Mocked<CancelExecutionUseCase>;
  let handler: ExecutionMessageHandler;

  beforeEach(() => {
    bus = new InMemoryMessaging();
    processed = { markIfNew: jest.fn().mockResolvedValue(true) };
    startUseCase = { execute: jest.fn().mockResolvedValue(undefined) } as any;
    cancelUseCase = { execute: jest.fn().mockResolvedValue(undefined) } as any;
    handler = new ExecutionMessageHandler(
      bus,
      processed,
      startUseCase,
      cancelUseCase,
    );
    handler.onModuleInit();
  });

  const startEnv = (id = 'so-1') =>
    buildEnvelope({
      type: Commands.ExecutionStartRequested,
      serviceOrderId: id,
      payload: { serviceOrderId: id, items: [{ description: 'x' }] },
      correlationId: 'corr-1',
    });

  const cancelEnv = (id = 'so-1') =>
    buildEnvelope({
      type: Commands.ExecutionCancelRequested,
      serviceOrderId: id,
      payload: { serviceOrderId: id },
    });

  it('despacha start.requested para o StartUseCase', async () => {
    await bus.publish(startEnv());
    expect(startUseCase.execute).toHaveBeenCalledWith({
      serviceOrderId: 'so-1',
      items: [{ description: 'x' }],
      correlationId: 'corr-1',
    });
  });

  it('despacha cancel.requested para o CancelUseCase', async () => {
    await bus.publish(cancelEnv());
    expect(cancelUseCase.execute).toHaveBeenCalledWith('so-1');
  });

  it('idempotência: duplicata (markIfNew=false) não despacha', async () => {
    processed.markIfNew.mockResolvedValueOnce(false);
    await bus.publish(startEnv());
    expect(startUseCase.execute).not.toHaveBeenCalled();
  });

  it('tolera payload sem items (usa [])', async () => {
    const env = buildEnvelope({
      type: Commands.ExecutionStartRequested,
      serviceOrderId: 'so-2',
      payload: { serviceOrderId: 'so-2' } as any,
    });
    await bus.publish(env);
    expect(startUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({ items: [] }),
    );
  });
});
