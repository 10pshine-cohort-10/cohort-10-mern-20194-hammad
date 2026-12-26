import { expect } from 'chai';
import sinon from 'sinon';
import { copyTitle, createNoteService } from '../../../src/services/note.service';
import { BadRequestError, ConflictError, NotFoundError } from '../../../src/utils/AppError';
import { buildNoteRecord, newId } from '../../helpers/factories';

function setup(): {
  notes: Record<
    | 'findAllByUser'
    | 'findByIdForUser'
    | 'create'
    | 'updateForUser'
    | 'setStateForUser'
    | 'restoreForUser'
    | 'deleteTrashedForUser'
    | 'deleteAllTrashedByUser'
    | 'reorderForUser'
    | 'setLabelsForUser'
    | 'setChecklistItemForUser'
    | 'setReminderForUser'
    | 'findDueForUser'
    | 'claimDueReminders',
    sinon.SinonStub
  >;
  labels: { countOwnedByUser: sinon.SinonStub };
  service: ReturnType<typeof createNoteService>;
} {
  const notes = {
    findAllByUser: sinon.stub(),
    findByIdForUser: sinon.stub(),
    create: sinon.stub(),
    updateForUser: sinon.stub(),
    setStateForUser: sinon.stub(),
    restoreForUser: sinon.stub(),
    deleteTrashedForUser: sinon.stub(),
    deleteAllTrashedByUser: sinon.stub(),
    deleteTrashedBefore: sinon.stub(),
    reorderForUser: sinon.stub(),
    setLabelsForUser: sinon.stub(),
    setChecklistItemForUser: sinon.stub(),
    setReminderForUser: sinon.stub(),
    findDueForUser: sinon.stub(),
    claimDueReminders: sinon.stub(),
    removeLabelFromAll: sinon.stub(),
    deleteAllByUser: sinon.stub(),
    getStatsForUser: sinon.stub(),
    findAllForExport: sinon.stub(),
    importForUser: sinon.stub(),
    addAttachmentForUser: sinon.stub(),
    removeAttachmentForUser: sinon.stub(),
  };
  const labels = { countOwnedByUser: sinon.stub() };
  return { notes, labels, service: createNoteService({ notes, labels, trashRetentionDays: 30 }) };
}

/** The error a promise rejects with. */
function failure(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => expect.fail('expected a rejection'),
    (err: unknown) => err,
  );
}

