import { MessageEnvelope } from './contracts';

export const MESSAGE_PUBLISHER = Symbol('MESSAGE_PUBLISHER');
export const MESSAGE_CONSUMER = Symbol('MESSAGE_CONSUMER');

export interface MessagePublisher {
  publish<T>(envelope: MessageEnvelope<T>): Promise<void>;
}

export type MessageHandler = (
  envelope: MessageEnvelope,
) => Promise<void> | void;

export interface MessageConsumer {
  subscribe(type: string, handler: MessageHandler): void;
  start?(): Promise<void>;
  stop?(): Promise<void>;
}
