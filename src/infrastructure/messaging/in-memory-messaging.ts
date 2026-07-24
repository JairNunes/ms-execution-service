import { Injectable, Logger } from '@nestjs/common';
import { MessageEnvelope } from '@/shared/messaging/contracts';
import {
  MessageConsumer,
  MessageHandler,
  MessagePublisher,
} from '@/shared/messaging/messaging.ports';

/**
 * Adapter in-memory (publisher + consumer no mesmo objeto) para dev/testes sem AWS.
 * Publicar entrega sincronamente aos handlers inscritos no `type`.
 */
@Injectable()
export class InMemoryMessaging implements MessagePublisher, MessageConsumer {
  private readonly logger = new Logger(InMemoryMessaging.name);
  private readonly handlers = new Map<string, MessageHandler[]>();
  readonly published: MessageEnvelope[] = [];

  subscribe(type: string, handler: MessageHandler): void {
    const list = this.handlers.get(type) ?? [];
    list.push(handler);
    this.handlers.set(type, list);
  }

  async publish<T>(envelope: MessageEnvelope<T>): Promise<void> {
    this.published.push(envelope as MessageEnvelope);
    this.logger.debug(
      `[inmemory] publish ${envelope.type} saga=${envelope.sagaId} corr=${envelope.correlationId}`,
    );
    const handlers = this.handlers.get(envelope.type) ?? [];
    for (const handler of handlers) {
      await handler(envelope as MessageEnvelope);
    }
  }

  async deliver(envelope: MessageEnvelope): Promise<void> {
    const handlers = this.handlers.get(envelope.type) ?? [];
    for (const handler of handlers) {
      await handler(envelope);
    }
  }

  publishedOfType(type: string): MessageEnvelope[] {
    return this.published.filter((m) => m.type === type);
  }

  reset(): void {
    this.published.length = 0;
  }
}
