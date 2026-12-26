import { expect } from 'chai';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import sinon from 'sinon';
import { logger } from '../../src/config/logger';
import { connect, disconnect, isDbConnected } from '../../src/db/connect';

describe('db connection (integration)', () => {
  let server: MongoMemoryServer;

  before(async function (this: Mocha.Context) {
    this.timeout(600_000);
    server = await MongoMemoryServer.create();
  });

  after(async () => {
    await server.stop();
  });

  afterEach(() => sinon.restore());

  it('logs a planned disconnect at info level, not as a warning', async () => {
    await connect(server.getUri('inkwell-connect-test'));
    expect(isDbConnected()).to.equal(true);
    const info = sinon.spy(logger, 'info');
    const warn = sinon.spy(logger, 'warn');

    await disconnect();

    expect(isDbConnected()).to.equal(false);
    expect(info).to.have.been.calledWith('db.disconnected');
    expect(warn).to.not.have.been.calledWith('db.disconnected');
  });

  it('logs an unexpected disconnect as a warning', async () => {
    await connect(server.getUri('inkwell-connect-test'));
    const warn = sinon.spy(logger, 'warn');

    mongoose.connection.emit('disconnected');

    expect(warn).to.have.been.calledWith('db.disconnected');
    await disconnect();
  });
});
