import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MESSAGE_CONSUMER,
  MESSAGE_PUBLISHER,
} from '@/shared/messaging/messaging.ports';
import { InMemoryMessaging } from './in-memory-messaging';
import { SnsSqsMessaging } from './sns-sqs-messaging';

/**
 * MESSAGING_DRIVER seleciona o adapter: `inmemory` (default) ou `awssqs`.
 * Publisher e consumer compartilham a MESMA instância (useExisting).
 */
const messagingFactory = {
  provide: 'MESSAGING_IMPL',
  inject: [ConfigService],
  useFactory: (config: ConfigService) => {
    const driver = config.get<string>('MESSAGING_DRIVER', 'inmemory');
    return driver === 'awssqs'
      ? new SnsSqsMessaging(config)
      : new InMemoryMessaging();
  },
};

@Module({
  providers: [
    messagingFactory,
    { provide: MESSAGE_PUBLISHER, useExisting: 'MESSAGING_IMPL' },
    { provide: MESSAGE_CONSUMER, useExisting: 'MESSAGING_IMPL' },
  ],
  exports: [MESSAGE_PUBLISHER, MESSAGE_CONSUMER],
})
export class MessagingModule {}
