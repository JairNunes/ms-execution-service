import { v4 as uuid } from 'uuid';
import { MessageEnvelope, MessageType } from './contracts';

/** Monta o envelope padrão do saga. `sagaId = serviceOrderId` sempre (regra do contrato). */
export function buildEnvelope<T>(params: {
  type: MessageType;
  serviceOrderId: string;
  payload: T;
  correlationId?: string;
  occurredAt?: string;
}): MessageEnvelope<T> {
  return {
    messageId: uuid(),
    sagaId: params.serviceOrderId,
    correlationId: params.correlationId ?? uuid(),
    type: params.type,
    occurredAt: params.occurredAt ?? new Date().toISOString(),
    source: 'execution-service',
    payload: params.payload,
  };
}