describe('note service', () => {
  const userId = newId();
  const noteId = newId();

  it('list() returns a page with the total', async () => {
    const { notes, service } = setup();
    const items = [buildNoteRecord()];
    notes.findAllByUser.resolves({ items, total: 41 });

    const query = {
      page: 2,
      limit: 20,
      view: 'active' as const,
      q: 'milk',
      sort: 'title' as const,
    };
    const page = await service.list(userId, query);

    expect(notes.findAllByUser).to.have.been.calledOnceWithExactly(userId, query);
    expect(page).to.deep.equal({ items, page: 2, limit: 20, total: 41 });
  });

  it('get() returns the user’s note', async () => {
    const { notes, service } = setup();
    const note = buildNoteRecord({ id: noteId });
    notes.findByIdForUser.resolves(note);

    expect(await service.get(userId, noteId)).to.equal(note);
    expect(notes.findByIdForUser).to.have.been.calledOnceWithExactly(noteId, userId);
  });

  it('get() throws 404 NOTE_NOT_FOUND for a missing or someone else’s note', async () => {
    const { notes, service } = setup();
    notes.findByIdForUser.resolves(null);

    const err: unknown = await service.get(userId, noteId).catch((e: unknown) => e);
    expect(err).to.be.instanceOf(NotFoundError);
    expect(err).to.include({ code: 'NOTE_NOT_FOUND', message: 'Note not found' });
  });

  it('create() sanitizes the HTML and stores its plain text', async () => {
    const { notes, service } = setup();
    const created = buildNoteRecord();
    notes.create.resolves(created);

    const result = await service.create(userId, {
      title: 'Hi',
      content: '<p>Safe <b>x</b></p><img src=x onerror=alert(1)><script>bad()</script>',
    });

    expect(result).to.equal(created);
    expect(notes.create).to.have.been.calledOnceWithExactly(userId, {
      title: 'Hi',
      type: 'text',
      content: '<p>Safe x</p>',
      contentText: 'Safe x',
      checklist: [],
    });
  });

  it('create() with labels checks they are the user’s, then stores them', async () => {
    const { notes, labels, service } = setup();
    notes.create.resolves(buildNoteRecord());
    const [a, b] = [newId(), newId()];
    labels.countOwnedByUser.resolves(2);

    await service.create(userId, { title: 'T', content: '', labelIds: [a, b] });

    expect(labels.countOwnedByUser).to.have.been.calledOnceWithExactly(userId, [a, b]);
    expect(notes.create.firstCall.args[1]).to.include({ title: 'T' });
    expect(notes.create.firstCall.args[1]).to.deep.include({ labels: [a, b] });
  });

  it('create() refuses labels that are not the user’s (404, nothing created)', async () => {
    const { notes, labels, service } = setup();
    labels.countOwnedByUser.resolves(1);

    const err = await failure(
      service.create(userId, { title: 'T', content: '', labelIds: [newId(), newId()] }),
    );

    expect(err).to.be.instanceOf(NotFoundError);
    expect(err).to.include({ code: 'LABEL_NOT_FOUND' });
    expect(notes.create).to.not.have.been.called;
  });

  it('create() accepts a title without content, and content without a title', async () => {
    const { notes, service } = setup();
    notes.create.resolves(buildNoteRecord());

    await service.create(userId, { title: 'Only a title', content: '' });
    await service.create(userId, { title: '', content: '<p>Only content</p>' });
    expect(notes.create).to.have.been.calledTwice;
  });

  it('create() rejects a note with no title and no visible content', async () => {
    const { notes, service } = setup();

    const err: unknown = await service
      .create(userId, { title: '', content: '<p> </p><script>x</script>' })
      .catch((e: unknown) => e);

    expect(err).to.be.instanceOf(BadRequestError);
    expect(err).to.include({ code: 'NOTE_EMPTY' });
    expect(notes.create).to.not.have.been.called;
  });

  it('update() re-sanitizes new content and keeps fields that were not sent', async () => {
    const { notes, service } = setup();
    notes.findByIdForUser.resolves(buildNoteRecord({ id: noteId }));
    const updated = buildNoteRecord({ id: noteId });
    notes.updateForUser.resolves(updated);

    expect(await service.update(userId, noteId, { content: '<p onclick="x()">New</p>' })).to.equal(
      updated,
    );
    expect(notes.updateForUser).to.have.been.calledOnceWithExactly(noteId, userId, {
      content: '<p>New</p>',
      contentText: 'New',
      checklist: [],
    });
  });

  it('update() can change only the title', async () => {
    const { notes, service } = setup();
    notes.findByIdForUser.resolves(buildNoteRecord({ id: noteId }));
    notes.updateForUser.resolves(buildNoteRecord({ id: noteId, title: 'Renamed' }));

    await service.update(userId, noteId, { title: 'Renamed' });
    expect(notes.updateForUser).to.have.been.calledOnceWithExactly(noteId, userId, {
      title: 'Renamed',
    });
  });

  it('update() rejects a change that would leave the note empty', async () => {
    const { notes, service } = setup();
    notes.findByIdForUser.resolves(buildNoteRecord({ title: '', contentText: 'Body' }));

    const err: unknown = await service
      .update(userId, noteId, { content: '<p></p>' })
      .catch((e: unknown) => e);

    expect(err).to.include({ code: 'NOTE_EMPTY' });
    expect(notes.updateForUser).to.not.have.been.called;
  });

  it('update() allows clearing the title when the note still has content', async () => {
    const { notes, service } = setup();
    notes.findByIdForUser.resolves(buildNoteRecord({ title: 'T', contentText: 'Body' }));
    notes.updateForUser.resolves(buildNoteRecord());

    await service.update(userId, noteId, { title: '' });
    expect(notes.updateForUser).to.have.been.calledOnce;
  });

  it('update() throws 404 if the note is missing, or vanishes before the write', async () => {
    const { notes, service } = setup();
    notes.findByIdForUser.resolves(null);
    expect(
      await service.update(userId, noteId, { title: 'x' }).catch((e: unknown) => e),
    ).to.include({ code: 'NOTE_NOT_FOUND' });

    notes.findByIdForUser.resolves(buildNoteRecord());
    notes.findByIdForUser.onSecondCall().resolves(null);
    notes.updateForUser.resolves(null);
    expect(
      await service.update(userId, noteId, { title: 'x' }).catch((e: unknown) => e),
    ).to.include({ code: 'NOTE_NOT_FOUND' });
  });

  it('update() refuses a note in the trash with 409 NOTE_IN_TRASH', async () => {
    const { notes, service } = setup();
    notes.findByIdForUser.resolves(buildNoteRecord({ trashedAt: new Date() }));

    const err = await failure(service.update(userId, noteId, { title: 'x' }));
    expect(err).to.be.instanceOf(ConflictError);
    expect(err).to.include({ code: 'NOTE_IN_TRASH', statusCode: 409 });
    expect(notes.updateForUser).to.not.have.been.called;
  });

  it('update() reports 409 when the note is trashed between the read and the write', async () => {
    const { notes, service } = setup();
    notes.findByIdForUser.onFirstCall().resolves(buildNoteRecord());
    notes.findByIdForUser.onSecondCall().resolves(buildNoteRecord({ trashedAt: new Date() }));
    notes.updateForUser.resolves(null);

    expect(await failure(service.update(userId, noteId, { title: 'x' }))).to.include({
      code: 'NOTE_IN_TRASH',
    });
  });

  describe('trash countdown', () => {
    beforeEach(() => {
      sinon.useFakeTimers(new Date('2027-01-31T12:00:00Z'));
    });

    it('get() and list() add daysUntilPurge to trashed notes only, rounded up', async () => {
      const { notes, service } = setup();
      const fresh = buildNoteRecord({ trashedAt: new Date('2027-01-31T11:00:00Z') });
      const old = buildNoteRecord({ trashedAt: new Date('2027-01-01T13:00:00Z') });
      const overdue = buildNoteRecord({ trashedAt: new Date('2026-12-01T00:00:00Z') });
      const active = buildNoteRecord();
      notes.findAllByUser.resolves({ items: [fresh, old, overdue, active], total: 4 });
      notes.findByIdForUser.resolves(fresh);

      const page = await service.list(userId, { page: 1, limit: 20, view: 'trash' });

      expect(page.items.map((note) => note.daysUntilPurge)).to.deep.equal([30, 1, 0, undefined]);
      expect(page.items[3]).to.equal(active);
      expect((await service.get(userId, noteId)).daysUntilPurge).to.equal(30);
    });
  });

  it('setPinned(true) pins and takes the note out of the archive; false only unpins', async () => {
    const { notes, service } = setup();
    const pinned = buildNoteRecord({ isPinned: true });
    notes.setStateForUser.resolves(pinned);

    expect(await service.setPinned(userId, noteId, true)).to.equal(pinned);
    expect(notes.setStateForUser).to.have.been.calledWithExactly(noteId, userId, {
      isPinned: true,
      isArchived: false,
    });

    await service.setPinned(userId, noteId, false);
    expect(notes.setStateForUser.secondCall).to.have.been.calledWithExactly(noteId, userId, {
      isPinned: false,
    });
  });

  it('archive() also unpins; unarchive() only unarchives', async () => {
    const { notes, service } = setup();
    notes.setStateForUser.resolves(buildNoteRecord());

    await service.archive(userId, noteId);
    await service.unarchive(userId, noteId);

    expect(notes.setStateForUser.firstCall.args[2]).to.deep.equal({
      isArchived: true,
      isPinned: false,
    });
    expect(notes.setStateForUser.secondCall.args[2]).to.deep.equal({ isArchived: false });
  });

  it('pin, archive and unarchive answer 404 for a missing note and 409 in the trash', async () => {
    const { notes, service } = setup();
    notes.setStateForUser.resolves(null);

    notes.findByIdForUser.resolves(null);
    expect(await failure(service.archive(userId, noteId))).to.include({
      code: 'NOTE_NOT_FOUND',
    });

    notes.findByIdForUser.resolves(buildNoteRecord({ trashedAt: new Date() }));
    for (const change of [
      service.setPinned(userId, noteId, true),
      service.archive(userId, noteId),
      service.unarchive(userId, noteId),
    ]) {
      expect(await failure(change)).to.include({ code: 'NOTE_IN_TRASH' });
    }
  });

  it('trash() stamps the time and unpins', async () => {
    const clock = sinon.useFakeTimers(new Date('2027-01-05T10:00:00Z'));
    const { notes, service } = setup();
    notes.setStateForUser.resolves(buildNoteRecord());

    await service.trash(userId, noteId);

    expect(notes.setStateForUser).to.have.been.calledOnceWithExactly(noteId, userId, {
      trashedAt: new Date(clock.now),
      isPinned: false,
    });
    expect(notes.findByIdForUser).to.not.have.been.called;
  });

  it('trash() of a note already in the trash succeeds without restarting the countdown', async () => {
    const { notes, service } = setup();
    notes.setStateForUser.resolves(null);
    notes.findByIdForUser.resolves(buildNoteRecord({ trashedAt: new Date() }));

    await service.trash(userId, noteId);

    notes.findByIdForUser.resolves(null);
    expect(await failure(service.trash(userId, noteId))).to.include({ code: 'NOTE_NOT_FOUND' });
  });

  it('restore() takes a note out of the trash; 409 if it isn’t there, 404 if missing', async () => {
    const { notes, service } = setup();
    const restored = buildNoteRecord();
    notes.restoreForUser.resolves(restored);
    expect(await service.restore(userId, noteId)).to.equal(restored);
    expect(notes.restoreForUser).to.have.been.calledOnceWithExactly(noteId, userId);

    notes.restoreForUser.resolves(null);
    notes.findByIdForUser.resolves(buildNoteRecord());
    expect(await failure(service.restore(userId, noteId))).to.include({
      code: 'NOTE_NOT_IN_TRASH',
      statusCode: 409,
    });
    notes.findByIdForUser.resolves(null);
    expect(await failure(service.restore(userId, noteId))).to.include({ code: 'NOTE_NOT_FOUND' });
  });

  it('deletePermanently() only deletes from the trash', async () => {
    const { notes, service } = setup();
    notes.deleteTrashedForUser.resolves({ count: 1, files: [] });
    await service.deletePermanently(userId, noteId);
    expect(notes.deleteTrashedForUser).to.have.been.calledOnceWithExactly(noteId, userId);

    notes.deleteTrashedForUser.resolves(null);
    notes.findByIdForUser.resolves(buildNoteRecord());
    expect(await failure(service.deletePermanently(userId, noteId))).to.include({
      code: 'NOTE_NOT_IN_TRASH',
    });
    notes.findByIdForUser.resolves(null);
    expect(await failure(service.deletePermanently(userId, noteId))).to.include({
      code: 'NOTE_NOT_FOUND',
    });
  });

  it('emptyTrash() returns how many notes were deleted', async () => {
    const { notes, service } = setup();
    notes.deleteAllTrashedByUser.resolves({ count: 3, files: [] });
    expect(await service.emptyTrash(userId)).to.equal(3);
    expect(notes.deleteAllTrashedByUser).to.have.been.calledOnceWithExactly(userId);
  });

  it('list() passes the view on with the query', async () => {
    const { notes, service } = setup();
    notes.findAllByUser.resolves({ items: [], total: 0 });
    const query = { page: 1, limit: 20, view: 'archived' as const };
    await service.list(userId, query);
    expect(notes.findAllByUser).to.have.been.calledOnceWithExactly(userId, query);
  });

  it('update() with only a colour changes it without counting as an edit', async () => {
    const { notes, service } = setup();
    const red = buildNoteRecord({ color: 'red' });
    notes.setStateForUser.resolves(red);

    expect(await service.update(userId, noteId, { color: 'red' })).to.equal(red);
    expect(notes.setStateForUser).to.have.been.calledOnceWithExactly(noteId, userId, {
      color: 'red',
    });
    expect(notes.updateForUser).to.not.have.been.called;
  });

  it('update() with a colour and content saves both as an edit', async () => {
    const { notes, service } = setup();
    notes.findByIdForUser.resolves(buildNoteRecord());
    notes.updateForUser.resolves(buildNoteRecord());

    await service.update(userId, noteId, { title: 'T', color: 'blue' });
    expect(notes.updateForUser).to.have.been.calledOnceWithExactly(noteId, userId, {
      title: 'T',
      color: 'blue',
    });
  });

  it('copy() creates a new note with the same content, colour, type, checklist and labels', async () => {
    const { notes, service } = setup();
    const source = buildNoteRecord({
      title: 'Plan',
      color: 'teal',
      type: 'checklist',
      checklist: [{ id: 'i1', text: 'step', isChecked: true, position: 2 }],
      labels: [{ id: 'l1', name: 'Work' }],
      isPinned: true,
      isArchived: true,
    });
    const copied = buildNoteRecord();
    notes.findByIdForUser.resolves(source);
    notes.create.resolves(copied);

    expect(await service.copy(userId, noteId)).to.equal(copied);
    expect(notes.create).to.have.been.calledOnceWithExactly(userId, {
      title: 'Plan (copy)',
      content: source.content,
      contentText: source.contentText,
      color: 'teal',
      type: 'checklist',
      checklist: [{ text: 'step', isChecked: true, position: 0 }],
      labels: ['l1'],
    });
  });

  describe('reminders', () => {
    const NOW = new Date('2027-01-05T08:00:00Z');
    const after = (ms: number): Date => new Date(NOW.getTime() + ms);
    const DAY = 86_400_000;

    beforeEach(() => {
      sinon.useFakeTimers({ now: NOW, toFake: ['Date'] });
    });

    it('setReminder() stores a time in the future', async () => {
      const { notes, service } = setup();
      const note = buildNoteRecord();
      notes.setReminderForUser.resolves(note);
      expect(await service.setReminder(userId, noteId, after(1))).to.equal(note);
      expect(notes.setReminderForUser).to.have.been.calledOnceWithExactly(noteId, userId, after(1));
    });

    it('setReminder() refuses now, the past, and more than ten years ahead', async () => {
      const { notes, service } = setup();
      for (const [time, code] of [
        [after(0), 'REMINDER_IN_PAST'],
        [after(-DAY), 'REMINDER_IN_PAST'],
        [after(3651 * DAY), 'REMINDER_TOO_FAR'],
      ] as const) {
        expect(await failure(service.setReminder(userId, noteId, time)))
          .to.be.instanceOf(BadRequestError)
          .and.include({ code });
      }
      expect(notes.setReminderForUser).not.to.have.been.called;
    });

    it('clearReminder() removes it; both explain a missing or trashed note', async () => {
      const { notes, service } = setup();
      notes.setReminderForUser.resolves(buildNoteRecord());
      await service.clearReminder(userId, noteId);
      expect(notes.setReminderForUser).to.have.been.calledOnceWithExactly(noteId, userId, null);

      notes.setReminderForUser.resolves(null);
      notes.findByIdForUser.resolves(null);
      expect(await failure(service.clearReminder(userId, noteId))).to.include({
        code: 'NOTE_NOT_FOUND',
      });
      notes.findByIdForUser.resolves(buildNoteRecord({ trashedAt: new Date() }));
      expect(await failure(service.setReminder(userId, noteId, after(DAY)))).to.include({
        code: 'NOTE_IN_TRASH',
      });
    });

    it('dueReminders() continues from the last check, at most a day back', async () => {
      const { notes, service } = setup();
      const due = [buildNoteRecord()];
      notes.findDueForUser.resolves(due);

      expect(await service.dueReminders(userId, after(-60_000))).to.deep.equal({
        notes: due,
        checkedAt: NOW,
      });
      expect(notes.findDueForUser).to.have.been.calledWithExactly(userId, after(-60_000), NOW);
      await service.dueReminders(userId, after(-7 * DAY));
      expect(notes.findDueForUser).to.have.been.calledWithExactly(userId, after(-DAY), NOW);
    });

    it('dueReminders() on a first check only gives the time', async () => {
      const { notes, service } = setup();
      expect(await service.dueReminders(userId)).to.deep.equal({ notes: [], checkedAt: NOW });
      expect(notes.findDueForUser).not.to.have.been.called;
    });
  });

  describe('checklists', () => {
    const items = (
      ...list: [string, boolean][]
    ): { id: string; text: string; isChecked: boolean; position: number }[] =>
      list.map(([text, isChecked], position) => ({ id: newId(), text, isChecked, position }));

    it('create() stores a checklist: blank items dropped, positions numbered, no HTML', async () => {
      const { notes, service } = setup();
      notes.create.resolves(buildNoteRecord());
      const keep = newId();

      await service.create(userId, {
        title: '',
        content: '<p>ignored</p>',
        type: 'checklist',
        checklist: [
          { id: keep, text: 'Milk', isChecked: true },
          { text: '   ', isChecked: false },
          { text: 'Eggs', isChecked: false },
        ],
      });

      expect(notes.create).to.have.been.calledOnceWithExactly(userId, {
        title: '',
        type: 'checklist',
        content: '',
        contentText: 'Milk\nEggs',
        checklist: [
          { id: keep, text: 'Milk', isChecked: true, position: 0 },
          { text: 'Eggs', isChecked: false, position: 1 },
        ],
      });
    });

    it('create() rejects an untitled checklist with only blank items', async () => {
      const { notes, service } = setup();
      const err = await failure(
        service.create(userId, {
          title: '',
          content: '',
          type: 'checklist',
          checklist: [{ text: ' ', isChecked: false }],
        }),
      );
      expect(err).to.be.instanceOf(BadRequestError).and.include({ code: 'NOTE_EMPTY' });
      expect(notes.create).not.to.have.been.called;
    });

    it('update() replaces the items of a checklist note', async () => {
      const { notes, service } = setup();
      notes.findByIdForUser.resolves(
        buildNoteRecord({ type: 'checklist', checklist: items(['Old', false]) }),
      );
      notes.updateForUser.resolves(buildNoteRecord());

      await service.update(userId, noteId, { checklist: [{ text: 'New', isChecked: true }] });

      expect(notes.updateForUser).to.have.been.calledOnceWithExactly(noteId, userId, {
        content: '',
        contentText: 'New',
        checklist: [{ text: 'New', isChecked: true, position: 0 }],
      });
    });

    it('update() to a checklist turns each line of the text into an item', async () => {
      const { notes, service } = setup();
      notes.findByIdForUser.resolves(
        buildNoteRecord({ content: '<p>a</p><p>b</p>', contentText: 'a\n\nb ' }),
      );
      notes.updateForUser.resolves(buildNoteRecord());

      await service.update(userId, noteId, { type: 'checklist' });

      expect(notes.updateForUser).to.have.been.calledOnceWithExactly(noteId, userId, {
        type: 'checklist',
        content: '',
        contentText: 'a\nb',
        checklist: [
          { text: 'a', isChecked: false, position: 0 },
          { text: 'b', isChecked: false, position: 1 },
        ],
      });
    });

    it('update() to text turns each item into a paragraph, escaping its text', async () => {
      const { notes, service } = setup();
      notes.findByIdForUser.resolves(
        buildNoteRecord({
          type: 'checklist',
          content: '',
          checklist: items(['Fish & <chips>', true], ['Tea', false]),
        }),
      );
      notes.updateForUser.resolves(buildNoteRecord());

      await service.update(userId, noteId, { type: 'text' });

      expect(notes.updateForUser).to.have.been.calledOnceWithExactly(noteId, userId, {
        type: 'text',
        content: '<p>Fish &amp; &lt;chips&gt;</p><p>Tea</p>',
        contentText: 'Fish & <chips>\nTea',
        checklist: [],
      });
    });

    it('update() with a new type and its new body uses the body sent', async () => {
      const { notes, service } = setup();
      notes.findByIdForUser.resolves(buildNoteRecord({ contentText: 'old text' }));
      notes.updateForUser.resolves(buildNoteRecord());

      await service.update(userId, noteId, {
        type: 'checklist',
        checklist: [{ text: 'fresh', isChecked: false }],
      });

      expect(notes.updateForUser.firstCall.args[2]).to.deep.include({
        contentText: 'fresh',
        checklist: [{ text: 'fresh', isChecked: false, position: 0 }],
      });
    });

    it('update() leaves the body alone when the field sent doesn’t match the type', async () => {
      const { notes, service } = setup();
      notes.findByIdForUser.resolves(buildNoteRecord({ title: 'T' }));
      notes.updateForUser.resolves(buildNoteRecord());

      await service.update(userId, noteId, { title: 'T2', checklist: [] });

      expect(notes.updateForUser).to.have.been.calledOnceWithExactly(noteId, userId, {
        title: 'T2',
      });
    });

    it('update() rejects emptying an untitled checklist', async () => {
      const { notes, service } = setup();
      notes.findByIdForUser.resolves(
        buildNoteRecord({ title: '', type: 'checklist', checklist: items(['x', false]) }),
      );
      const err = await failure(service.update(userId, noteId, { checklist: [] }));
      expect(err).to.be.instanceOf(BadRequestError).and.include({ code: 'NOTE_EMPTY' });
    });

    it('setChecklistItem() returns the updated note', async () => {
      const { notes, service } = setup();
      const note = buildNoteRecord();
      notes.setChecklistItemForUser.resolves(note);
      expect(await service.setChecklistItem(userId, noteId, 'item', true)).to.equal(note);
      expect(notes.setChecklistItemForUser).to.have.been.calledOnceWithExactly(
        noteId,
        userId,
        'item',
        true,
      );
    });

    it('setChecklistItem() explains a miss: no note, a trashed note, or no such item', async () => {
      const { notes, service } = setup();
      notes.setChecklistItemForUser.resolves(null);

      notes.findByIdForUser.resolves(null);
      expect(await failure(service.setChecklistItem(userId, noteId, 'i', true)))
        .to.be.instanceOf(NotFoundError)
        .and.include({ code: 'NOTE_NOT_FOUND' });

      notes.findByIdForUser.resolves(buildNoteRecord({ trashedAt: new Date() }));
      expect(await failure(service.setChecklistItem(userId, noteId, 'i', true)))
        .to.be.instanceOf(ConflictError)
        .and.include({ code: 'NOTE_IN_TRASH' });

      notes.findByIdForUser.resolves(buildNoteRecord());
      expect(await failure(service.setChecklistItem(userId, noteId, 'i', true)))
        .to.be.instanceOf(NotFoundError)
        .and.include({ code: 'CHECKLIST_ITEM_NOT_FOUND' });
    });
  });

  it('setLabels() checks the labels, then replaces the note’s labels', async () => {
    const { notes, labels, service } = setup();
    const note = buildNoteRecord({ labels: [{ id: 'l1', name: 'Work' }] });
    labels.countOwnedByUser.resolves(1);
    notes.setLabelsForUser.resolves(note);

    expect(await service.setLabels(userId, noteId, ['l1'])).to.equal(note);
    expect(notes.setLabelsForUser).to.have.been.calledOnceWithExactly(noteId, userId, ['l1']);
  });

  it('setLabels() with no labels clears them without asking about labels', async () => {
    const { notes, labels, service } = setup();
    notes.setLabelsForUser.resolves(buildNoteRecord());

    await service.setLabels(userId, noteId, []);

    expect(labels.countOwnedByUser).to.not.have.been.called;
    expect(notes.setLabelsForUser).to.have.been.calledOnceWithExactly(noteId, userId, []);
  });

  it('setLabels() answers 404 for another user’s label, a missing note, and 409 in the trash', async () => {
    const { notes, labels, service } = setup();
    labels.countOwnedByUser.resolves(0);
    expect(await failure(service.setLabels(userId, noteId, [newId()]))).to.include({
      code: 'LABEL_NOT_FOUND',
    });
    expect(notes.setLabelsForUser).to.not.have.been.called;

    labels.countOwnedByUser.resolves(1);
    notes.setLabelsForUser.resolves(null);
    notes.findByIdForUser.resolves(null);
    expect(await failure(service.setLabels(userId, noteId, [newId()]))).to.include({
      code: 'NOTE_NOT_FOUND',
    });

    notes.findByIdForUser.resolves(buildNoteRecord({ trashedAt: new Date() }));
    expect(await failure(service.setLabels(userId, noteId, [newId()]))).to.include({
      code: 'NOTE_IN_TRASH',
    });
  });

  it('copy() answers 404 for a missing note and 409 for one in the trash', async () => {
    const { notes, service } = setup();
    notes.findByIdForUser.resolves(null);
    expect(await failure(service.copy(userId, noteId))).to.include({ code: 'NOTE_NOT_FOUND' });

    notes.findByIdForUser.resolves(buildNoteRecord({ trashedAt: new Date() }));
    expect(await failure(service.copy(userId, noteId))).to.include({ code: 'NOTE_IN_TRASH' });
    expect(notes.create).to.not.have.been.called;
  });

  it('copyTitle() adds " (copy)" within the title limit; untitled stays untitled', () => {
    expect(copyTitle('Plan')).to.equal('Plan (copy)');
    expect(copyTitle('')).to.equal('');
    const long = copyTitle('x'.repeat(255));
    expect(long).to.have.length(255);
    expect(long.endsWith(' (copy)')).to.equal(true);
  });

  it('reorder() saves the positions, or answers 404 if any note is not the user’s', async () => {
    const { notes, service } = setup();
    const items = [{ id: noteId, position: 1 }];
    notes.reorderForUser.resolves(true);
    await service.reorder(userId, items);
    expect(notes.reorderForUser).to.have.been.calledOnceWithExactly(userId, items);

    notes.reorderForUser.resolves(false);
    expect(await failure(service.reorder(userId, items))).to.include({
      code: 'NOTE_NOT_FOUND',
      statusCode: 404,
    });
  });
});
