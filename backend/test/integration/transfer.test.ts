import { expect } from 'chai';
import request from 'supertest';
import { createApp } from '../../src/app';
import type { ApiErrorBody, ApiSuccess } from '../../src/types/api';
import type { LabelRecord } from '../../src/types/label';
import type { NoteRecord, Page } from '../../src/types/note';
import type { ImportResult } from '../../src/types/transfer';
import { buildRegisterInput, newId } from '../helpers/factories';
import { useMemoryDb } from '../helpers/memoryDb';

type Agent = ReturnType<typeof request.agent>;

describe('Export and import API (integration)', () => {
  const app = createApp();

  useMemoryDb();

  async function loggedInAgent(): Promise<Agent> {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(buildRegisterInput()).expect(201);
    return agent;
  }

  async function createNote(agent: Agent, body: object): Promise<NoteRecord> {
    const res = await agent.post('/api/notes').send(body).expect(201);
    return (res.body as ApiSuccess<{ note: NoteRecord }>).data.note;
  }

  async function listNotes(agent: Agent, view = 'active'): Promise<NoteRecord[]> {
    const res = await agent.get('/api/notes').query({ view }).expect(200);
    return (res.body as ApiSuccess<Page<NoteRecord>>).data.items;
  }

  const importFile = (agent: Agent, content: string | Buffer, name = 'notes.json'): request.Test =>
    agent.post('/api/notes/import').attach('file', Buffer.from(content), name);

  const resultOf = (res: request.Response): ImportResult =>
    (res.body as ApiSuccess<ImportResult>).data;
  const errorOf = (res: request.Response): ApiErrorBody['error'] =>
    (res.body as ApiErrorBody).error;

  it('requires a session', async () => {
    await request(app).get('/api/notes/export').expect(401);
    await request(app).get(`/api/notes/${newId()}/export?format=txt`).expect(401);
    await request(app).post('/api/notes/import').expect(401);
  });

  it('downloads one note as text, Markdown or JSON, only for its owner', async () => {
    const alice = await loggedInAgent();
    const bob = await loggedInAgent();
    const note = await createNote(alice, { title: 'میرا plan', content: '<p>Go <em>now</em></p>' });
    const url = `/api/notes/${note.id}/export`;

    const txt = await alice.get(url).query({ format: 'txt' }).expect(200);
    expect(txt.headers['content-type']).to.match(/^text\/plain; charset=utf-8/i);
    expect(txt.headers['content-disposition'])
      .to.match(/^attachment; /)
      .and.include(`filename*=UTF-8''${encodeURIComponent('میرا-plan.txt')}`);
    expect(txt.text).to.equal('میرا plan\n\nGo now\n');

    const md = await alice.get(url).query({ format: 'md' }).expect(200);
    expect(md.headers['content-type']).to.match(/^text\/markdown; charset=utf-8/i);
    const json = await alice.get(url).query({ format: 'json' }).expect(200);
    expect(json.body).to.have.nested.property('notes[0].title', 'میرا plan');

    expect(errorOf(await bob.get(url).query({ format: 'txt' }).expect(404)).code).to.equal(
      'NOTE_NOT_FOUND',
    );
    await alice.get(url).query({ format: 'pdf' }).expect(400);
    await alice.get(url).expect(400);
  });

  it('moves all notes to another account: content, state, labels and order', async () => {
    const alice = await loggedInAgent();
    const bob = await loggedInAgent();
    const label = await alice.post('/api/labels').send({ name: 'Trip' }).expect(201);
    const labelId = (label.body as ApiSuccess<{ label: LabelRecord }>).data.label.id;
    const plan = await createNote(alice, {
      title: 'Plan',
      content: '<p>Hunza</p>',
      labelIds: [labelId],
    });
    await alice.patch(`/api/notes/${plan.id}`).send({ color: 'teal' }).expect(200);
    await createNote(alice, {
      title: 'Pack',
      type: 'checklist',
      checklist: [{ text: 'Tent', isChecked: true }],
    });
    const old = await createNote(alice, { title: 'Old' });
    await alice.patch(`/api/notes/${old.id}/archive`).expect(200);
    const gone = await createNote(alice, { title: 'Gone' });
    await alice.delete(`/api/notes/${gone.id}`).expect(200);

    const file = await alice.get('/api/notes/export').expect(200);
    expect(file.headers['content-disposition']).to.match(/inkwell-notes-\d{4}-\d\d-\d\d\.json/);
    expect(file.text).to.not.include('Gone').and.not.include(plan.id);

    await bob.post('/api/labels').send({ name: 'trip' }).expect(201);
    await createNote(bob, { title: 'Mine' });
    const res = await importFile(bob, file.text).expect(200);
    expect(resultOf(res)).to.deep.equal({ imported: 3, skipped: 0, errors: [] });

    const notes = await listNotes(bob);
    expect(notes.map((note) => note.title)).to.deep.equal(['Pack', 'Plan', 'Mine']);
    expect(notes[0]?.checklist[0]).to.include({ text: 'Tent', isChecked: true });
    expect(notes[1]).to.include({ content: '<p>Hunza</p>', contentText: 'Hunza', color: 'teal' });
    // Bob's own label was used, not a second one.
    expect(notes[1]?.labels.map((l) => l.name)).to.deep.equal(['trip']);
    expect(new Date(notes[1]?.createdAt ?? 0).toISOString()).to.equal(
      new Date(plan.createdAt).toISOString(),
    );
    expect((await listNotes(bob, 'archived')).map((note) => note.title)).to.deep.equal(['Old']);
    // Alice still has only her own notes.
    expect(await listNotes(alice)).to.have.lengthOf(2);
  });

  it('strips scripts from imported HTML and reports the notes it left out', async () => {
    const agent = await loggedInAgent();
    const res = await importFile(
      agent,
      JSON.stringify({
        version: 1,
        notes: [
          {
            title: 'Hi',
            content: '<p>ok</p><script>alert(1)</script><img src=x onerror=alert(1)>',
          },
          { title: 7 },
        ],
      }),
    ).expect(200);
    expect(resultOf(res)).to.deep.equal({
      imported: 1,
      skipped: 1,
      errors: [{ note: 2, message: 'title: Title must be text' }],
    });
    expect((await listNotes(agent))[0]?.content).to.equal('<p>ok</p>');
  });

  it('answers bad uploads with a clear 4xx', async () => {
    const agent = await loggedInAgent();
    const code = async (test: request.Test, status: number): Promise<string> =>
      errorOf(await test.expect(status)).code;

    expect(await code(importFile(agent, 'oops'), 400)).to.equal('INVALID_IMPORT_FILE');
    expect(await code(importFile(agent, '{}', 'notes.exe'), 400)).to.equal('INVALID_FILE_TYPE');
    expect(await code(importFile(agent, 'x'.repeat(2 * 1024 * 1024 + 1)), 413)).to.equal(
      'FILE_TOO_LARGE',
    );
    expect(await code(agent.post('/api/notes/import'), 400)).to.equal('FILE_REQUIRED');
    expect(
      await code(agent.post('/api/notes/import').attach('other', Buffer.from('{}'), 'a.json'), 400),
    ).to.equal('INVALID_UPLOAD');
    expect(
      await code(
        agent
          .post('/api/notes/import')
          .set('Content-Type', 'multipart/form-data; boundary=x')
          .send('--x\r\nbroken'),
        400,
      ),
    ).to.equal('INVALID_UPLOAD');
    expect(await listNotes(agent)).to.deep.equal([]);
  });
});
