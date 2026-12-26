import { expect } from 'chai';
import sinon from 'sinon';
import { z } from 'zod';
import { validate, zodIssuesToDetails } from '../../../src/middlewares/validate';
import { BadRequestError } from '../../../src/utils/AppError';
import { idParamsSchema, paginationQuerySchema } from '../../../src/validators/common.schemas';
import { mockNext, mockRequest, mockResponse } from '../../helpers/mockReqRes';

const VALID_ID = '64b7f0c2a1b2c3d4e5f60718';

describe('validate middleware', () => {
  it('calls next() with no error and replaces each part with the parsed data', () => {
    const req = mockRequest({
      params: { id: VALID_ID },
      query: { page: '2' },
      body: { title: 'Hello', extra: 'stripped' },
    });
    const next = mockNext();

    validate({
      params: idParamsSchema,
      query: paginationQuerySchema,
      body: z.object({ title: z.string() }),
    })(req, mockResponse(), next);

    sinon.assert.calledOnceWithExactly(next);
    expect(req.params).to.deep.equal({ id: VALID_ID });
    expect(req.query).to.deep.equal({ page: 2, limit: 20 });
    expect(req.body).to.deep.equal({ title: 'Hello' });
  });

  it('leaves parts without a schema untouched', () => {
    const body = { anything: true };
    const req = mockRequest({ params: { id: VALID_ID }, body });
    const next = mockNext();

    validate({ params: idParamsSchema })(req, mockResponse(), next);

    sinon.assert.calledOnceWithExactly(next);
    expect(req.body).to.equal(body);
  });

  it('passes a 400 VALIDATION_ERROR with field details when validation fails', () => {
    const req = mockRequest({ body: { title: 42 } });
    const next = mockNext();

    validate({ body: z.object({ title: z.string() }) })(req, mockResponse(), next);

    sinon.assert.calledOnce(next);
    const err = next.firstCall.args[0] as BadRequestError;
    expect(err).to.be.instanceOf(BadRequestError);
    expect(err.statusCode).to.equal(400);
    expect(err.code).to.equal('VALIDATION_ERROR');
    expect(err.details).to.have.length(1);
    expect(err.details[0]).to.include({ field: 'title', location: 'body' });
    expect(req.body).to.deep.equal({ title: 42 });
  });

  it('reports problems from every location at once', () => {
    const req = mockRequest({ params: { id: 'not-an-id' }, query: { limit: '500' } });
    const next = mockNext();

    validate({ params: idParamsSchema, query: paginationQuerySchema })(req, mockResponse(), next);

    const err = next.firstCall.args[0] as BadRequestError;
    const locations = err.details.map((d) => `${d.location}:${d.field}`);
    expect(locations).to.have.members(['params:id', 'query:limit']);
  });
});

describe('zodIssuesToDetails', () => {
  it('joins nested paths with dots and omits location when not given', () => {
    const result = z
      .object({ items: z.array(z.object({ text: z.string() })) })
      .safeParse({ items: [{ text: 1 }] });
    if (result.success) throw new Error('expected failure');

    const details = zodIssuesToDetails(result.error);

    expect(details).to.have.length(1);
    expect(details[0]?.field).to.equal('items.0.text');
    expect(details[0]).to.not.have.property('location');
  });
});

describe('common schemas', () => {
  it('objectId accepts 24 hex chars in either case and rejects others', () => {
    expect(idParamsSchema.safeParse({ id: VALID_ID.toUpperCase() }).success).to.equal(true);
    expect(idParamsSchema.safeParse({ id: '123' }).success).to.equal(false);
    expect(idParamsSchema.safeParse({ id: 'z'.repeat(24) }).success).to.equal(false);
  });

  it('pagination defaults to page 1, limit 20 and caps limit at 100', () => {
    expect(paginationQuerySchema.parse({})).to.deep.equal({ page: 1, limit: 20 });
    expect(paginationQuerySchema.safeParse({ limit: '101' }).success).to.equal(false);
    expect(paginationQuerySchema.safeParse({ page: '0' }).success).to.equal(false);
  });
});
