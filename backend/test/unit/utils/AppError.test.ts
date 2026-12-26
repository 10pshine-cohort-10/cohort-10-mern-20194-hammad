import { expect } from 'chai';
import {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  TooManyRequestsError,
  UnauthorizedError,
} from '../../../src/utils/AppError';

describe('AppError', () => {
  it('defaults to a 500 INTERNAL_ERROR with no details', () => {
    const err = new AppError('Boom');

    expect(err).to.be.instanceOf(Error);
    expect(err.message).to.equal('Boom');
    expect(err.statusCode).to.equal(500);
    expect(err.code).to.equal('INTERNAL_ERROR');
    expect(err.details).to.deep.equal([]);
    expect(err.name).to.equal('AppError');
    expect(err.stack).to.be.a('string');
  });

  it('keeps a custom status, code and details', () => {
    const details = [{ field: 'title', message: 'Too long' }];
    const err = new AppError('Nope', 418, 'TEAPOT', details);

    expect(err.statusCode).to.equal(418);
    expect(err.code).to.equal('TEAPOT');
    expect(err.details).to.deep.equal(details);
  });

  const cases = [
    { Cls: BadRequestError, status: 400, code: 'BAD_REQUEST', message: 'Bad request' },
    {
      Cls: UnauthorizedError,
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Authentication required',
    },
    {
      Cls: ForbiddenError,
      status: 403,
      code: 'FORBIDDEN',
      message: 'You do not have access to this resource',
    },
    { Cls: NotFoundError, status: 404, code: 'NOT_FOUND', message: 'Resource not found' },
    { Cls: ConflictError, status: 409, code: 'CONFLICT', message: 'Conflict' },
    {
      Cls: TooManyRequestsError,
      status: 429,
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many requests, please try again later',
    },
  ];

  for (const { Cls, status, code, message } of cases) {
    describe(Cls.name, () => {
      it(`defaults to ${status} ${code}`, () => {
        const err = new Cls();

        expect(err).to.be.instanceOf(AppError);
        expect(err).to.be.instanceOf(Cls);
        expect(err.statusCode).to.equal(status);
        expect(err.code).to.equal(code);
        expect(err.message).to.equal(message);
        expect(err.name).to.equal(Cls.name);
      });

      it('accepts a custom message, code and details', () => {
        const details = [{ field: 'x', message: 'bad' }];
        const err = new Cls('Custom', 'CUSTOM_CODE', details);

        expect(err.statusCode).to.equal(status);
        expect(err.message).to.equal('Custom');
        expect(err.code).to.equal('CUSTOM_CODE');
        expect(err.details).to.deep.equal(details);
      });
    });
  }
});
