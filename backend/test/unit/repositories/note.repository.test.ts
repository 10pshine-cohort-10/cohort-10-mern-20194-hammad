import { expect } from 'chai';
import { Types } from 'mongoose';
import sinon from 'sinon';
import type { NoteModel } from '../../../src/models/note.model';
import { createNoteRepository, toNoteRecord } from '../../../src/repositories/note.repository';
import { buildLeanNote, newId } from '../../helpers/factories';

/** A chainable stand-in for a Mongoose query: every builder returns itself, exec() resolves. */
function fakeQuery<T>(
  result: T,
): Record<'sort' | 'skip' | 'limit' | 'lean' | 'exec', sinon.SinonStub> {
  const query = {
    sort: sinon.stub(),
    skip: sinon.stub(),
    limit: sinon.stub(),
    lean: sinon.stub(),
    exec: sinon.stub().resolves(result),
  };
  for (const key of ['sort', 'skip', 'limit', 'lean'] as const) query[key].returns(query);
  return query;
}

function setup(): {
  model: Record<
    | 'find'
    | 'countDocuments'
    | 'findOne'
    | 'create'
    | 'findOneAndUpdate'
    | 'deleteOne'
    | 'deleteMany'
    | 'aggregate',
    sinon.SinonStub
  >;
  repo: ReturnType<typeof createNoteRepository>;
} {
  const model = {
    find: sinon.stub(),
    countDocuments: sinon.stub(),
    findOne: sinon.stub(),
    create: sinon.stub(),
    findOneAndUpdate: sinon.stub(),
    deleteOne: sinon.stub(),
    deleteMany: sinon.stub(),
    aggregate: sinon.stub(),
  };
  return { model, repo: createNoteRepository(model as unknown as NoteModel) };
}

