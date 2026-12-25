import { expect } from 'chai';
import sinon from 'sinon';
import type { UserModel } from '../../../src/models/user.model';
import { createUserRepository, toUserRecord } from '../../../src/repositories/user.repository';
import { ConflictError } from '../../../src/utils/AppError';
import { buildLeanUser, newId } from '../../helpers/factories';

/** A chainable stand-in for a Mongoose query: select()/lean() return itself, exec() resolves. */
function fakeQuery<T>(result: T): {
  select: sinon.SinonStub;
  lean: sinon.SinonStub;
  exec: sinon.SinonStub;
} {
  const query = { select: sinon.stub(), lean: sinon.stub(), exec: sinon.stub().resolves(result) };
  query.select.returns(query);
  query.lean.returns(query);
  return query;
}

function fakeModel(): Record<
  'create' | 'findOne' | 'findById' | 'findByIdAndUpdate' | 'updateOne' | 'deleteOne',
  sinon.SinonStub
> {
  return {
    create: sinon.stub(),
    findOne: sinon.stub(),
    findById: sinon.stub(),
    findByIdAndUpdate: sinon.stub(),
    updateOne: sinon.stub(),
    deleteOne: sinon.stub(),
  };
}

describe('user repository', () => {
  let model: ReturnType<typeof fakeModel>;
  let repo: ReturnType<typeof createUserRepository>;

  beforeEach(() => {
    model = fakeModel();
    repo = createUserRepository(model as unknown as UserModel);
  });

  describe('toUserRecord', () => {
    it('maps _id to id, defaults avatarUrl to null and leaves the password hash out', () => {
      const lean = buildLeanUser();
      const record = toUserRecord(lean);

      expect(record.id).to.equal(lean._id.toString());
      expect(record.avatarUrl).to.equal(null);
      expect(record).to.not.have.property('_id');
      expect(record).to.not.have.property('passwordHash');
    });
  });

  it('create() stores the data and returns a record without the hash', async () => {
    const lean = buildLeanUser();
    model.create.resolves({ toObject: () => lean });

    const record = await repo.create({ name: lean.name, email: lean.email, passwordHash: 'h' });

    expect(model.create).to.have.been.calledOnceWithExactly({
      name: lean.name,
      email: lean.email,
      passwordHash: 'h',
    });
    expect(record.id).to.equal(lean._id.toString());
    expect(record).to.not.have.property('passwordHash');
  });

  it('create() turns a duplicate-key error into a 409 EMAIL_TAKEN', async () => {
    model.create.rejects(Object.assign(new Error('E11000 duplicate key'), { code: 11000 }));

    const err: unknown = await repo
      .create({ name: 'Ada', email: 'ada@example.com', passwordHash: 'h' })
      .catch((e: unknown) => e);

    expect(err).to.be.instanceOf(ConflictError);
    expect(err).to.include({ statusCode: 409, code: 'EMAIL_TAKEN' });
  });

  it('create() rethrows other errors unchanged', async () => {
    const boom = new Error('connection lost');
    model.create.rejects(boom);
    await expect(
      repo.create({ name: 'Ada', email: 'ada@example.com', passwordHash: 'h' }),
    ).to.be.rejectedWith(boom);
  });

  it('findByEmail() normalizes the email, selects the hash and returns it', async () => {
    const lean = buildLeanUser({ email: 'ada@example.com' });
    const query = fakeQuery(lean);
    model.findOne.returns(query);

    const found = await repo.findByEmail('  ADA@example.com ');

    expect(model.findOne).to.have.been.calledOnceWithExactly({ email: 'ada@example.com' });
    expect(query.select).to.have.been.calledOnceWithExactly('+passwordHash');
    expect(found?.passwordHash).to.equal(lean.passwordHash);
  });

  it('findByEmail() returns null when no user matches', async () => {
    model.findOne.returns(fakeQuery(null));
    expect(await repo.findByEmail('nobody@example.com')).to.equal(null);
  });

  it('findById() returns the record, or null for unknown and malformed ids', async () => {
    const lean = buildLeanUser();
    model.findById.returns(fakeQuery(lean));
    expect((await repo.findById(lean._id.toString()))?.id).to.equal(lean._id.toString());

    model.findById.returns(fakeQuery(null));
    expect(await repo.findById(newId())).to.equal(null);

    model.findById.resetHistory();
    expect(await repo.findById('not-an-id')).to.equal(null);
    expect(model.findById).to.not.have.been.called;
  });

  it('updateById() runs validators and returns the updated record', async () => {
    const lean = buildLeanUser({ name: 'New Name' });
    model.findByIdAndUpdate.returns(fakeQuery(lean));

    const updated = await repo.updateById(lean._id.toString(), { name: 'New Name' });

    expect(model.findByIdAndUpdate).to.have.been.calledOnceWithExactly(
      lean._id.toString(),
      { name: 'New Name' },
      { returnDocument: 'after', runValidators: true },
    );
    expect(updated?.name).to.equal('New Name');
    expect(await repo.updateById('bad', { name: 'x' })).to.equal(null);
  });

  it('updatePreferences() sets only the preferences it is given', async () => {
    const lean = buildLeanUser({ preferences: { theme: 'dark', viewMode: 'grid' } });
    const id = lean._id.toString();
    model.findByIdAndUpdate.returns(fakeQuery(lean));

    const updated = await repo.updatePreferences(id, { theme: 'dark', viewMode: undefined });

    expect(model.findByIdAndUpdate).to.have.been.calledOnceWithExactly(
      id,
      { $set: { 'preferences.theme': 'dark' } },
      { returnDocument: 'after', runValidators: true },
    );
    expect(updated?.preferences).to.deep.equal({ theme: 'dark', viewMode: 'grid' });

    await repo.updatePreferences(id, { viewMode: 'list' });
    expect(model.findByIdAndUpdate.lastCall.args[1]).to.deep.equal({
      $set: { 'preferences.viewMode': 'list' },
    });

    model.findByIdAndUpdate.returns(fakeQuery(null));
    expect(await repo.updatePreferences(newId(), { theme: 'dark' })).to.equal(null);
    expect(await repo.updatePreferences('bad', { theme: 'dark' })).to.equal(null);
  });

  it('incrementTokenVersion() increments atomically', async () => {
    const lean = buildLeanUser({ tokenVersion: 1 });
    model.findByIdAndUpdate.returns(fakeQuery(lean));

    const updated = await repo.incrementTokenVersion(lean._id.toString());

    expect(model.findByIdAndUpdate).to.have.been.calledWith(lean._id.toString(), {
      $inc: { tokenVersion: 1 },
    });
    expect(updated?.tokenVersion).to.equal(1);
    expect(await repo.incrementTokenVersion('bad')).to.equal(null);
  });

  it('setPasswordHash() replaces the hash and reports whether the user exists', async () => {
    const id = newId();
    model.updateOne.returns({ exec: sinon.stub().resolves({ matchedCount: 1 }) });
    expect(await repo.setPasswordHash(id, 'new-hash')).to.equal(true);
    expect(model.updateOne).to.have.been.calledOnceWithExactly(
      { _id: id },
      { $set: { passwordHash: 'new-hash' } },
    );

    model.updateOne.returns({ exec: sinon.stub().resolves({ matchedCount: 0 }) });
    expect(await repo.setPasswordHash(id, 'new-hash')).to.equal(false);

    model.updateOne.resetHistory();
    expect(await repo.setPasswordHash('bad', 'new-hash')).to.equal(false);
    expect(model.updateOne).to.not.have.been.called;
  });

  it('findByIdWithPassword() selects and returns the hash', async () => {
    const lean = buildLeanUser();
    const query = fakeQuery(lean);
    model.findById.returns(query);

    const found = await repo.findByIdWithPassword(lean._id.toString());

    expect(query.select).to.have.been.calledOnceWithExactly('+passwordHash');
    expect(found?.passwordHash).to.equal(lean.passwordHash);

    model.findById.returns(fakeQuery(null));
    expect(await repo.findByIdWithPassword(newId())).to.equal(null);
    expect(await repo.findByIdWithPassword('bad')).to.equal(null);
  });

  it('changePassword() sets the hash and bumps the tokenVersion in one update', async () => {
    const lean = buildLeanUser({ tokenVersion: 2 });
    model.findByIdAndUpdate.returns(fakeQuery(lean));

    const updated = await repo.changePassword(lean._id.toString(), 'new-hash');

    expect(model.findByIdAndUpdate).to.have.been.calledOnceWithExactly(
      lean._id.toString(),
      { $set: { passwordHash: 'new-hash' }, $inc: { tokenVersion: 1 } },
      { returnDocument: 'after' },
    );
    expect(updated?.tokenVersion).to.equal(2);
    expect(updated).to.not.have.property('passwordHash');

    model.findByIdAndUpdate.returns(fakeQuery(null));
    expect(await repo.changePassword(newId(), 'h')).to.equal(null);
    expect(await repo.changePassword('bad', 'h')).to.equal(null);
  });

  it('deleteById() reports whether a user was deleted', async () => {
    const id = newId();
    model.deleteOne.returns({ exec: sinon.stub().resolves({ deletedCount: 1 }) });
    expect(await repo.deleteById(id)).to.equal(true);
    expect(model.deleteOne).to.have.been.calledWith({ _id: id });

    model.deleteOne.returns({ exec: sinon.stub().resolves({ deletedCount: 0 }) });
    expect(await repo.deleteById(id)).to.equal(false);
    expect(await repo.deleteById('bad')).to.equal(false);
  });
});
