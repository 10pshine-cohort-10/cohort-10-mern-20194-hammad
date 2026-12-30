import { expect } from 'chai';
import sinon from 'sinon';
import { notFound } from '../../../src/middlewares/notFound';
import { NotFoundError } from '../../../src/utils/AppError';
import { mockNext, mockRequest, mockResponse } from '../../helpers/mockReqRes';

describe('notFound middleware', () => {
  it('passes a 404 ROUTE_NOT_FOUND naming the method and path to next()', () => {
    const next = mockNext();

    notFound(mockRequest({ method: 'POST', originalUrl: '/api/nope' }), mockResponse(), next);

    sinon.assert.calledOnce(next);
    const err = next.firstCall.args[0] as NotFoundError;
    expect(err).to.be.instanceOf(NotFoundError);
    expect(err.statusCode).to.equal(404);
    expect(err.code).to.equal('ROUTE_NOT_FOUND');
    expect(err.message).to.equal('Route POST /api/nope not found');
  });

  it('leaves the query string (which may hold secrets) out of the message', () => {
    const next = mockNext();

    notFound(
      mockRequest({ method: 'GET', originalUrl: '/api/nope?token=example-secret' }),
      mockResponse(),
      next,
    );

    const err = next.firstCall.args[0] as NotFoundError;
    expect(err.message).to.equal('Route GET /api/nope not found');
    expect(err.message).not.to.include('example-secret');
  });
});