describe('note repository', () => {
  const userId = newId();

  describe('toNoteRecord', () => {
    it('maps ids to strings and leaves out the owner and storage ids', () => {
      const itemId = new Types.ObjectId();
      const labelId = new Types.ObjectId();
      const fileId = new Types.ObjectId();
      const lean = buildLeanNote({
        checklist: [{ _id: itemId, text: 'a', isChecked: true, position: 1 }],
        labels: [labelId],
        attachments: [
          {
            _id: fileId,
            url: 'https://cdn.test/f.png',
            publicId: 'secret-storage-id',
            kind: 'image',
            originalName: 'f.png',
            mimeType: 'image/png',
            sizeBytes: 10,
          },
        ],
      });

      const record = toNoteRecord(lean);

      expect(record.id).to.equal(lean._id.toString());
      expect(record).to.not.have.any.keys('_id', 'user', '__v');
      expect(record.checklist).to.deep.equal([
        { id: itemId.toString(), text: 'a', isChecked: true, position: 1 },
      ]);
      expect(record.labels).to.deep.equal([labelId.toString()]);
      expect(record.attachments[0]).to.include({ id: fileId.toString(), kind: 'image' });
      expect(record.attachments[0]).to.not.have.property('publicId');
    });
  });

  it('findAllByUser() filters to the user’s active notes, sorts, pages and counts', async () => {
    const { model, repo } = setup();
    const docs = [buildLeanNote(), buildLeanNote()];
    const query = fakeQuery(docs);
    model.find.returns(query);
    model.countDocuments.returns({ exec: sinon.stub().resolves(7) });

    const result = await repo.findAllByUser(userId, { page: 3, limit: 2 });

    const filter = { user: userId, isArchived: false, trashedAt: null };
    expect(model.find).to.have.been.calledOnceWithExactly(filter);
    expect(model.countDocuments).to.have.been.calledOnceWithExactly(filter);
    expect(query.sort).to.have.been.calledWith({ isPinned: -1, updatedAt: -1, _id: -1 });
    expect(query.skip).to.have.been.calledWith(4);
    expect(query.limit).to.have.been.calledWith(2);
    expect(result.total).to.equal(7);
    expect(result.items.map((n) => n.id)).to.deep.equal(docs.map((d) => d._id.toString()));
  });

  it('findAllByUser() falls back to a substring search when full text finds nothing', async () => {
    const { model, repo } = setup();
    model.find.onFirstCall().returns(fakeQuery([]));
    model.find.onSecondCall().returns(fakeQuery([buildLeanNote()]));
    model.countDocuments.onFirstCall().returns({ exec: sinon.stub().resolves(0) });
    model.countDocuments.onSecondCall().returns({ exec: sinon.stub().resolves(1) });

    const result = await repo.findAllByUser(userId, { page: 1, limit: 20, q: 'groc' });

    const [first, second] = model.find.args.map(([filter]) => filter as Record<string, unknown>);
    expect(first).to.have.property('$text');
    expect(second).to.have.property('$or');
    expect(second).to.include({ user: userId });
    expect(result.total).to.equal(1);
  });

  it('findAllByUser() searches once when full text finds something', async () => {
    const { model, repo } = setup();
    model.find.returns(fakeQuery([buildLeanNote()]));
    model.countDocuments.returns({ exec: sinon.stub().resolves(1) });
    await repo.findAllByUser(userId, { page: 1, limit: 20, q: 'groceries' });
    expect(model.find).to.have.been.calledOnce;
  });

  it('findByIdForUser() queries by id AND owner', async () => {
    const { model, repo } = setup();
    const lean = buildLeanNote();
    model.findOne.returns(fakeQuery(lean));
    const id = lean._id.toString();

    const found = await repo.findByIdForUser(id, userId);

    expect(model.findOne).to.have.been.calledOnceWithExactly({ _id: id, user: userId });
    expect(found?.id).to.equal(id);
  });

  it('findByIdForUser() returns null when nothing matches', async () => {
    const { model, repo } = setup();
    model.findOne.returns(fakeQuery(null));
    expect(await repo.findByIdForUser(newId(), userId)).to.equal(null);
  });

  it('create() stores the owner with the data', async () => {
    const { model, repo } = setup();
    const lean = buildLeanNote();
    model.create.resolves({ toObject: () => lean });
    const data = { title: 'T', content: '<p>c</p>', contentText: 'c' };

    const record = await repo.create(userId, data);

    expect(model.create).to.have.been.calledOnceWithExactly({ ...data, user: userId });
    expect(record.id).to.equal(lean._id.toString());
  });

  it('updateForUser() sets only the given fields, scoped to the owner, with validators', async () => {
    const { model, repo } = setup();
    const lean = buildLeanNote({ title: 'New' });
    model.findOneAndUpdate.returns(fakeQuery(lean));
    const id = lean._id.toString();

    const record = await repo.updateForUser(id, userId, { title: 'New' });

    expect(model.findOneAndUpdate).to.have.been.calledOnceWithExactly(
      { _id: id, user: userId },
      { $set: { title: 'New' } },
      { returnDocument: 'after', runValidators: true },
    );
    expect(record?.title).to.equal('New');
  });

  it('updateForUser() returns null when nothing matches', async () => {
    const { model, repo } = setup();
    model.findOneAndUpdate.returns(fakeQuery(null));
    expect(await repo.updateForUser(newId(), userId, { title: 'x' })).to.equal(null);
  });

  it('deleteForUser() deletes by id AND owner and reports whether it deleted', async () => {
    const { model, repo } = setup();
    const id = newId();
    model.deleteOne.returns({ exec: sinon.stub().resolves({ deletedCount: 1 }) });
    expect(await repo.deleteForUser(id, userId)).to.equal(true);
    expect(model.deleteOne).to.have.been.calledOnceWithExactly({ _id: id, user: userId });

    model.deleteOne.returns({ exec: sinon.stub().resolves({ deletedCount: 0 }) });
    expect(await repo.deleteForUser(id, userId)).to.equal(false);
  });

  it('deleteAllByUser() deletes only that user’s notes and returns the count', async () => {
    const { model, repo } = setup();
    model.deleteMany.returns({ exec: sinon.stub().resolves({ deletedCount: 4 }) });

    expect(await repo.deleteAllByUser(userId)).to.equal(4);
    expect(model.deleteMany).to.have.been.calledOnceWithExactly({ user: userId });
    expect(await repo.deleteAllByUser('nope')).to.equal(0);
    expect(model.deleteMany).to.have.been.calledOnce;
  });

  it('getStatsForUser() matches the owner by ObjectId and defaults to zeros', async () => {
    const { model, repo } = setup();
    const stats = { total: 3, pinned: 1 };
    model.aggregate.returns({ exec: sinon.stub().resolves([stats]) });

    expect(await repo.getStatsForUser(userId)).to.equal(stats);
    const [pipeline] = model.aggregate.firstCall.args as [{ $match: { user: Types.ObjectId } }[]];
    expect(pipeline[0]?.$match.user).to.be.instanceOf(Types.ObjectId);
    expect(pipeline[0]?.$match.user.toString()).to.equal(userId);

    model.aggregate.returns({ exec: sinon.stub().resolves([]) });
    expect(await repo.getStatsForUser(userId)).to.include({ total: 0, labels: 0, trashed: 0 });
    model.aggregate.resetHistory();
    expect(await repo.getStatsForUser('nope')).to.include({ total: 0 });
    expect(model.aggregate).to.not.have.been.called;
  });

  it('answers invalid ids without querying', async () => {
    const { model, repo } = setup();
    expect(await repo.findAllByUser('nope', { page: 1, limit: 20 })).to.deep.equal({
      items: [],
      total: 0,
    });
    expect(await repo.findByIdForUser('nope', userId)).to.equal(null);
    expect(await repo.findByIdForUser(newId(), 'nope')).to.equal(null);
    expect(await repo.updateForUser('nope', userId, { title: 'x' })).to.equal(null);
    expect(await repo.deleteForUser('nope', userId)).to.equal(false);
    for (const stub of Object.values(model)) expect(stub).to.not.have.been.called;
  });
});
