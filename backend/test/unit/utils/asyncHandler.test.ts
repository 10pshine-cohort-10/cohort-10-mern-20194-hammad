import { expect } from 'chai';
import sinon from 'sinon';
import { asyncHandler } from '../../../src/utils/asyncHandler';
import { mockNext, mockRequest, mockResponse } from '../../helpers/mockReqRes';

/** Lets queued promise callbacks run before asserting. */
const flushPromises = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

describe('asyncHandler', () => {
  it('calls the handler with req, res and next', async () => {
    const handler = sinon.stub().resolves();
    const req = mockRequest();
    const res = mockResponse();
    const next = mockNext();

    asyncHandler(handler)(req, res, next);
    await flushPromises();

    sinon.assert.calledOnceWithExactly(handler, req, res, next);
    sinon.assert.notCalled(next);
  });

  it('passes a rejected promise to next(err)', async () => {
    const error = new Error('db down');
    const next = mockNext();

    asyncHandler(() => Promise.reject(error))(mockRequest(), mockResponse(), next);
    await flushPromises();

    sinon.assert.calledOnceWithExactly(next, error);
  });

  it('passes an error thrown before the first await to next(err)', async () => {
    const error = new Error('sync throw');
    const next = mockNext();
    const handler = (): Promise<void> => {
      throw error;
    };

    asyncHandler(handler)(mockRequest(), mockResponse(), next);
    await flushPromises();

    sinon.assert.calledOnceWithExactly(next, error);
  });

  it('does not call next when the handler sends a response', async () => {
    const res = mockResponse();
    const next = mockNext();

    asyncHandler(async (_req, response) => {
      await Promise.resolve();
      response.json({ ok: true });
    })(mockRequest(), res, next);
    await flushPromises();

    sinon.assert.calledOnceWithExactly(res.json, { ok: true });
    expect(next.called).to.equal(false);
  });
});
