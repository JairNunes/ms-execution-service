/**
 * Contrato de mensageria compartilhado — Saga Oficina Mecânica (Fase 4).
 *
 * Este arquivo é a FONTE DA VERDADE dos tipos de mensagem. Cada microsserviço mantém
 * uma cópia idêntica em `src/shared/messaging/contracts.ts`. Não editar num serviço só —
 * mudou aqui, replica nos três. Nenhum serviço importa banco/código de outro; só estes tipos.
 */

export type MessageSource =
  'os-service' | 'billing-service' | 'execution-service';

/** Envelope padrão de toda mensagem que trafega em SNS/SQS. */
export interface MessageEnvelope<T = unknown> {
  messageId: string; // uuid v4 — dedupe/idempotência
  sagaId: string; // = serviceOrderId
  correlationId: string; // rastreio (logs + New Relic)
  type: MessageType;
  occurredAt: string; // ISO 8601
  source: MessageSource;
  payload: T;
}

/** ------------------------- COMANDOS (orquestrador → participante) ------------------------- */
export const Commands = {
  QuoteRequested: 'billing.quote.requested',
  PaymentRequested: 'billing.payment.requested',
  ExecutionStartRequested: 'execution.start.requested',
  // compensações
  QuoteCancelledRequested: 'billing.quote.cancelled.requested',
  PaymentRefundRequested: 'billing.payment.refund.requested',
  ExecutionCancelRequested: 'execution.cancel.requested',
} as const;

/** ------------------------- EVENTOS (participante → orquestrador) -------------------------- */
export const Events = {
  QuoteGenerated: 'billing.quote.generated',
  QuoteFailed: 'billing.quote.failed',
  PaymentApproved: 'billing.payment.approved',
  PaymentFailed: 'billing.payment.failed',
  PaymentRefunded: 'billing.payment.refunded',
  ExecutionStarted: 'execution.started',
  ExecutionCompleted: 'execution.completed',
  ExecutionFailed: 'execution.failed',
} as const;

export type CommandType = (typeof Commands)[keyof typeof Commands];
export type EventType = (typeof Events)[keyof typeof Events];
export type MessageType = CommandType | EventType;

/** ------------------------- Payloads de comando ------------------------- */
export interface QuoteItem {
  description: string;
  quantity: number;
  unitCents: number;
}

export interface QuoteRequestedPayload {
  serviceOrderId: string;
  items: QuoteItem[];
}

export interface PaymentRequestedPayload {
  serviceOrderId: string;
  quoteId: string;
  amountCents: number;
  payer: { email: string; document: string };
}

export interface ExecutionStartRequestedPayload {
  serviceOrderId: string;
  items: { description: string }[];
}

export interface QuoteCancelledRequestedPayload {
  serviceOrderId: string;
  quoteId: string;
}

export interface PaymentRefundRequestedPayload {
  serviceOrderId: string;
  paymentId: string;
}

export interface ExecutionCancelRequestedPayload {
  serviceOrderId: string;
}

/** ------------------------- Payloads de evento ------------------------- */
export interface QuoteGeneratedPayload {
  serviceOrderId: string;
  quoteId: string;
  amountCents: number;
}

export interface QuoteFailedPayload {
  serviceOrderId: string;
  reason: string;
}

export interface PaymentApprovedPayload {
  serviceOrderId: string;
  paymentId: string;
  amountCents: number;
}

export interface PaymentFailedPayload {
  serviceOrderId: string;
  reason: string;
}

export interface PaymentRefundedPayload {
  serviceOrderId: string;
  paymentId: string;
}

export interface ExecutionStartedPayload {
  serviceOrderId: string;
}

export interface ExecutionCompletedPayload {
  serviceOrderId: string;
}

export interface ExecutionFailedPayload {
  serviceOrderId: string;
  reason: string;
}
