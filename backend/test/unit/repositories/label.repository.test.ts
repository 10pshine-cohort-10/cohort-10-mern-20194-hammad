import { expect } from 'chai';
import { trusted, Types } from 'mongoose';
import sinon from 'sinon';
import type { LabelModel } from '../../../src/models/label.model';
import { createLabelRepository } from '../../../src/repositories/label.repository';
import { ConflictError } from '../../../src/utils/AppError';
import { newId } from '../../helpers/factories';

function chain(
  result: unknown,
): Record<'collation' | 'sort' | 'select' | 'lean' | 'exec', sinon.SinonStub> {
  const query = {
    collation: sinon.stub(),
    sort: sinon.stub(),
    select: sinon.stub(),
    lean: sinon.stub(),
    exec: sinon.stub().resolves(result),
  };
  for (const key of ['collation', 'sort', 'select', 'lean'] as const) query[key].returns(query);
  return query;
}

const execs = (value: unknown): { exec: sinon.SinonStub } => ({
  exec: sinon.stub().resolves(value),
});

function setup(): {
  model: Record<
    'find' | 'countDocuments' | 'create' | 'findOneAndUpdate' | 'deleteOne' | 'deleteMany',
    sinon.SinonStub
  >;
  repo: ReturnType<typeof createLabelRepository>;
} {
  const model = {
    find: sinon.stub(),
    countDocuments: sinon.stub(),
    create: sinon.stub(),
    findOneAndUpdate: sinon.stub(),
    deleteOne: sinon.stub(),
    deleteMany: sinon.stub(),
  };
  return { model, repo: createLabelRepository(model as unknown as LabelModel) };
}

const duplicateKey = Object.assign(new Error('E11000 duplicate key'), { code: 11000 });

describe('label repository', () => {
  const userId = newId();

  it('findAllByUser() lists the owner’s labels by name, ignoring case, numbers in order', async () => {
    const { model, repo } = setup();
    const id = new Types.ObjectId();
    const query = chain([{ _id: id, name: 'Work' }]);
    model.find.returns(query);

    expect(await repo.findAllByUser(userId)).to.deep.equal([{ id: id.toString(), name: 'Work' }]);
    expect(model.find).to.have.been.calledOnceWithExactly({ user: userId });
    expect(query.collation).to.have.been.calledWith({
      locale: 'en',
      strength: 2,
      numericOrdering: true,
    });
    expect(query.sort).to.have.been.calledWith({ name: 1 });

    expect(await repo.findAllByUser('nope')).to.deep.equal([]);
    expect(model.find).to.have.been.calledOnce;
  });

  it('countByUser() counts the owner’s labels', async () => {
    const { model, repo } = setup();
    model.countDocuments.returns(execs(4));
    expect(await repo.countByUser(userId)).to.equal(4);
    expect(model.countDocuments).to.have.been.calledOnceWithExactly({ user: userId });
    expect(await repo.countByUser('nope')).to.equal(0);
  });

  it('countOwnedByUser() counts the given ids among the owner’s labels, once each', async () => {
    const { model, repo } = setup();
    const [a, b] = [newId(), newId()];
    model.countDocuments.returns(execs(2));

    expect(await repo.countOwnedByUser(userId, [a, b, a])).to.equal(2);
    expect(model.countDocuments.firstCall.args[0]).to.deep.equal({
      _id: trusted({ $in: [a, b] }),
      user: userId,
    });

    expect(await repo.countOwnedByUser(userId, [])).to.equal(0);
    expect(await repo.countOwnedByUser(userId, ['nope'])).to.equal(0);
    expect(await repo.countOwnedByUser('nope', [a])).to.equal(0);
    expect(model.countDocuments).to.have.been.calledOnce;
  });

  it('create() stores the owner and name', async () => {
    const { model, repo } = setup();
    const id = new Types.ObjectId();
    model.create.resolves({ _id: id, name: 'Work' });

    expect(await repo.create(userId, 'Work')).to.deep.equal({ id: id.toString(), name: 'Work' });
    expect(model.create).to.have.been.calledOnceWithExactly({ user: userId, name: 'Work' });
  });

  it('create() and renameForUser() answer 409 LABEL_EXISTS for a name the user has', async () => {
    const { model, repo } = setup();
    model.create.rejects(duplicateKey);
    const lean = { lean: sinon.stub().returns({ exec: sinon.stub().rejects(duplicateKey) }) };
    model.findOneAndUpdate.returns(lean);

    for (const attempt of [
      repo.create(userId, 'work'),
      repo.renameForUser(newId(), userId, 'work'),
    ]) {
      const err: unknown = await attempt.catch((e: unknown) => e);
      expect(err).to.be.instanceOf(ConflictError);
      expect(err).to.include({ code: 'LABEL_EXISTS' });
    }
  });

  it('create() passes other errors on', async () => {
    const { model, repo } = setup();
    model.create.rejects(new Error('db down'));
    await expect(repo.create(userId, 'x')).to.be.rejectedWith('db down');
  });

  it('renameForUser() renames by id AND owner with validators; null when nothing matches', async () => {
    const { model, repo } = setup();
    const id = new Types.ObjectId();
    model.findOneAndUpdate.returns({
      lean: sinon.stub().returns(execs({ _id: id, name: 'Home' })),
    });

    expect(await repo.renameForUser(id.toString(), userId, 'Home')).to.deep.equal({
      id: id.toString(),
      name: 'Home',
    });
    expect(model.findOneAndUpdate).to.have.been.calledOnceWithExactly(
      { _id: id.toString(), user: userId },
      { $set: { name: 'Home' } },
      { returnDocument: 'after', runValidators: true },
    );

    model.findOneAndUpdate.returns({ lean: sinon.stub().returns(execs(null)) });
    expect(await repo.renameForUser(newId(), userId, 'x')).to.equal(null);
    expect(await repo.renameForUser('nope', userId, 'x')).to.equal(null);
  });

  it('deleteForUser() deletes by id AND owner', async () => {
    const { model, repo } = setup();
    const id = newId();
    model.deleteOne.returns(execs({ deletedCount: 1 }));
    expect(await repo.deleteForUser(id, userId)).to.equal(true);
    expect(model.deleteOne).to.have.been.calledOnceWithExactly({ _id: id, user: userId });

    model.deleteOne.returns(execs({ deletedCount: 0 }));
    expect(await repo.deleteForUser(id, userId)).to.equal(false);
    expect(await repo.deleteForUser('nope', userId)).to.equal(false);
  });

  it('deleteAllByUser() deletes only the owner’s labels', async () => {
    const { model, repo } = setup();
    model.deleteMany.returns(execs({ deletedCount: 3 }));
    expect(await repo.deleteAllByUser(userId)).to.equal(3);
    expect(model.deleteMany).to.have.been.calledOnceWithExactly({ user: userId });
    expect(await repo.deleteAllByUser('nope')).to.equal(0);
  });
});
