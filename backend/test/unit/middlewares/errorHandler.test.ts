import { expect } from 'chai';
import mongoose from 'mongoose';
import sinon from 'sinon';
import { z } from 'zod';
import { createErrorHandler, normalizeError } from '../../../src/middlewares/errorHandler';
import type { ApiErrorBody } from '../../../src/types/api';
import { ConflictError, NotFoundError } from '../../../src/utils/AppError';
import { mockNext, mockRequest, mockResponse } from '../../helpers/mockReqRes';

const ValidationTestModel = mongoose.model(
  'ErrorHandlerValidationTest',
  new mongoose.Schema({ name: { type: String, required: true } }),
);

/** A mongoose ValidationError built offline (document validation needs no database). */
async function buildMongooseValidationError(): Promise<mongoose.Error.ValidationError> {
  const err: unknown = await new ValidationTestModel({}).validate().then(
    () => undefined,
    (e: unknown) => e,
  );
  if (!(err instanceof mongoose.Error.ValidationError)) throw new Error('expected ValidationError');
  return err;
}

/** The shape body-parser gives errors (http-errors). */
function buildBodyParserError(type: string, status: number): Error {
  return Object.assign(new SyntaxError('Unexpected token } in JSON'), { type, status });
}

describe('normalizeError', () => {
  it('keeps AppError status, code, message and details', () => {
    const details = [{ field: 'email', message: 'taken' }];
    const result = normalizeError(new ConflictError('Email in use', 'EMAIL_TAKEN', details));

    expect(result).to.deep.equal({
      statusCode: 409,
      code: 'EMAIL_TAKEN',
      message: 'Email in use',
      details,
      expose: true,
    });
  });

  it('maps a ZodError to 400 VALIDATION_ERROR with field details', () => {
    const parsed = z.object({ title: z.string() }).safeParse({});
    if (parsed.success) throw new Error('expected failure');

    const result = normalizeError(parsed.error);

    expect(result.statusCode).to.equal(400);
    expect(result.code).to.equal('VALIDATION_ERROR');
    expect(result.details[0]?.field).to.equal('title');
  });

  it('maps a mongoose ValidationError to 400 VALIDATION_ERROR with each failing path', async () => {
    const result = normalizeError(await buildMongooseValidationError());

    expect(result.statusCode).to.equal(400);
    expect(result.code).to.equal('VALIDATION_ERROR');
    expect(result.details).to.have.length(1);
    expect(result.details[0]?.field).to.equal('name');
  });

  it('maps a mongoose CastError to 400 INVALID_ID', () => {
    const result = normalizeError(new mongoose.Error.CastError('ObjectId', 'abc', '_id'));

    expect(result.statusCode).to.equal(400);
    expect(result.code).to.equal('INVALID_ID');
    expect(result.message).to.equal('Invalid value for _id');
    expect(result.details).to.deep.equal([{ field: '_id', message: 'Must be a valid ObjectId' }]);
  });

  it('maps a duplicate key error to 409 naming the field but not the value', () => {
    const dup = Object.assign(new Error('E11000 duplicate key'), {
      code: 11000,
      keyValue: { email: 'someone@example.com' },
    });

    const result = normalizeError(dup);

    expect(result.statusCode).to.equal(409);
    expect(result.code).to.equal('DUPLICATE_KEY');
    expect(result.message).to.equal('email already exists');
    expect(JSON.stringify(result)).to.not.include('someone@example.com');
  });

  it('falls back to keyPattern, then to "value", for duplicate keys', () => {
    expect(normalizeError({ code: 11000, keyPattern: { name: 1 } }).message).to.equal(
      'name already exists',
    );
    expect(normalizeError({ code: 11000 }).message).to.equal('value already exists');
  });

  it('maps malformed JSON bodies to 400 INVALID_JSON', () => {
    const result = normalizeError(buildBodyParserError('entity.parse.failed', 400));

    expect(result.statusCode).to.equal(400);
    expect(result.code).to.equal('INVALID_JSON');
  });

  it('maps oversized bodies to 413 PAYLOAD_TOO_LARGE', () => {
    const result = normalizeError(buildBodyParserError('entity.too.large', 413));

    expect(result.statusCode).to.equal(413);
    expect(result.code).to.equal('PAYLOAD_TOO_LARGE');
  });

  it('maps any other Error to a non-exposed 500 INTERNAL_ERROR', () => {
    const result = normalizeError(new TypeError('x is undefined'));

    expect(result).to.deep.equal({
      statusCode: 500,
      code: 'INTERNAL_ERROR',
      message: 'x is undefined',
      details: [],
      expose: false,
    });
  });

  it('handles non-Error throws', () => {
    const result = normalizeError('a string was thrown');

    expect(result.statusCode).to.equal(500);
    expect(result.message).to.equal('Internal server error');
  });
});

