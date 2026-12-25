import { expect } from 'chai';
import type { RequestHandler } from 'express';
import sinon from 'sinon';
import { createNoteController } from '../../../src/controllers/note.controller';
import { AppError, NotFoundError } from '../../../src/utils/AppError';
import { buildNoteRecord, newId } from '../../helpers/factories';
import {
  mockNext,
  mockRequest,
  mockResponse,
  type MockRequestOptions,
} from '../../helpers/mockReqRes';

function setup(): {
  controller: ReturnType<typeof createNoteController>;
  noteService: Record<
    | 'list'
    | 'get'
    | 'create'
    | 'update'
    | 'copy'
    | 'reorder'
    | 'setLabels'
    | 'setChecklistItem'
    | 'setReminder'
    | 'clearReminder'
    | 'dueReminders'
    | 'setPinned'
    | 'archive'
    | 'unarchive'
    | 'trash'
    | 'restore'
    | 'deletePermanently'
    | 'emptyTrash',
    sinon.SinonStub
  >;
} {
  const noteService = {
    list: sinon.stub(),
    get: sinon.stub(),
    create: sinon.stub(),
    update: sinon.stub(),
    copy: sinon.stub(),
    reorder: sinon.stub(),
    setLabels: sinon.stub(),
    setChecklistItem: sinon.stub(),
    setReminder: sinon.stub(),
    clearReminder: sinon.stub(),
    dueReminders: sinon.stub(),
    setPinned: sinon.stub(),
    archive: sinon.stub(),
    unarchive: sinon.stub(),
    trash: sinon.stub(),
    restore: sinon.stub(),
    deletePermanently: sinon.stub(),
    emptyTrash: sinon.stub(),
  };
  return { controller: createNoteController({ noteService }), noteService };
}

/** Lets an asyncHandler-wrapped handler settle. */
const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

const user = { id: newId(), name: 'Ada', email: 'ada@example.com' };

/** Runs a handler with a mock request and returns what it did. */
async function run(
  handler: (...args: never[]) => unknown,
  options: MockRequestOptions,
): Promise<{
  req: ReturnType<typeof mockRequest>;
  res: ReturnType<typeof mockResponse>;
  next: ReturnType<typeof mockNext>;
}> {
  const req = mockRequest({ user, ...options });
  const res = mockResponse();
  const next = mockNext();
  (handler as unknown as RequestHandler)(req, res, next);
  await flush();
  return { req, res, next };
}

