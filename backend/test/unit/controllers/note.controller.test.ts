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
  noteService: Record<'list' | 'get' | 'create' | 'update' | 'delete', sinon.SinonStub>;
} {
  const noteService = {
    list: sinon.stub(),
    get: sinon.stub(),
    create: sinon.stub(),
    update: sinon.stub(),
    delete: sinon.stub(),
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

  it('remove: answers data null and logs note.deleted', async () => {
    const { controller, noteService } = setup();
    noteService.delete.resolves();

    const { req, res } = await run(controller.remove, {
      method: 'DELETE',
      params: { id: note.id },
    });

    expect(noteService.delete).to.have.been.calledOnceWithExactly(user.id, note.id);
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: null });
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, noteId: note.id, action: 'delete' },
      'note.deleted',
    );
  });

  it('passes service errors to next() without logging success', async () => {
    const { controller, noteService } = setup();
    const err = new NotFoundError('Note not found', 'NOTE_NOT_FOUND');
    noteService.delete.rejects(err);

    const { req, res, next } = await run(controller.remove, { params: { id: note.id } });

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
});