describe('errorHandler middleware', () => {
  const devHandler = createErrorHandler({ isProduction: false });
  const prodHandler = createErrorHandler({ isProduction: true });

  it('responds with the standard error body and request id', () => {
    const req = mockRequest({ id: 'req-123' });
    const res = mockResponse();

    devHandler(new NotFoundError('Note not found'), req, res, mockNext());

    sinon.assert.calledOnceWithExactly(res.status, 404);
    sinon.assert.calledOnceWithExactly(res.json, {
      success: false,
      error: { code: 'NOT_FOUND', message: 'Note not found', details: [] },
      requestId: 'req-123',
    });
  });

  it('logs 4xx errors at warn level, not error', () => {
    const req = mockRequest();

    devHandler(new NotFoundError(), req, mockResponse(), mockNext());

    sinon.assert.calledOnce(req.log.warn);
    sinon.assert.notCalled(req.log.error);
    const [fields, message] = req.log.warn.firstCall.args as [Record<string, unknown>, string];
    expect(fields).to.include({ code: 'NOT_FOUND', statusCode: 404 });
    expect(message).to.equal('request.rejected');
  });

  it('logs 5xx errors at error level with the error object (and its stack)', () => {
    const req = mockRequest();
    const err = new Error('db exploded');

    devHandler(err, req, mockResponse(), mockNext());

    sinon.assert.calledOnce(req.log.error);
    sinon.assert.notCalled(req.log.warn);
    const [fields, message] = req.log.error.firstCall.args as [Record<string, unknown>, string];
    expect(fields.err).to.equal(err);
    expect(message).to.equal('request.error');
  });

  it('includes the real message and stack for 5xx errors in development', () => {
    const res = mockResponse();

    devHandler(new Error('db exploded'), mockRequest(), res, mockNext());

    const body = res.json.firstCall.args[0] as ApiErrorBody;
    expect(body.error.message).to.equal('db exploded');
    expect(body.error.stack).to.be.a('string').and.include('db exploded');
  });

  it('hides internal messages and stacks in production', () => {
    const res = mockResponse();

    prodHandler(new Error('secret connection details'), mockRequest(), res, mockNext());

    sinon.assert.calledOnceWithExactly(res.status, 500);
    const body = res.json.firstCall.args[0] as ApiErrorBody;
    expect(body.error.message).to.equal('Internal server error');
    expect(body.error).to.not.have.property('stack');
    expect(JSON.stringify(body)).to.not.include('secret');
  });

  it('still shows AppError messages in production', () => {
    const res = mockResponse();

    prodHandler(new NotFoundError('Note not found'), mockRequest(), res, mockNext());

    const body = res.json.firstCall.args[0] as ApiErrorBody;
    expect(body.error.message).to.equal('Note not found');
  });

  it('never includes a stack for 4xx errors', () => {
    const res = mockResponse();

    devHandler(new NotFoundError(), mockRequest(), res, mockNext());

    const body = res.json.firstCall.args[0] as ApiErrorBody;
    expect(body.error).to.not.have.property('stack');
  });

  it('omits requestId when the request has none', () => {
    const req = mockRequest();
    (req as { id: unknown }).id = undefined;
    const res = mockResponse();

    devHandler(new NotFoundError(), req, res, mockNext());

    const body = res.json.firstCall.args[0] as ApiErrorBody;
    expect(body).to.not.have.property('requestId');
  });

  it('delegates to next(err) when headers were already sent', () => {
    const res = mockResponse();
    res.headersSent = true;
    const next = mockNext();
    const err = new Error('late');

    devHandler(err, mockRequest(), res, next);

    sinon.assert.calledOnceWithExactly(next, err);
    sinon.assert.notCalled(res.status);
  });
});
