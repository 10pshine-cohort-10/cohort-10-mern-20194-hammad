import { expect } from 'chai';
import { trusted, Types } from 'mongoose';
import sinon from 'sinon';
import type { NoteModel } from '../../../src/models/note.model';
import { createNoteRepository, toNoteRecord } from '../../../src/repositories/note.repository';
import { buildLeanNote, newId } from '../../helpers/factories';

/** A chainable stand-in for a Mongoose query: every builder returns itself, exec() resolves. */
function fakeQuery<T>(
  result: T,
): Record<'sort' | 'skip' | 'limit' | 'select' | 'populate' | 'lean' | 'exec', sinon.SinonStub> {
  const query = {
    sort: sinon.stub(),
    skip: sinon.stub(),
    limit: sinon.stub(),
    select: sinon.stub(),
    populate: sinon.stub(),
    lean: sinon.stub(),
    exec: sinon.stub().resolves(result),
  };
  for (const key of ['sort', 'skip', 'limit', 'select', 'populate', 'lean'] as const) {
    query[key].returns(query);
  }
  return query;
}

function setup(): {
  model: Record<
    | 'find'
    | 'countDocuments'
    | 'findOne'
    | 'create'
    | 'findOneAndUpdate'
    | 'findOneAndDelete'
    | 'deleteMany'
    | 'aggregate'
    | 'bulkWrite'
    | 'updateMany'
    | 'insertMany',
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
    findOneAndDelete: sinon.stub(),
    deleteMany: sinon.stub(),
    aggregate: sinon.stub(),
    bulkWrite: sinon.stub(),
    updateMany: sinon.stub(),
    insertMany: sinon.stub(),
  };
  return { model, repo: createNoteRepository(model as unknown as NoteModel) };
}

