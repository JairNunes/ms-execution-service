import { InMemoryMessaging } from './in-memory-messaging';
import { buildEnvelope } from '@/shared/messaging/message.factory';
import {
  Commands,
  Events,
  MessageEnvelope,
} from '@/shared/messaging/contracts';

describe('InMemoryMessaging', () => {
  let bus: InMemoryMessaging;

  beforeEach(() => {
    bus = new InMemoryMessaging();
  });

  const env = (type: any, sagaId = 'so-1'): MessageEnvelope =>
    buildEnvelope({
      type,
      serviceOrderId: sagaId,
      payload: { serviceOrderId: sagaId },
    });

  it('entrega mensagem publicada aos handlers do tipo', async () => {
    const received: MessageEnvelope[] = [];
    bus.subscribe(Commands.ExecutionStartRequested, async (m) => {
      received.push(m);
    });

    await bus.publish(env(Commands.ExecutionStartRequested));

    expect(received).toHaveLength(1);
    expect(bus.published).toHaveLength(1);
  });

  it('suporta múltiplos handlers no mesmo tipo', async () => {
    let count = 0;
    bus.subscribe(Events.ExecutionStarted, () => {
      count += 1;
    });
    bus.subscribe(Events.ExecutionStarted, () => {
      count += 1;
    });
    await bus.publish(env(Events.ExecutionStarted));
    expect(count).toBe(2);
  });

  it('deliver dispara handlers sem registrar em published', async () => {
    const received: MessageEnvelope[] = [];
    bus.subscribe(Commands.ExecutionCancelRequested, (m) => {
      received.push(m);
    });
    await bus.deliver(env(Commands.ExecutionCancelRequested));
    expect(received).toHaveLength(1);
    expect(bus.published).toHaveLength(0);
  });

  it('publishedOfType filtra por tipo', async () => {
    await bus.publish(env(Events.ExecutionStarted));
    await bus.publish(env(Events.ExecutionCompleted));
    expect(bus.publishedOfType(Events.ExecutionStarted)).toHaveLength(1);
    expect(bus.publishedOfType(Events.ExecutionCompleted)).toHaveLength(1);
  });

  it('publicar sem handler não quebra', async () => {
    await expect(
      bus.publish(env(Events.ExecutionFailed)),
    ).resolves.toBeUndefined();
    expect(bus.published).toHaveLength(1);
  });

  it('reset limpa o histórico', async () => {
    await bus.publish(env(Events.ExecutionStarted));
    bus.reset();
    expect(bus.published).toHaveLength(0);
  });
});
