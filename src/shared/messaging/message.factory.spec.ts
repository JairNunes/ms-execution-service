import { buildEnvelope } from './message.factory';
import { Events } from './contracts';

describe('buildEnvelope', () => {
  it('monta envelope com sagaId = serviceOrderId e source correto', () => {
    const env = buildEnvelope({
      type: Events.ExecutionStarted,
      serviceOrderId: 'so-1',
      payload: { serviceOrderId: 'so-1' },
      correlationId: 'corr-1',
    });

    expect(env.sagaId).toBe('so-1');
    expect(env.source).toBe('execution-service');
    expect(env.type).toBe('execution.started');
    expect(env.correlationId).toBe('corr-1');
    expect(env.messageId).toEqual(expect.any(String));
    expect(env.occurredAt).toEqual(expect.any(String));
  });

  it('gera correlationId quando não informado', () => {
    const env = buildEnvelope({
      type: Events.ExecutionCompleted,
      serviceOrderId: 'so-2',
      payload: { serviceOrderId: 'so-2' },
    });
    expect(env.correlationId).toEqual(expect.any(String));
    expect(env.correlationId.length).toBeGreaterThan(0);
  });
});
