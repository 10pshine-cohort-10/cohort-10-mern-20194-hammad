import { expect } from 'chai';
import sinon from 'sinon';
import { createNoteService } from '../../../src/services/note.service';
import { BadRequestError, NotFoundError } from '../../../src/utils/AppError';
import { buildNoteRecord, newId } from '../../helpers/factories';

function setup(): {
  notes: Record<
    'findAllByUser' | 'findByIdForUser' | 'create' | 'updateForUser' | 'deleteForUser',
    sinon.SinonStub
  >;
  service: ReturnType<typeof createNoteService>;
} {
  const notes = {
    findAllByUser: sinon.stub(),
    findByIdForUser: sinon.stub(),
    create: sinon.stub(),
    updateForUser: sinon.stub(),
    deleteForUser: sinon.stub(),
    deleteAllByUser: sinon.stub(),
    getStatsForUser: sinon.stub(),
  };
  return { notes, service: createNoteService({ notes }) };
}

describe('note service', () => {
  const userId = newId();
  const noteId = newId();

  it('list() returns a page with the total', async () => {
    const { notes, service } = setup();
    const items = [buildNoteRecord()];
    notes.findAllByUser.resolves({ items, total: 41 });

    const query = { page: 2, limit: 20, q: 'milk', sort: 'title' as const };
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
      content: '<p>Safe x</p>',
      contentText: 'Safe x',
    });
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
    notes.updateForUser.resolves(null);
    expect(
      await service.update(userId, noteId, { title: 'x' }).catch((e: unknown) => e),
    ).to.include({ code: 'NOTE_NOT_FOUND' });
  });

  it('delete() deletes the user’s note, or throws 404', async () => {
    const { notes, service } = setup();
    notes.deleteForUser.resolves(true);
    await service.delete(userId, noteId);
    expect(notes.deleteForUser).to.have.been.calledOnceWithExactly(noteId, userId);

    notes.deleteForUser.resolves(false);
    expect(await service.delete(userId, noteId).catch((e: unknown) => e)).to.include({
      code: 'NOTE_NOT_FOUND',
    });
  });
});