describe('note repository', () => {
  const userId = newId();

  describe('toNoteRecord', () => {
    it('maps ids to strings and leaves out the owner and storage ids', () => {
      const itemId = new Types.ObjectId();
      const [work, home] = [new Types.ObjectId(), new Types.ObjectId()];
      const fileId = new Types.ObjectId();
      const lean = buildLeanNote({
        checklist: [{ _id: itemId, text: 'a', isChecked: true, position: 1 }],
        labels: [
          { _id: work, name: 'work' },
          { _id: home, name: 'Home' },
        ],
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
      // Sorted by name, whatever the case.
      expect(record.labels).to.deep.equal([
        { id: home.toString(), name: 'Home' },
        { id: work.toString(), name: 'work' },
      ]);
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
    expect(query.sort).to.have.been.calledWith({
      isPinned: -1,
      position: 1,
      updatedAt: -1,
      _id: -1,
    });
    expect(query.skip).to.have.been.calledWith(4);
    expect(query.limit).to.have.been.calledWith(2);
    expect(query.populate).to.have.been.calledWith({ path: 'labels', select: 'name' });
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
    const query = fakeQuery(lean);
    model.findOne.returns(query);
    const id = lean._id.toString();

    const found = await repo.findByIdForUser(id, userId);

    expect(model.findOne).to.have.been.calledOnceWithExactly({ _id: id, user: userId });
    expect(query.populate).to.have.been.calledWith({ path: 'labels', select: 'name' });
    expect(found?.id).to.equal(id);
  });

  it('findByIdForUser() returns null when nothing matches', async () => {
    const { model, repo } = setup();
    model.findOne.returns(fakeQuery(null));
    expect(await repo.findByIdForUser(newId(), userId)).to.equal(null);
  });

  it('create() stores the owner with the data, first in the manual order', async () => {
    const { model, repo } = setup();
    const lean = buildLeanNote();
    const first = fakeQuery({ position: -3 });
    model.findOne.returns(first);
    model.create.resolves({ toObject: () => lean });
    const data = { title: 'T', content: '<p>c</p>', contentText: 'c' };

    const record = await repo.create(userId, data);

    expect(model.findOne).to.have.been.calledOnceWithExactly({ user: userId });
    expect(first.sort).to.have.been.calledWith({ position: 1 });
    expect(model.create).to.have.been.calledOnceWithExactly({
      ...data,
      user: userId,
      position: -4,
    });
    expect(record.id).to.equal(lean._id.toString());
  });

  it('create() with labels reads the note back for the label names', async () => {
    const { model, repo } = setup();
    const labelId = new Types.ObjectId();
    const created = { ...buildLeanNote(), labels: [labelId] };
    const populated = buildLeanNote({ _id: created._id, labels: [{ _id: labelId, name: 'Work' }] });
    model.findOne.onFirstCall().returns(fakeQuery(null));
    model.findOne.onSecondCall().returns(fakeQuery(populated));
    model.create.resolves({ toObject: () => created });

    const record = await repo.create(userId, {
      title: 'T',
      content: '',
      contentText: '',
      labels: [labelId.toString()],
    });

    expect(model.findOne.secondCall.args[0]).to.deep.equal({
      _id: created._id.toString(),
      user: userId,
    });
    expect(record.labels).to.deep.equal([{ id: labelId.toString(), name: 'Work' }]);
  });

  it('create() starts at position 0 for the user’s first note', async () => {
    const { model, repo } = setup();
    model.findOne.returns(fakeQuery(null));
    model.create.resolves({ toObject: () => buildLeanNote() });

    await repo.create(userId, { title: 'T', content: '', contentText: '' });

    expect(model.create.firstCall.args[0]).to.include({ position: 0 });
  });

  it('reorderForUser() checks ownership, then writes every position scoped to the owner', async () => {
    const { model, repo } = setup();
    const [a, b] = [newId(), newId()];
    model.countDocuments.returns({ exec: sinon.stub().resolves(2) });
    model.bulkWrite.resolves({});

    const items = [
      { id: a, position: -2 },
      { id: b, position: -1 },
    ];
    expect(await repo.reorderForUser(userId, items)).to.equal(true);

    const [filter] = model.countDocuments.firstCall.args as [Record<string, unknown>];
    expect(filter).to.deep.include({ user: userId, _id: trusted({ $in: [a, b] }) });
    expect(model.bulkWrite).to.have.been.calledOnceWithExactly(
      [
        {
          updateOne: {
            filter: { _id: a, user: userId },
            update: { $set: { position: -2 } },
            timestamps: false,
          },
        },
        {
          updateOne: {
            filter: { _id: b, user: userId },
            update: { $set: { position: -1 } },
            timestamps: false,
          },
        },
      ],
      { ordered: false },
    );
  });

  it('reorderForUser() changes nothing when any note is not the user’s', async () => {
    const { model, repo } = setup();
    model.countDocuments.returns({ exec: sinon.stub().resolves(1) });

    const items = [
      { id: newId(), position: 0 },
      { id: newId(), position: 1 },
    ];
    expect(await repo.reorderForUser(userId, items)).to.equal(false);
    expect(model.bulkWrite).to.not.have.been.called;

    expect(await repo.reorderForUser(userId, [{ id: 'nope', position: 0 }])).to.equal(false);
    expect(await repo.reorderForUser('nope', items)).to.equal(false);
    expect(model.countDocuments).to.have.been.calledOnce;
  });

  it('updateForUser() sets only the given fields, scoped to the owner, with validators', async () => {
    const { model, repo } = setup();
    const lean = buildLeanNote({ title: 'New' });
    model.findOneAndUpdate.returns(fakeQuery(lean));
    const id = lean._id.toString();

    const record = await repo.updateForUser(id, userId, { title: 'New' });

    expect(model.findOneAndUpdate).to.have.been.calledOnceWithExactly(
      { _id: id, user: userId, trashedAt: null },
      { $set: { title: 'New' } },
      { returnDocument: 'after', runValidators: true },
    );
    expect(record?.title).to.equal('New');
  });

  it('updateForUser() stores checklist ids as _id and leaves new items without one', async () => {
    const { model, repo } = setup();
    model.findOneAndUpdate.returns(fakeQuery(buildLeanNote()));
    const id = newId();
    const itemId = newId();

    await repo.updateForUser(id, userId, {
      checklist: [
        { id: itemId, text: 'a', isChecked: true, position: 0 },
        { text: 'b', isChecked: false, position: 1 },
      ],
    });

    expect(model.findOneAndUpdate.firstCall.args[1]).to.deep.equal({
      $set: {
        checklist: [
          { _id: itemId, text: 'a', isChecked: true, position: 0 },
          { text: 'b', isChecked: false, position: 1 },
        ],
      },
    });
  });

  it('setReminderForUser() sets a time that is not sent yet, without counting as an edit', async () => {
    const { model, repo } = setup();
    model.findOneAndUpdate.returns(fakeQuery(buildLeanNote()));
    const id = newId();
    const reminderAt = new Date('2027-01-05T08:00:00Z');

    await repo.setReminderForUser(id, userId, reminderAt);

    expect(model.findOneAndUpdate).to.have.been.calledOnceWithExactly(
      { _id: id, user: userId, trashedAt: null },
      { $set: { reminderAt, reminderSentAt: null } },
      { returnDocument: 'after', runValidators: true, timestamps: false },
    );
  });

  it('findDueForUser() returns nothing for a bad user id without a query', async () => {
    const { model, repo } = setup();
    expect(await repo.findDueForUser('nope', new Date(), new Date())).to.deep.equal([]);
    expect(model.find).not.to.have.been.called;
  });

  it('claimDueReminders() marks what it found as sent and returns only ids', async () => {
    const { model, repo } = setup();
    const lean = buildLeanNote();
    model.find.returns(fakeQuery([lean]));
    model.updateMany.returns(fakeQuery({ modifiedCount: 1 }));
    const now = new Date();

    expect(await repo.claimDueReminders(now)).to.deep.equal([
      { noteId: lean._id.toString(), userId: lean.user.toString() },
    ]);
    expect(model.updateMany.firstCall.args.slice(1)).to.deep.equal([
      { $set: { reminderSentAt: now } },
      { timestamps: false },
    ]);
  });

  it('claimDueReminders() writes nothing when nothing is due', async () => {
    const { model, repo } = setup();
    model.find.returns(fakeQuery([]));
    expect(await repo.claimDueReminders(new Date())).to.deep.equal([]);
    expect(model.updateMany).not.to.have.been.called;
  });

  it('setChecklistItemForUser() ticks the matched item of a checklist outside the trash', async () => {
    const { model, repo } = setup();
    model.findOneAndUpdate.returns(fakeQuery(buildLeanNote()));
    const id = newId();
    const itemId = newId();

    expect(await repo.setChecklistItemForUser(id, userId, itemId, true)).not.to.equal(null);
    expect(model.findOneAndUpdate).to.have.been.calledOnceWithExactly(
      { _id: id, user: userId, trashedAt: null, type: 'checklist', 'checklist._id': itemId },
      { $set: { 'checklist.$.isChecked': true } },
      { returnDocument: 'after', runValidators: true },
    );
  });

  it('setChecklistItemForUser() answers null for a bad item id without a query', async () => {
    const { model, repo } = setup();
    expect(await repo.setChecklistItemForUser(newId(), userId, 'nope', true)).to.equal(null);
    expect(model.findOneAndUpdate).not.to.have.been.called;
  });

  it('updateForUser() returns null when nothing matches', async () => {
    const { model, repo } = setup();
    model.findOneAndUpdate.returns(fakeQuery(null));
    expect(await repo.updateForUser(newId(), userId, { title: 'x' })).to.equal(null);
  });

  it('setStateForUser() changes a note outside the trash without touching updatedAt', async () => {
    const { model, repo } = setup();
    const lean = buildLeanNote({ isPinned: true });
    model.findOneAndUpdate.returns(fakeQuery(lean));
    const id = lean._id.toString();

    const record = await repo.setStateForUser(id, userId, { isPinned: true });

    expect(model.findOneAndUpdate).to.have.been.calledOnceWithExactly(
      { _id: id, user: userId, trashedAt: null },
      { $set: { isPinned: true } },
      { returnDocument: 'after', runValidators: true, timestamps: false },
    );
    expect(record?.isPinned).to.equal(true);
  });

  it('setLabelsForUser() replaces the labels of a note outside the trash, not an edit', async () => {
    const { model, repo } = setup();
    const lean = buildLeanNote();
    model.findOneAndUpdate.returns(fakeQuery(lean));
    const id = lean._id.toString();
    const labelIds = [newId(), newId()];

    expect((await repo.setLabelsForUser(id, userId, labelIds))?.id).to.equal(id);
    expect(model.findOneAndUpdate).to.have.been.calledOnceWithExactly(
      { _id: id, user: userId, trashedAt: null },
      { $set: { labels: labelIds } },
      { returnDocument: 'after', runValidators: true, timestamps: false },
    );
  });

  it('removeLabelFromAll() pulls the label from the owner’s notes only', async () => {
    const { model, repo } = setup();
    const labelId = newId();
    model.updateMany.returns({ exec: sinon.stub().resolves({ modifiedCount: 3 }) });

    expect(await repo.removeLabelFromAll(userId, labelId)).to.equal(3);
    expect(model.updateMany).to.have.been.calledOnceWithExactly(
      { user: userId, labels: labelId },
      { $pull: { labels: labelId } },
      { timestamps: false },
    );

    expect(await repo.removeLabelFromAll(userId, 'nope')).to.equal(0);
    expect(await repo.removeLabelFromAll('nope', labelId)).to.equal(0);
    expect(model.updateMany).to.have.been.calledOnce;
  });

  it('restoreForUser() only takes notes out of the trash', async () => {
    const { model, repo } = setup();
    const lean = buildLeanNote();
    model.findOneAndUpdate.returns(fakeQuery(lean));
    const id = lean._id.toString();

    expect((await repo.restoreForUser(id, userId))?.id).to.equal(id);
    const [filter, update, options] = model.findOneAndUpdate.firstCall.args as [
      Record<string, unknown>,
      unknown,
      unknown,
    ];
    expect(filter).to.deep.include({ _id: id, user: userId, trashedAt: trusted({ $ne: null }) });
    expect(update).to.deep.equal({ $set: { trashedAt: null } });
    expect(options).to.include({ timestamps: false });

    model.findOneAndUpdate.returns(fakeQuery(null));
    expect(await repo.restoreForUser(id, userId)).to.equal(null);
  });

  it('deleteTrashedForUser() deletes by id AND owner, only from the trash', async () => {
    const { model, repo } = setup();
    const id = newId();
    const file = { publicId: 'inkwell/u/1', kind: 'image', url: 'https://cdn.test/1.png' };
    model.findOneAndDelete.returns(fakeQuery({ attachments: [file] }));
    expect(await repo.deleteTrashedForUser(id, userId)).to.deep.equal({
      count: 1,
      files: [{ publicId: 'inkwell/u/1', kind: 'image' }],
    });
    expect(model.findOneAndDelete.firstCall.args[0]).to.deep.equal({
      _id: id,
      user: userId,
      trashedAt: trusted({ $ne: null }),
    });

    model.findOneAndDelete.returns(fakeQuery(null));
    expect(await repo.deleteTrashedForUser(id, userId)).to.equal(null);
  });

  describe('deleting many notes', () => {
    const none = { count: 0, files: [] };
    const cutoff = new Date('2027-01-01T03:00:00Z');

    function deleting(count: number): ReturnType<typeof setup> {
      const parts = setup();
      parts.model.find.returns(fakeQuery([]));
      parts.model.deleteMany.returns({ exec: sinon.stub().resolves({ deletedCount: count }) });
      return parts;
    }

    it('deleteAllTrashedByUser() empties only that user’s trash', async () => {
      const { model, repo } = deleting(2);
      expect(await repo.deleteAllTrashedByUser(userId)).to.deep.equal({ count: 2, files: [] });
      expect(model.deleteMany.firstCall.args[0]).to.deep.equal({
        user: userId,
        trashedAt: trusted({ $ne: null }),
      });
      expect(await repo.deleteAllTrashedByUser('nope')).to.deep.equal(none);
      expect(model.deleteMany).to.have.been.calledOnce;
    });

    it('deleteTrashedBefore() deletes every note trashed before the cutoff', async () => {
      const { model, repo } = deleting(5);
      expect(await repo.deleteTrashedBefore(cutoff)).to.deep.equal({ count: 5, files: [] });
      expect(model.deleteMany.firstCall.args[0]).to.deep.equal({
        trashedAt: trusted({ $lt: cutoff }),
      });
    });

    it('deleteAllByUser() deletes only that user’s notes', async () => {
      const { model, repo } = deleting(4);
      expect(await repo.deleteAllByUser(userId)).to.deep.equal({ count: 4, files: [] });
      expect(model.deleteMany).to.have.been.calledOnceWithExactly({ user: userId });
      expect(await repo.deleteAllByUser('nope')).to.deep.equal(none);
      expect(model.deleteMany).to.have.been.calledOnce;
    });

    it('leaves out the files of a note that was restored meanwhile', async () => {
      const { model, repo } = deleting(1);
      const [gone, restored] = [new Types.ObjectId(), new Types.ObjectId()];
      const file = (publicId: string): object => ({ publicId, kind: 'file' });
      model.find.onFirstCall().returns(
        fakeQuery([
          { _id: gone, attachments: [file('a'), file('b')] },
          { _id: restored, attachments: [file('c')] },
        ]),
      );
      model.find.onSecondCall().returns(fakeQuery([{ _id: restored }]));
      expect(await repo.deleteAllTrashedByUser(userId)).to.deep.equal({
        count: 1,
        files: [file('a'), file('b')],
      });
    });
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
    expect(await repo.getStatsForUser(userId)).to.include({ total: 0, trashed: 0 });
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
    expect(await repo.setStateForUser(newId(), 'nope', { isPinned: true })).to.equal(null);
    expect(await repo.restoreForUser('nope', userId)).to.equal(null);
    expect(await repo.deleteTrashedForUser('nope', userId)).to.equal(null);
    expect(await repo.removeAttachmentForUser(newId(), userId, 'nope')).to.equal(null);
    for (const stub of Object.values(model)) expect(stub).to.not.have.been.called;
  });

  it('findAllForExport reads every note outside the trash, in order', async () => {
    const { model, repo } = setup();
    const query = fakeQuery([buildLeanNote({ title: 'One' })]);
    model.find.returns(query);

    const notes = await repo.findAllForExport(userId);

    expect(model.find).to.have.been.calledOnceWithExactly({ user: userId, trashedAt: null });
    expect(query.sort).to.have.been.calledOnceWithExactly({ position: 1, _id: -1 });
    expect(notes.map((note) => note.title)).to.deep.equal(['One']);
    expect(await repo.findAllForExport('bad')).to.deep.equal([]);
  });

  it('importForUser adds the notes ahead of the others, in order, for this user', async () => {
    const { model, repo } = setup();
    const { _id, user, labels, trashedAt, position, attachments, ...item } = buildLeanNote();
    model.findOne.returns(fakeQuery({ position: 4 }));
    model.insertMany.resolves([{}, {}]);

    const items = [
      { ...item, checklist: [], labels: [] },
      { ...item, title: 'Second', checklist: [], labels: [] },
    ];
    expect(await repo.importForUser(userId, items)).to.equal(2);

    const [docs, options] = model.insertMany.firstCall.args as [Record<string, unknown>[], object];
    expect(docs.map((doc) => [doc.user, doc.position, doc.title])).to.deep.equal([
      [userId, 2, 'Shopping list'],
      [userId, 3, 'Second'],
    ]);
    expect(options).to.deep.equal({ ordered: false });
    expect(await repo.importForUser(userId, [])).to.equal(0);
    expect(await repo.importForUser('bad', items)).to.equal(0);
    expect(model.insertMany).to.have.been.calledOnce;
  });
});
