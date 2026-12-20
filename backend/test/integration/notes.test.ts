import { expect } from 'chai';
import request from 'supertest';
import { createApp } from '../../src/app';
import { Note } from '../../src/models/note.model';
import type { ApiErrorBody, ApiSuccess } from '../../src/types/api';
import type { NoteRecord, Page } from '../../src/types/note';
import { buildRegisterInput, newId } from '../helpers/factories';
import { useMemoryDb } from '../helpers/memoryDb';

type NoteBody = ApiSuccess<{ note: NoteRecord }>;
type ListBody = ApiSuccess<Page<NoteRecord>>;

describe('Notes API (integration)', () => {
  const app = createApp();

  useMemoryDb();

  /** A logged-in agent (it keeps the session cookie) for a new user. */
  async function loggedInAgent(): Promise<ReturnType<typeof request.agent>> {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(buildRegisterInput()).expect(201);
    return agent;
  }

  async function createNote(
    agent: ReturnType<typeof request.agent>,
    body: { title?: string; content?: string },
  ): Promise<NoteRecord> {
    const res = await agent.post('/api/notes').send(body).expect(201);
    return (res.body as NoteBody).data.note;
  }

  it('requires a session for every notes route', async () => {
    const id = newId();
    for (const res of [
      await request(app).get('/api/notes'),
      await request(app).post('/api/notes').send({ title: 'x' }),
      await request(app).get(`/api/notes/${id}`),
      await request(app).patch(`/api/notes/${id}`).send({ title: 'x' }),
      await request(app).delete(`/api/notes/${id}`),
    ]) {
      expect(res.status).to.equal(401);
      expect((res.body as ApiErrorBody).error.code).to.equal('AUTH_REQUIRED');
    }
  });

  it('create -> get -> update -> list -> delete -> get 404', async () => {
    const agent = await loggedInAgent();

    const created = await createNote(agent, {
      title: '  Groceries ',
      content: '<p>Milk &amp; <strong>eggs</strong></p>',
    });
    expect(created).to.include({
      title: 'Groceries',
      content: '<p>Milk &amp; <strong>eggs</strong></p>',
      contentText: 'Milk & eggs',
      type: 'text',
      isPinned: false,
    });
    expect(created).to.not.have.any.keys('user', '_id', '__v');

    const fetched = await agent.get(`/api/notes/${created.id}`).expect(200);
    expect((fetched.body as NoteBody).data.note.id).to.equal(created.id);

    const updated = await agent
      .patch(`/api/notes/${created.id}`)
      .send({ content: '<p>Bread</p>' })
      .expect(200);
    expect((updated.body as NoteBody).data.note).to.include({
      title: 'Groceries',
      content: '<p>Bread</p>',
      contentText: 'Bread',
    });

    const list = await agent.get('/api/notes').expect(200);
    expect((list.body as ListBody).data).to.include({ page: 1, limit: 20, total: 1 });
    expect((list.body as ListBody).data.items[0]?.id).to.equal(created.id);

    const deleted = await agent.delete(`/api/notes/${created.id}`).expect(200);
    expect(deleted.body).to.deep.equal({ success: true, data: null });

    const gone = await agent.get(`/api/notes/${created.id}`).expect(404);
    expect((gone.body as ApiErrorBody).error.code).to.equal('NOTE_NOT_FOUND');
  });

  it("never lets user B read, change or delete user A's note", async () => {
    const alice = await loggedInAgent();
    const bob = await loggedInAgent();
    const note = await createNote(alice, { title: 'Alice only', content: '<p>secret</p>' });

    const read = await bob.get(`/api/notes/${note.id}`).expect(404);
    const edit = await bob.patch(`/api/notes/${note.id}`).send({ title: 'pwned' }).expect(404);
    const remove = await bob.delete(`/api/notes/${note.id}`).expect(404);
    for (const res of [read, edit, remove]) {
      // Same answer as a note that doesn't exist, so ids can't be probed.
      expect((res.body as ApiErrorBody).error).to.include({
        code: 'NOTE_NOT_FOUND',
        message: 'Note not found',
      });
    }

    const bobList = await bob.get('/api/notes').expect(200);
    expect((bobList.body as ListBody).data.total).to.equal(0);

    const stored = await Note.findById(note.id).lean();
    expect(stored?.title).to.equal('Alice only');
  });

  it('strips <script>, event handlers and javascript: links before saving', async () => {
    const agent = await loggedInAgent();

    const note = await createNote(agent, {
      title: 'XSS',
      content:
        '<p>ok</p><script>alert(1)</script><img src=x onerror="alert(1)">' +
        '<a href="javascript:alert(1)">bad</a> <a href="https://inkwell.test">good</a>',
    });

    expect(note.content).to.equal(
      '<p>ok</p><a target="_blank" rel="noopener noreferrer">bad</a> ' +
        '<a href="https://inkwell.test" target="_blank" rel="noopener noreferrer">good</a>',
    );
    expect(note.content).to.not.match(/script|onerror|javascript:/i);
    const stored = await Note.findById(note.id).lean();
    expect(stored?.content).to.equal(note.content);
  });

  it('answers an invalid id with 400 VALIDATION_ERROR', async () => {
    const agent = await loggedInAgent();
    for (const res of [
      await agent.get('/api/notes/not-an-id'),
      await agent.patch('/api/notes/123').send({ title: 'x' }),
      await agent.delete('/api/notes/zzzzzzzzzzzzzzzzzzzzzzzz'),
    ]) {
      expect(res.status).to.equal(400);
      const body = res.body as ApiErrorBody;
      expect(body.error.code).to.equal('VALIDATION_ERROR');
      expect(body.error.details[0]).to.include({ field: 'id', location: 'params' });
    }
  });

  it('validates the body and rejects empty notes', async () => {
    const agent = await loggedInAgent();

    const tooLong = await agent
      .post('/api/notes')
      .send({ title: 'x'.repeat(256) })
      .expect(400);
    expect((tooLong.body as ApiErrorBody).error.details[0]).to.include({ field: 'title' });

    const empty = await agent
      .post('/api/notes')
      .send({ title: ' ', content: '<p> </p>' })
      .expect(400);
    expect((empty.body as ApiErrorBody).error.code).to.equal('NOTE_EMPTY');

    const note = await createNote(agent, { title: 'T' });
    const noFields = await agent.patch(`/api/notes/${note.id}`).send({}).expect(400);
    expect((noFields.body as ApiErrorBody).error.code).to.equal('VALIDATION_ERROR');
  });

  it('pages the list, pinned notes first and then the most recently updated', async () => {
    const agent = await loggedInAgent();
    const first = await createNote(agent, { title: 'first' });
    const second = await createNote(agent, { title: 'second' });
    const third = await createNote(agent, { title: 'third' });
    await Note.updateOne({ _id: first.id }, { isPinned: true });
    // Archived and trashed notes are not in the default list.
    const archived = await createNote(agent, { title: 'archived' });
    await Note.updateOne({ _id: archived.id }, { isArchived: true });

    const page1 = await agent.get('/api/notes?limit=2').expect(200);
    const page2 = await agent.get('/api/notes?limit=2&page=2').expect(200);

    const titles = [
      ...(page1.body as ListBody).data.items,
      ...(page2.body as ListBody).data.items,
    ].map((n) => n.title);
    expect(titles).to.deep.equal([first.title, third.title, second.title]);
    expect((page1.body as ListBody).data).to.include({ total: 3, page: 1, limit: 2 });

    const bad = await agent.get('/api/notes?limit=500').expect(400);
    expect((bad.body as ApiErrorBody).error.details[0]).to.include({
      field: 'limit',
      location: 'query',
    });
  });

  describe('search, filters and sorting', () => {
    before(async () => {
      // Text search needs its index.
      await Note.init();
    });

    async function titles(
      agent: ReturnType<typeof request.agent>,
      query: Record<string, string>,
    ): Promise<string[]> {
      const res = await agent.get('/api/notes').query(query).expect(200);
      const { items, total } = (res.body as ListBody).data;
      expect(total).to.equal(items.length);
      return items.map((note) => note.title);
    }

    it('finds words in titles and text, best match first, and only the user’s notes', async () => {
      const agent = await loggedInAgent();
      const other = await loggedInAgent();
      await createNote(agent, { title: 'Groceries', content: '<p>rice and milk</p>' });
      await createNote(agent, { title: 'Milk prices', content: '<p>going up</p>' });
      await createNote(agent, { title: 'Trip' });
      await createNote(other, { title: 'Milk of someone else' });

      expect(await titles(agent, { q: 'MILK' })).to.deep.equal(['Milk prices', 'Groceries']);
      expect(await titles(agent, { q: 'price' })).to.deep.equal(['Milk prices']);
      expect(await titles(agent, { q: 'nothing' })).to.deep.equal([]);
    });

    it('finds unfinished words and short searches, taking regex characters literally', async () => {
      const agent = await loggedInAgent();
      await createNote(agent, { title: 'Groceries' });
      await createNote(agent, { title: 'C++ (advanced)' });
      await createNote(agent, { title: 'Cab' });

      expect(await titles(agent, { q: 'groc' })).to.deep.equal(['Groceries']);
      expect(await titles(agent, { q: 'ab' })).to.deep.equal(['Cab']);
      expect(await titles(agent, { q: '+' })).to.deep.equal(['C++ (advanced)']);
      expect(await titles(agent, { q: '.*' })).to.deep.equal([]);
      expect(await titles(agent, { q: '(' })).to.deep.equal(['C++ (advanced)']);
    });

    it('filters by type, colour and label, also together with a search', async () => {
      const agent = await loggedInAgent();
      const label = newId();
      const plain = await createNote(agent, { title: 'plan a' });
      const red = await createNote(agent, { title: 'plan b' });
      const list = await createNote(agent, { title: 'plan c' });
      await Note.updateOne({ _id: red.id }, { color: 'red', labels: [label] });
      await Note.updateOne({ _id: list.id }, { type: 'checklist', color: 'red' });

      expect(await titles(agent, { color: 'red', sort: 'title' })).to.deep.equal([
        'plan b',
        'plan c',
      ]);
      expect(await titles(agent, { label })).to.deep.equal(['plan b']);
      expect(await titles(agent, { q: 'plan', type: 'text', color: 'default' })).to.deep.equal([
        plain.title,
      ]);
      expect(await titles(agent, { q: 'plan', color: 'blue' })).to.deep.equal([]);
    });

    it('sorts by title without regard to case, pinned notes first, also in a search', async () => {
      const agent = await loggedInAgent();
      await createNote(agent, { title: 'banana note' });
      await createNote(agent, { title: 'Cherry note' });
      await createNote(agent, { title: 'apple note' });
      const pinned = await createNote(agent, { title: 'zebra note' });
      await Note.updateOne({ _id: pinned.id }, { isPinned: true });

      const sorted = ['zebra note', 'apple note', 'banana note', 'Cherry note'];
      expect(await titles(agent, { sort: 'title' })).to.deep.equal(sorted);
      expect(await titles(agent, { q: 'note', sort: 'title' })).to.deep.equal(sorted);
      expect(await titles(agent, { sort: 'title', order: 'desc' })).to.deep.equal([
        'zebra note',
        'Cherry note',
        'banana note',
        'apple note',
      ]);
      expect(await titles(agent, { sort: 'created', order: 'asc' })).to.deep.equal([
        'zebra note',
        'banana note',
        'Cherry note',
        'apple note',
      ]);
    });

    it('rejects unknown options and operators', async () => {
      const agent = await loggedInAgent();
      for (const query of ['sort=password', 'color=%23fff', 'q[$ne]=x', 'label=work']) {
        await agent.get(`/api/notes?${query}`).expect(400);
      }
    });
  });
});