describe('note controller', () => {
  const note = buildNoteRecord();

  it('list: answers the page for the logged-in user', async () => {
    const { controller, noteService } = setup();
    const page = { items: [note], page: 1, limit: 20, total: 1 };
    noteService.list.resolves(page);

    const { res } = await run(controller.list, { query: { page: 1, limit: 20 } });

    expect(noteService.list).to.have.been.calledOnceWithExactly(user.id, { page: 1, limit: 20 });
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: page });
  });

  it('get: answers the note', async () => {
    const { controller, noteService } = setup();
    noteService.get.resolves(note);

    const { res } = await run(controller.get, { params: { id: note.id } });

    expect(noteService.get).to.have.been.calledOnceWithExactly(user.id, note.id);
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: { note } });
  });

  it('create: 201 with the note and logs note.created without the content', async () => {
    const { controller, noteService } = setup();
    noteService.create.resolves(note);
    const body = { title: 'Secret plans', content: '<p>private</p>' };

    const { req, res } = await run(controller.create, { method: 'POST', body });

    expect(noteService.create).to.have.been.calledOnceWithExactly(user.id, body);
    expect(res.status).to.have.been.calledOnceWithExactly(201);
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: { note } });
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, noteId: note.id, action: 'create' },
      'note.created',
    );
  });

  it('update: answers the note and logs note.updated', async () => {
    const { controller, noteService } = setup();
    noteService.update.resolves(note);

    const { req, res } = await run(controller.update, {
      method: 'PATCH',
      params: { id: note.id },
      body: { title: 'New' },
    });

    expect(noteService.update).to.have.been.calledOnceWithExactly(user.id, note.id, {
      title: 'New',
    });
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: { note } });
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, noteId: note.id, action: 'update' },
      'note.updated',
    );
  });

  it('trash: answers data null and logs note.trashed', async () => {
    const { controller, noteService } = setup();
    noteService.trash.resolves();

    const { req, res } = await run(controller.trash, {
      method: 'DELETE',
      params: { id: note.id },
    });

    expect(noteService.trash).to.have.been.calledOnceWithExactly(user.id, note.id);
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: null });
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, noteId: note.id, action: 'trash' },
      'note.trashed',
    );
  });

  it('pin: sets the wanted state and logs note.pinned or note.unpinned', async () => {
    const { controller, noteService } = setup();
    const pinned = buildNoteRecord({ isPinned: true });
    noteService.setPinned.resolves(pinned);

    const first = await run(controller.pin, {
      params: { id: pinned.id },
      body: { isPinned: true },
    });
    expect(noteService.setPinned).to.have.been.calledOnceWithExactly(user.id, pinned.id, true);
    expect(first.res.json).to.have.been.calledOnceWithExactly({
      success: true,
      data: { note: pinned },
    });
    expect(first.req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, noteId: pinned.id, action: 'pin' },
      'note.pinned',
    );

    noteService.setPinned.resolves(note);
    const second = await run(controller.pin, {
      params: { id: note.id },
      body: { isPinned: false },
    });
    expect(second.req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, noteId: note.id, action: 'unpin' },
      'note.unpinned',
    );
  });

  for (const [handler, method, action, event] of [
    ['archive', 'archive', 'archive', 'note.archived'],
    ['unarchive', 'unarchive', 'unarchive', 'note.unarchived'],
    ['restore', 'restore', 'restore', 'note.restored'],
  ] as const) {
    it(`${handler}: answers the note and logs ${event}`, async () => {
      const { controller, noteService } = setup();
      noteService[method].resolves(note);

      const { req, res } = await run(controller[handler], { params: { id: note.id } });

      expect(noteService[method]).to.have.been.calledOnceWithExactly(user.id, note.id);
      expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: { note } });
      expect(req.log.info).to.have.been.calledOnceWithExactly(
        { userId: user.id, noteId: note.id, action },
        event,
      );
    });
  }

  it('deletePermanently: answers data null and logs note.deleted', async () => {
    const { controller, noteService } = setup();
    noteService.deletePermanently.resolves();

    const { req, res } = await run(controller.deletePermanently, { params: { id: note.id } });

    expect(noteService.deletePermanently).to.have.been.calledOnceWithExactly(user.id, note.id);
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: null });
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, noteId: note.id, action: 'delete' },
      'note.deleted',
    );
  });

  it('emptyTrash: answers and logs how many notes were deleted', async () => {
    const { controller, noteService } = setup();
    noteService.emptyTrash.resolves(4);

    const { req, res } = await run(controller.emptyTrash, { method: 'DELETE' });

    expect(noteService.emptyTrash).to.have.been.calledOnceWithExactly(user.id);
    expect(res.json).to.have.been.calledOnceWithExactly({
      success: true,
      data: { deletedCount: 4 },
    });
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, deletedCount: 4, action: 'empty-trash' },
      'trash.emptied',
    );
  });

  it('passes service errors to next() without logging success', async () => {
    const { controller, noteService } = setup();
    const err = new NotFoundError('Note not found', 'NOTE_NOT_FOUND');
    noteService.trash.rejects(err);

    const { req, res, next } = await run(controller.trash, { params: { id: note.id } });

    expect(next).to.have.been.calledOnceWithExactly(err);
    expect(res.json).to.not.have.been.called;
    expect(req.log.info).to.not.have.been.called;
  });

  it('fails with a 500 if requireAuth did not run', async () => {
    const { controller } = setup();
    const { next } = await run(controller.list, { user: undefined });

    const err: unknown = next.firstCall.args[0];
    expect(err).to.be.instanceOf(AppError);
    expect(err).to.include({ statusCode: 500 });
  });

  it('copy: 201 with the new note and logs note.copied with both ids', async () => {
    const { controller, noteService } = setup();
    const copied = buildNoteRecord();
    noteService.copy.resolves(copied);

    const { req, res } = await run(controller.copy, { method: 'POST', params: { id: note.id } });

    expect(noteService.copy).to.have.been.calledOnceWithExactly(user.id, note.id);
    expect(res.status).to.have.been.calledOnceWithExactly(201);
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: { note: copied } });
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, noteId: copied.id, sourceNoteId: note.id, action: 'copy' },
      'note.copied',
    );
  });

  it('setLabels: answers the note and logs how many labels it has, not their names', async () => {
    const { controller, noteService } = setup();
    const labelled = buildNoteRecord({ labels: [{ id: newId(), name: 'Secret project' }] });
    noteService.setLabels.resolves(labelled);
    const labelIds = [labelled.labels[0]!.id];

    const { req, res } = await run(controller.setLabels, {
      method: 'PUT',
      params: { id: labelled.id },
      body: { labelIds },
    });

    expect(noteService.setLabels).to.have.been.calledOnceWithExactly(
      user.id,
      labelled.id,
      labelIds,
    );
    expect(res.json).to.have.been.calledOnceWithExactly({
      success: true,
      data: { note: labelled },
    });
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, noteId: labelled.id, count: 1, action: 'set_labels' },
      'note.labels_set',
    );
  });

  it('setChecklistItem: answers the note and logs the item id, not its text', async () => {
    const { controller, noteService } = setup();
    const note = buildNoteRecord({ type: 'checklist' });
    const itemId = newId();
    noteService.setChecklistItem.resolves(note);

    for (const isChecked of [true, false]) {
      const { req, res } = await run(controller.setChecklistItem, {
        method: 'PATCH',
        params: { id: note.id, itemId },
        body: { isChecked },
      });
      expect(noteService.setChecklistItem).to.have.been.calledWithExactly(
        user.id,
        note.id,
        itemId,
        isChecked,
      );
      expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: { note } });
      expect(req.log.info).to.have.been.calledOnceWithExactly(
        { userId: user.id, noteId: note.id, itemId, action: isChecked ? 'check' : 'uncheck' },
        'note.checklist_item_set',
      );
    }
  });

  it('setReminder and clearReminder: answer the note and log ids only', async () => {
    const { controller, noteService } = setup();
    const note = buildNoteRecord();
    const reminderAt = new Date('2027-01-05T08:00:00Z');
    noteService.setReminder.resolves(note);
    noteService.clearReminder.resolves(note);

    const set = await run(controller.setReminder, {
      params: { id: note.id },
      body: { reminderAt },
    });
    expect(noteService.setReminder).to.have.been.calledOnceWithExactly(
      user.id,
      note.id,
      reminderAt,
    );
    expect(set.res.json).to.have.been.calledOnceWithExactly({ success: true, data: { note } });
    expect(set.req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, noteId: note.id, action: 'set_reminder' },
      'note.reminder_set',
    );

    const cleared = await run(controller.clearReminder, { params: { id: note.id } });
    expect(noteService.clearReminder).to.have.been.calledOnceWithExactly(user.id, note.id);
    expect(cleared.req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, noteId: note.id, action: 'clear_reminder' },
      'note.reminder_cleared',
    );
  });

  it('dueReminders: answers what is due, without logging the poll', async () => {
    const { controller, noteService } = setup();
    const data = { notes: [buildNoteRecord()], checkedAt: new Date() };
    noteService.dueReminders.resolves(data);
    const since = new Date();

    const { req, res } = await run(controller.dueReminders, {
      query: { since },
    });

    expect(noteService.dueReminders).to.have.been.calledOnceWithExactly(user.id, since);
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data });
    expect(req.log.info).to.not.have.been.called;
  });

  it('reorder: answers data null and logs how many notes moved', async () => {
    const { controller, noteService } = setup();
    noteService.reorder.resolves();
    const body = [
      { id: newId(), position: 0 },
      { id: newId(), position: 1 },
    ];

    const { req, res } = await run(controller.reorder, { method: 'PATCH', body });

    expect(noteService.reorder).to.have.been.calledOnceWithExactly(user.id, body);
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: null });
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, count: 2, action: 'reorder' },
      'notes.reordered',
    );
  });
});
