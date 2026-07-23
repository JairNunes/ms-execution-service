import {
  runWithCorrelation,
  getCorrelationId,
  getCorrelationStore,
  CorrelationIdMiddleware,
  CORRELATION_HEADER,
} from './correlation-id';

describe('correlation-id', () => {
  it('propaga o correlationId dentro do contexto', () => {
    const result = runWithCorrelation('corr-123', () => getCorrelationId());
    expect(result).toBe('corr-123');
  });

  it('retorna undefined fora de contexto', () => {
    expect(getCorrelationId()).toBeUndefined();
    expect(getCorrelationStore()).toBeUndefined();
  });

  describe('CorrelationIdMiddleware', () => {
    const middleware = new CorrelationIdMiddleware();

    it('reusa o header recebido e o ecoa na resposta', () => {
      const setHeader = jest.fn();
      const req: any = { headers: { [CORRELATION_HEADER]: 'incoming-id' } };
      const res: any = { setHeader };
      const next = jest.fn(() => {
        expect(getCorrelationId()).toBe('incoming-id');
      });

      middleware.use(req, res, next);

      expect(setHeader).toHaveBeenCalledWith(CORRELATION_HEADER, 'incoming-id');
      expect(next).toHaveBeenCalled();
    });

    it('gera um novo id quando não há header', () => {
      const setHeader = jest.fn();
      const req: any = { headers: {} };
      const res: any = { setHeader };
      let captured: string | undefined;
      const next = jest.fn(() => {
        captured = getCorrelationId();
      });

      middleware.use(req, res, next);

      expect(captured).toBeDefined();
      expect(setHeader).toHaveBeenCalledWith(CORRELATION_HEADER, captured);
    });
  });
});
