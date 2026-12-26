import { expect } from 'chai';
import request, { type Response } from 'supertest';
import { createApp } from '../../src/app';
import type { StoredFile } from '../../src/config/cloudinary';
import { createContainer } from '../../src/container';
import { Note } from '../../src/models/note.model';
import { createNoteRepository } from '../../src/repositories/note.repository';
import type { ApiErrorBody, ApiSuccess } from '../../src/types/api';
import type { NoteRecord } from '../../src/types/note';
import type { PublicUser } from '../../src/types/user';
import { AppError } from '../../src/utils/AppError';
import { buildRegisterInput, newId } from '../helpers/factories';
import { fakeStorage, SAMPLES } from '../helpers/files';
import { useMemoryDb } from '../helpers/memoryDb';

type Agent = ReturnType<typeof request.agent>;

const noteOf = (res: Response): NoteRecord =>
  (res.body as ApiSuccess<{ note: NoteRecord }>).data.note;
const userOf = (res: Response): PublicUser =>
  (res.body as ApiSuccess<{ user: PublicUser }>).data.user;
const codeOf = (res: Response): string => (res.body as ApiErrorBody).error.code;

describe('Attachments and profile pictures (integration)', () => {
  let files: ReturnType<typeof fakeStorage>;
  let agent: Agent;
  let password: string;

  useMemoryDb();

  beforeEach(async () => {
    files = fakeStorage();
    agent = request.agent(createApp(createContainer({ files })));
    const input = buildRegisterInput();
    ({ password } = input);
    await agent.post('/api/auth/register').send(input).expect(201);
  });

  const newNote = async (): Promise<string> =>
    noteOf(await agent.post('/api/notes').send({ title: 'Trip' }).expect(201)).id;

  const attach = (noteId: string, content: Buffer, filename = 'a.png'): request.Test =>
    agent.post(`/api/notes/${noteId}/attachments`).attach('file', content, filename);

  const uploadedId = (call = 0): string =>
    (files.upload.getCall(call).args[1] as StoredFile).publicId;

  it('attaches pictures and documents to a note', async () => {
    const id = await newNote();
    const first = noteOf(await attach(id, SAMPLES.png, 'تصویر.png').expect(201)).attachments[0];
    expect(first).to.deep.include({
      kind: 'image',
      originalName: 'تصویر.png',
      mimeType: 'image/png',
      sizeBytes: SAMPLES.png.length,
      url: `https://files.test/${uploadedId()}`,
    });
    expect(first).to.not.have.property('publicId');
    expect(uploadedId()).to.match(/^inkwell\/[a-f\d]{24}\/[a-f\d-]{36}$/);

    await attach(id, SAMPLES.pdf, 'tickets.pdf').expect(201);
    expect(uploadedId(1)).to.match(/\.pdf$/);
    const saved = noteOf(await agent.get(`/api/notes/${id}`));
    expect(saved.attachments.map((file) => file.kind)).to.deep.equal(['image', 'file']);
    expect(files.remove).to.not.have.been.called;
  });

  it('refuses a missing, wrong or oversized file, and uploads nothing', async () => {
    const id = await newNote();
    const url = `/api/notes/${id}/attachments`;
    expect(codeOf(await agent.post(url).expect(400))).to.equal('FILE_REQUIRED');
    expect(codeOf(await attach(id, SAMPLES.png, 'a.svg').expect(400))).to.equal(
      'INVALID_FILE_TYPE',
    );
    expect(codeOf(await attach(id, SAMPLES.pdf, 'a.png').expect(400))).to.equal(
      'INVALID_FILE_TYPE',
    );
    const picture = Buffer.concat([SAMPLES.png, Buffer.alloc(5 * 1024 * 1024)]);
    expect(codeOf(await attach(id, picture).expect(413))).to.equal('FILE_TOO_LARGE');
    const document = Buffer.concat([SAMPLES.pdf, Buffer.alloc(10 * 1024 * 1024)]);
    expect(codeOf(await attach(id, document, 'a.pdf').expect(413))).to.equal('FILE_TOO_LARGE');
    expect(files.upload).to.not.have.been.called;
  });

  it('keeps at most five on a note, also when they arrive together', async () => {
    const id = await newNote();
    const results = await Promise.all(
      Array.from({ length: 7 }, () => attach(id, SAMPLES.png).then((res) => res.status)),
    );
    expect(results.filter((status) => status === 201)).to.have.length(5);
    expect(results.filter((status) => status === 409)).to.have.length(2);
    expect(noteOf(await agent.get(`/api/notes/${id}`)).attachments).to.have.length(5);
    expect(codeOf(await attach(id, SAMPLES.png).expect(409))).to.equal('ATTACHMENT_LIMIT_REACHED');
    // Whatever was uploaded for nothing is removed again.
    expect(files.upload.callCount - files.remove.callCount).to.equal(5);
  });

  it('works only on your own notes outside the trash', async () => {
    const id = await newNote();
    const attachment = noteOf(await attach(id, SAMPLES.png)).attachments[0]?.id;
    const url = `/api/notes/${id}/attachments/${attachment}`;

    const other = request.agent(createApp(createContainer({ files })));
    await other.post('/api/auth/register').send(buildRegisterInput()).expect(201);
    const theirs = await other
      .post(`/api/notes/${id}/attachments`)
      .attach('file', SAMPLES.png, 'a.png');
    expect(codeOf(theirs)).to.equal('NOTE_NOT_FOUND');
    expect(codeOf(await other.delete(url).expect(404))).to.equal('NOTE_NOT_FOUND');

    await agent.delete(`/api/notes/${id}`).expect(200);
    expect(codeOf(await attach(id, SAMPLES.png).expect(409))).to.equal('NOTE_IN_TRASH');
    expect(codeOf(await agent.delete(url).expect(409))).to.equal('NOTE_IN_TRASH');
    expect(files.upload).to.have.been.calledOnce;
    expect(files.remove).to.not.have.been.called;
  });

  it('removes the upload when the note is deleted meanwhile', async () => {
    const id = await newNote();
    files.upload.callsFake(async () => {
      await Note.deleteMany({});
      return { url: 'https://files.test/x' };
    });
    expect(codeOf(await attach(id, SAMPLES.png).expect(404))).to.equal('NOTE_NOT_FOUND');
    expect(files.remove).to.have.been.calledOnceWithExactly([
      { publicId: uploadedId(), kind: 'image' },
    ]);
  });

  it('removes one attachment and its file', async () => {
    const id = await newNote();
    await attach(id, SAMPLES.png);
    const [first, second] = noteOf(await attach(id, SAMPLES.txt, 'list.txt')).attachments;
    const res = await agent.delete(`/api/notes/${id}/attachments/${first?.id}`).expect(200);
    expect(noteOf(res).attachments.map((file) => file.id)).to.deep.equal([second?.id]);
    expect(files.remove).to.have.been.calledOnceWithExactly([
      { publicId: uploadedId(), kind: 'image' },
    ]);

    const again = await agent.delete(`/api/notes/${id}/attachments/${first?.id}`).expect(404);
    expect(codeOf(again)).to.equal('ATTACHMENT_NOT_FOUND');
    await agent.delete(`/api/notes/${newId()}/attachments/${newId()}`).expect(404);
  });

  it('deleting notes for good deletes their files, moving them to the trash does not', async () => {
    const [one, two, three] = [await newNote(), await newNote(), await newNote()];
    for (const id of [one, two, three]) await attach(id, SAMPLES.png);
    const removed = (): string[] =>
      files.remove
        .getCalls()
        .flatMap((call) => (call.args[0] as StoredFile[]).map((file) => file.publicId));

    for (const id of [one, two, three]) await agent.delete(`/api/notes/${id}`).expect(200);
    expect(removed()).to.deep.equal([]);
    await agent.delete(`/api/notes/${one}/permanent`).expect(200);
    expect(removed()).to.deep.equal([uploadedId(0)]);
    await agent.patch(`/api/notes/${three}/restore`).expect(200);
    await agent.delete('/api/notes/trash').expect(200);
    expect(removed()).to.deep.equal([uploadedId(0), uploadedId(1)]);

    // The nightly purge.
    await agent.delete(`/api/notes/${three}`).expect(200);
    const purged = await createNoteRepository(Note).deleteTrashedBefore(
      new Date(Date.now() + 1000),
    );
    expect(purged).to.deep.equal({ count: 1, files: [{ publicId: uploadedId(2), kind: 'image' }] });
  });

  it('a copy has no attachments', async () => {
    const id = await newNote();
    await attach(id, SAMPLES.png);
    const copy = noteOf(await agent.post(`/api/notes/${id}/copy`).expect(201));
    expect(copy.attachments).to.deep.equal([]);
  });

  it('sets, replaces and removes the profile picture', async () => {
    const avatar = (content: Buffer, name: string): request.Test =>
      agent.post('/api/users/me/avatar').attach('file', content, name);
    const user = userOf(await avatar(SAMPLES.jpg, 'me.jpg').expect(200));
    const stored = { publicId: `inkwell/${user.id}/avatar`, kind: 'image' };
    expect(user.avatarUrl).to.equal(`https://files.test/${stored.publicId}`);
    expect(files.upload.firstCall.args.slice(1)).to.deep.equal([stored, { square: 400 }]);
    expect(codeOf(await avatar(SAMPLES.pdf, 'me.pdf').expect(400))).to.equal('INVALID_FILE_TYPE');

    expect(userOf(await agent.get('/api/auth/me')).avatarUrl).to.equal(user.avatarUrl);
    expect(userOf(await agent.delete('/api/users/me/avatar').expect(200)).avatarUrl).to.equal(null);
    expect(files.remove).to.have.been.calledOnceWithExactly([stored]);
  });

  it('deleting the account deletes all its files', async () => {
    await attach(await newNote(), SAMPLES.png);
    await agent.post('/api/users/me/avatar').attach('file', SAMPLES.png, 'me.png').expect(200);
    await agent.delete('/api/users/me').send({ password }).expect(200);
    const removed = files.remove.getCalls().flatMap((call) => call.args[0] as StoredFile[]);
    expect(removed.map((file) => file.publicId)).to.have.members([uploadedId(0), uploadedId(1)]);
  });

  it('passes on a failing file store, and saves nothing', async () => {
    const id = await newNote();
    files.upload.rejects(new AppError('No', 503, 'UPLOADS_UNAVAILABLE'));
    expect(codeOf(await attach(id, SAMPLES.png).expect(503))).to.equal('UPLOADS_UNAVAILABLE');
    expect(noteOf(await agent.get(`/api/notes/${id}`)).attachments).to.deep.equal([]);
  });
});
