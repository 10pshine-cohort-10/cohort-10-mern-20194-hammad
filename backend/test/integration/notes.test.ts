import { expect } from 'chai';
import request from 'supertest';
import { createApp } from '../../src/app';
import { Note } from '../../src/models/note.model';
import { createNoteRepository } from '../../src/repositories/note.repository';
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
    body: {
      title?: string;
      content?: string;
      type?: 'text' | 'checklist';
      checklist?: { id?: string; text: string; isChecked?: boolean }[];
    },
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
      await request(app).patch(`/api/notes/${id}/pin`).send({ isPinned: true }),
      await request(app).patch(`/api/notes/${id}/restore`),
      await request(app).delete('/api/notes/trash'),
      await request(app).patch(`/api/notes/${id}/checklist/${newId()}`).send({ isChecked: true }),
    ]) {
      expect(res.status).to.equal(401);
      expect((res.body as ApiErrorBody).error.code).to.equal('AUTH_REQUIRED');
    }
  });

  it('create -> get -> update -> list -> trash -> delete for good -> get 404', async () => {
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

    const trashed = await agent.delete(`/api/notes/${created.id}`).expect(200);
    expect(trashed.body).to.deep.equal({ success: true, data: null });
    await agent.delete(`/api/notes/${created.id}/permanent`).expect(200);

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
    const pin = await bob.patch(`/api/notes/${note.id}/pin`).send({ isPinned: true }).expect(404);
    const archive = await bob.patch(`/api/notes/${note.id}/archive`).expect(404);
    for (const res of [read, edit, remove, pin, archive]) {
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
    expect(stored?.isPinned).to.equal(false);

    // Bob can't restore, purge or empty away Alice's trash either.
    await alice.delete(`/api/notes/${note.id}`).expect(200);
    await bob.patch(`/api/notes/${note.id}/restore`).expect(404);
    await bob.delete(`/api/notes/${note.id}/permanent`).expect(404);
    const emptied = await bob.delete('/api/notes/trash').expect(200);
    expect(emptied.body).to.deep.equal({ success: true, data: { deletedCount: 0 } });
    expect(await Note.countDocuments({ _id: note.id })).to.equal(1);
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

  describe('pin, archive and trash', () => {
    type IdsBody = ApiSuccess<Page<NoteRecord & { daysUntilPurge?: number }>>;

    async function view(
      agent: ReturnType<typeof request.agent>,
      name: 'active' | 'archived' | 'trash',
      extra: Record<string, string> = {},
    ): Promise<string[]> {
      const res = await agent
        .get('/api/notes')
        .query({ view: name, ...extra })
        .expect(200);
      return (res.body as IdsBody).data.items.map((note) => note.title);
    }

    function errorCode(res: request.Response): string {
      return (res.body as ApiErrorBody).error.code;
    }

    it('pins without changing the last-edited time, and lists pinned notes first', async () => {
      const agent = await loggedInAgent();
      const a = await createNote(agent, { title: 'a' });
      await createNote(agent, { title: 'b' });

      const res = await agent.patch(`/api/notes/${a.id}/pin`).send({ isPinned: true }).expect(200);
      const pinned = (res.body as NoteBody).data.note;
      expect(pinned.isPinned).to.equal(true);
      expect(pinned.updatedAt).to.equal(a.updatedAt);
      expect(await view(agent, 'active')).to.deep.equal(['a', 'b']);

      await agent.patch(`/api/notes/${a.id}/pin`).send({ isPinned: false }).expect(200);
      expect(await view(agent, 'active')).to.deep.equal(['b', 'a']);
      const bad = await agent.patch(`/api/notes/${a.id}/pin`).send({}).expect(400);
      expect(errorCode(bad)).to.equal('VALIDATION_ERROR');
    });

    it('archives (unpinning), lists the archive, unarchives, and pinning unarchives', async () => {
      const agent = await loggedInAgent();
      const note = await createNote(agent, { title: 'old plan' });
      await agent.patch(`/api/notes/${note.id}/pin`).send({ isPinned: true }).expect(200);

      const res = await agent.patch(`/api/notes/${note.id}/archive`).expect(200);
      expect((res.body as NoteBody).data.note).to.include({ isArchived: true, isPinned: false });
      expect(await view(agent, 'active')).to.deep.equal([]);
      expect(await view(agent, 'archived')).to.deep.equal(['old plan']);
      expect(await view(agent, 'archived', { q: 'plan' })).to.deep.equal(['old plan']);

      await agent.patch(`/api/notes/${note.id}/unarchive`).expect(200);
      expect(await view(agent, 'active')).to.deep.equal(['old plan']);

      await agent.patch(`/api/notes/${note.id}/archive`).expect(200);
      const repinned = await agent
        .patch(`/api/notes/${note.id}/pin`)
        .send({ isPinned: true })
        .expect(200);
      expect((repinned.body as NoteBody).data.note).to.include({
        isArchived: false,
        isPinned: true,
      });
    });

    it('trashes (unpinning), counts down, refuses edits, and restores where it was', async () => {
      const agent = await loggedInAgent();
      const note = await createNote(agent, { title: 'draft' });
      const archived = await createNote(agent, { title: 'archived draft' });
      await agent.patch(`/api/notes/${note.id}/pin`).send({ isPinned: true }).expect(200);
      await agent.patch(`/api/notes/${archived.id}/archive`).expect(200);

      await agent.delete(`/api/notes/${note.id}`).expect(200);
      await agent.delete(`/api/notes/${archived.id}`).expect(200);
      // A second request is harmless and doesn't restart the countdown.
      const before = await Note.findById(note.id).lean();
      await agent.delete(`/api/notes/${note.id}`).expect(200);
      expect((await Note.findById(note.id).lean())?.trashedAt).to.deep.equal(before?.trashedAt);

      expect(await view(agent, 'active')).to.deep.equal([]);
      expect(await view(agent, 'archived')).to.deep.equal([]);
      const trash = await agent.get('/api/notes?view=trash').expect(200);
      const items = (trash.body as IdsBody).data.items;
      // Last deleted first.
      expect(items.map((n) => n.title)).to.deep.equal(['archived draft', 'draft']);
      expect(items[1]).to.include({ isPinned: false, daysUntilPurge: 30 });

      const opened = await agent.get(`/api/notes/${note.id}`).expect(200);
      expect((opened.body as NoteBody).data.note).to.have.property('daysUntilPurge', 30);

      for (const res of [
        await agent.patch(`/api/notes/${note.id}`).send({ title: 'x' }),
        await agent.patch(`/api/notes/${note.id}/pin`).send({ isPinned: true }),
        await agent.patch(`/api/notes/${note.id}/archive`),
        await agent.patch(`/api/notes/${note.id}/unarchive`),
      ]) {
        expect(res.status).to.equal(409);
        expect(errorCode(res)).to.equal('NOTE_IN_TRASH');
      }

      const restored = await agent.patch(`/api/notes/${note.id}/restore`).expect(200);
      expect((restored.body as NoteBody).data.note).to.include({ trashedAt: null });
      await agent.patch(`/api/notes/${archived.id}/restore`).expect(200);
      expect(await view(agent, 'active')).to.deep.equal(['draft']);
      expect(await view(agent, 'archived')).to.deep.equal(['archived draft']);

      const again = await agent.patch(`/api/notes/${note.id}/restore`).expect(409);
      expect(errorCode(again)).to.equal('NOTE_NOT_IN_TRASH');
    });

    it('deletes for good only from the trash, and empties only the user’s trash', async () => {
      const agent = await loggedInAgent();
      const other = await loggedInAgent();
      const kept = await createNote(agent, { title: 'kept' });
      const one = await createNote(agent, { title: 'one' });
      const two = await createNote(agent, { title: 'two' });
      const theirs = await createNote(other, { title: 'theirs' });
      await other.delete(`/api/notes/${theirs.id}`).expect(200);

      const notTrashed = await agent.delete(`/api/notes/${kept.id}/permanent`).expect(409);
      expect(errorCode(notTrashed)).to.equal('NOTE_NOT_IN_TRASH');

      await agent.delete(`/api/notes/${one.id}`).expect(200);
      await agent.delete(`/api/notes/${two.id}`).expect(200);
      await agent.delete(`/api/notes/${one.id}/permanent`).expect(200);
      await agent.delete(`/api/notes/${one.id}/permanent`).expect(404);

      const emptied = await agent.delete('/api/notes/trash').expect(200);
      expect(emptied.body).to.deep.equal({ success: true, data: { deletedCount: 1 } });
      expect(await view(agent, 'trash')).to.deep.equal([]);
      expect(await view(agent, 'active')).to.deep.equal(['kept']);
      expect(await view(other, 'trash')).to.deep.equal(['theirs']);
    });

    it('the purge deletes only notes trashed before the cutoff, for every user', async () => {
      const agent = await loggedInAgent();
      const old = await createNote(agent, { title: 'old' });
      const recent = await createNote(agent, { title: 'recent' });
      await createNote(agent, { title: 'active' });
      const now = Date.now();
      await Note.updateOne({ _id: old.id }, { trashedAt: new Date(now - 31 * 86_400_000) });
      await Note.updateOne({ _id: recent.id }, { trashedAt: new Date(now - 29 * 86_400_000) });

      const repo = createNoteRepository(Note);
      const purged = await repo.deleteTrashedBefore(new Date(now - 30 * 86_400_000));
      expect(purged).to.deep.equal({ count: 1, files: [] });
      expect(await view(agent, 'trash')).to.deep.equal(['recent']);
      expect(await view(agent, 'active')).to.deep.equal(['active']);
    });

    it('rejects an unknown view', async () => {
      const agent = await loggedInAgent();
      await agent.get('/api/notes?view=deleted').expect(400);
    });
  });

  describe('colours, copies and manual order', () => {
    async function listTitles(agent: ReturnType<typeof request.agent>): Promise<string[]> {
      const res = await agent.get('/api/notes').expect(200);
      return (res.body as ListBody).data.items.map((note) => note.title);
    }

    it('sets a palette colour without changing the last-edited time', async () => {
      const agent = await loggedInAgent();
      const note = await createNote(agent, { title: 'Bright' });

      const res = await agent.patch(`/api/notes/${note.id}`).send({ color: 'yellow' }).expect(200);
      expect((res.body as NoteBody).data.note).to.include({
        color: 'yellow',
        updatedAt: note.updatedAt,
      });
      const bad = await agent.patch(`/api/notes/${note.id}`).send({ color: '#fff' }).expect(400);
      expect((bad.body as ApiErrorBody).error.details[0]).to.include({ field: 'color' });
    });

    it('lists new notes first in the manual order', async () => {
      const agent = await loggedInAgent();
      await createNote(agent, { title: 'one' });
      await createNote(agent, { title: 'two' });
      await createNote(agent, { title: 'three' });
      expect(await listTitles(agent)).to.deep.equal(['three', 'two', 'one']);
    });

    it('copies a note, with " (copy)", first in the list, and only the user’s own', async () => {
      const agent = await loggedInAgent();
      const other = await loggedInAgent();
      const source = await createNote(agent, { title: 'Recipe', content: '<p>flour</p>' });
      await agent.patch(`/api/notes/${source.id}`).send({ color: 'green' }).expect(200);
      await agent.patch(`/api/notes/${source.id}/archive`).expect(200);
      await createNote(agent, { title: 'later' });

      const res = await agent.post(`/api/notes/${source.id}/copy`).expect(201);
      const copy = (res.body as NoteBody).data.note;
      expect(copy).to.include({
        title: 'Recipe (copy)',
        content: '<p>flour</p>',
        contentText: 'flour',
        color: 'green',
        isArchived: false,
        isPinned: false,
      });
      expect(copy.id).to.not.equal(source.id);
      expect(await listTitles(agent)).to.deep.equal(['Recipe (copy)', 'later']);

      await other.post(`/api/notes/${source.id}/copy`).expect(404);
      await agent.delete(`/api/notes/${source.id}`).expect(200);
      const trashed = await agent.post(`/api/notes/${source.id}/copy`).expect(409);
      expect((trashed.body as ApiErrorBody).error.code).to.equal('NOTE_IN_TRASH');
    });

    it('reorders in one batch, keeping pinned notes first and updatedAt as it was', async () => {
      const agent = await loggedInAgent();
      const a = await createNote(agent, { title: 'a' });
      const b = await createNote(agent, { title: 'b' });
      const c = await createNote(agent, { title: 'c' });
      expect(await listTitles(agent)).to.deep.equal(['c', 'b', 'a']);

      await agent
        .patch('/api/notes/reorder')
        .send([
          { id: a.id, position: -3 },
          { id: c.id, position: -2 },
          { id: b.id, position: -1 },
        ])
        .expect(200);
      expect(await listTitles(agent)).to.deep.equal(['a', 'c', 'b']);
      expect((await Note.findById(a.id).lean())?.updatedAt.toISOString()).to.equal(a.updatedAt);

      await agent.patch(`/api/notes/${b.id}/pin`).send({ isPinned: true }).expect(200);
      expect(await listTitles(agent)).to.deep.equal(['b', 'a', 'c']);
    });

    it('rejects the whole batch if any note is someone else’s', async () => {
      const agent = await loggedInAgent();
      const other = await loggedInAgent();
      const mine = await createNote(agent, { title: 'mine' });
      const theirs = await createNote(other, { title: 'theirs' });

      const res = await agent
        .patch('/api/notes/reorder')
        .send([
          { id: mine.id, position: 5 },
          { id: theirs.id, position: 6 },
        ])
        .expect(404);
      expect((res.body as ApiErrorBody).error.code).to.equal('NOTE_NOT_FOUND');
      expect((await Note.findById(mine.id).lean())?.position).to.equal(mine.position);
      expect((await Note.findById(theirs.id).lean())?.position).to.equal(theirs.position);

      await agent.patch('/api/notes/reorder').send({ id: mine.id }).expect(400);
    });
  });

  describe('reminders', () => {
    const MINUTE = 60_000;
    const fromNow = (ms: number): Date => new Date(Date.now() + ms);
    const titles = (body: unknown): string[] =>
      (body as ListBody).data.items.map((note) => note.title);

    it('sets, moves and clears a reminder without counting as an edit', async () => {
      const agent = await loggedInAgent();
      const other = await loggedInAgent();
      const note = await createNote(agent, { title: 'Dentist' });
      const url = `/api/notes/${note.id}/reminder`;
      const reminderAt = fromNow(MINUTE * 60).toISOString();
      await Note.updateOne({ _id: note.id }, { reminderSentAt: new Date() }, { timestamps: false });

      const set = await agent.put(url).send({ reminderAt }).expect(200);
      expect((set.body as NoteBody).data.note).to.include({
        reminderAt,
        reminderSentAt: null,
        updatedAt: note.updatedAt,
      });

      const past = await agent
        .put(url)
        .send({ reminderAt: fromNow(-MINUTE) })
        .expect(400);
      expect((past.body as ApiErrorBody).error.code).to.equal('REMINDER_IN_PAST');
      await agent.put(url).send({}).expect(400);
      await other.put(url).send({ reminderAt }).expect(404);
      await other.delete(url).expect(404);
      await request(app).put(url).send({ reminderAt }).expect(401);

      const cleared = await agent.delete(url).expect(200);
      expect((cleared.body as NoteBody).data.note.reminderAt).to.equal(null);
    });

    it('lists upcoming reminders soonest first, then past ones latest first, across pages', async () => {
      const agent = await loggedInAgent();
      for (const [title, minutes] of [
        ['past long ago', -100],
        ['later', 100],
        ['just past', -1],
        ['soon', 10],
        ['trashed', 5],
      ] as const) {
        const { id } = await createNote(agent, { title });
        await Note.updateOne({ _id: id }, { reminderAt: fromNow(minutes * MINUTE) });
        if (title === 'trashed') await agent.delete(`/api/notes/${id}`).expect(200);
        if (title === 'later') await agent.patch(`/api/notes/${id}/archive`).expect(200);
      }
      await createNote(agent, { title: 'no reminder' });

      const all = await agent.get('/api/notes?view=reminders').expect(200);
      expect(titles(all.body)).to.deep.equal(['soon', 'later', 'just past', 'past long ago']);

      const pages = [];
      for (const page of [1, 2, 3]) {
        const res = await agent.get(`/api/notes?view=reminders&limit=1&page=${page}`).expect(200);
        expect((res.body as ListBody).data.total).to.equal(4);
        pages.push(...titles(res.body));
      }
      expect(pages).to.deep.equal(['soon', 'later', 'just past']);
      const middle = await agent.get('/api/notes?view=reminders&limit=3&page=1').expect(200);
      expect(titles(middle.body)).to.deep.equal(['soon', 'later', 'just past']);
      const found = await agent.get('/api/notes?view=reminders&q=past').expect(200);
      expect(titles(found.body)).to.have.members(['just past', 'past long ago']);
    });

    it('the job sends each due reminder once; polling finds it from the last check on', async () => {
      const agent = await loggedInAgent();
      const other = await loggedInAgent();
      const due = await createNote(agent, { title: 'due' });
      const later = await createNote(agent, { title: 'later' });
      const first = await agent.get('/api/notes/reminders/due').expect(200);
      expect(first.body).to.have.nested.property('data.notes').that.deep.equals([]);

      await Note.updateOne({ _id: due.id }, { reminderAt: fromNow(-MINUTE) });
      await Note.updateOne({ _id: later.id }, { reminderAt: fromNow(MINUTE) });

      const repo = createNoteRepository(Note);
      const claimed = await repo.claimDueReminders(new Date());
      expect(claimed.map((reminder) => reminder.noteId)).to.deep.equal([due.id]);
      expect(await repo.claimDueReminders(new Date())).to.deep.equal([]);

      const url = '/api/notes/reminders/due';
      const poll = async (agentOf: typeof agent, since: Date): Promise<string[]> => {
        const res = await agentOf.get(url).query({ since: since.toISOString() }).expect(200);
        return (res.body as ApiSuccess<{ notes: NoteRecord[] }>).data.notes.map((n) => n.title);
      };
      expect(await poll(agent, fromNow(-2 * MINUTE))).to.deep.equal(['due']);
      expect(await poll(agent, fromNow(0))).to.deep.equal([]);
      expect(await poll(other, fromNow(-2 * MINUTE))).to.deep.equal([]);
    });
  });

  describe('checklists', () => {
    it('creates a checklist note, searchable by its items, and edits its items', async () => {
      const agent = await loggedInAgent();
      const note = await createNote(agent, {
        title: 'Shopping',
        type: 'checklist',
        checklist: [{ text: 'Milk' }, { text: ' ' }, { text: 'Basmati rice', isChecked: true }],
      });
      expect(note).to.include({
        type: 'checklist',
        content: '',
        contentText: 'Milk\nBasmati rice',
      });
      expect(
        note.checklist.map(({ text, isChecked, position }) => [text, isChecked, position]),
      ).to.deep.equal([
        ['Milk', false, 0],
        ['Basmati rice', true, 1],
      ]);

      const found = await agent.get('/api/notes?q=basmati&type=checklist').expect(200);
      expect((found.body as ListBody).data.items.map((n) => n.id)).to.deep.equal([note.id]);

      // Keep the first item (same id), drop the second, add a new one.
      const [milk] = note.checklist;
      const res = await agent
        .patch(`/api/notes/${note.id}`)
        .send({ checklist: [{ text: 'Bread' }, { id: milk!.id, text: 'Milk', isChecked: true }] })
        .expect(200);
      const edited = (res.body as NoteBody).data.note;
      expect(edited.checklist.map((item) => item.text)).to.deep.equal(['Bread', 'Milk']);
      expect(edited.checklist[1]).to.include({ id: milk!.id, isChecked: true, position: 1 });
    });

    it('ticks one item without changing the others, and only the owner’s', async () => {
      const agent = await loggedInAgent();
      const other = await loggedInAgent();
      const note = await createNote(agent, {
        type: 'checklist',
        checklist: [{ text: 'a' }, { text: 'b' }],
      });
      const [a, b] = note.checklist;

      const res = await agent
        .patch(`/api/notes/${note.id}/checklist/${b!.id}`)
        .send({ isChecked: true })
        .expect(200);
      const ticked = (res.body as NoteBody).data.note;
      expect(ticked.checklist.map((item) => item.isChecked)).to.deep.equal([false, true]);

      await other
        .patch(`/api/notes/${note.id}/checklist/${a!.id}`)
        .send({ isChecked: true })
        .expect(404);
      const missing = await agent
        .patch(`/api/notes/${note.id}/checklist/${newId()}`)
        .send({ isChecked: true })
        .expect(404);
      expect((missing.body as ApiErrorBody).error.code).to.equal('CHECKLIST_ITEM_NOT_FOUND');
      await agent.patch(`/api/notes/${note.id}/checklist/${a!.id}`).send({}).expect(400);

      await agent.delete(`/api/notes/${note.id}`).expect(200);
      const trashed = await agent
        .patch(`/api/notes/${note.id}/checklist/${a!.id}`)
        .send({ isChecked: true })
        .expect(409);
      expect((trashed.body as ApiErrorBody).error.code).to.equal('NOTE_IN_TRASH');
    });

    it('converts text to a checklist and back, keeping the lines', async () => {
      const agent = await loggedInAgent();
      const note = await createNote(agent, {
        title: 'Plan',
        content: '<ul><li><p>Book <b>tickets</b></p></li><li><p>Pack &amp; go</p></li></ul>',
      });

      const toList = await agent
        .patch(`/api/notes/${note.id}`)
        .send({ type: 'checklist' })
        .expect(200);
      const list = (toList.body as NoteBody).data.note;
      expect(list).to.include({ type: 'checklist', content: '' });
      expect(list.checklist.map((item) => item.text)).to.deep.equal(['Book tickets', 'Pack & go']);

      const toText = await agent.patch(`/api/notes/${note.id}`).send({ type: 'text' }).expect(200);
      const text = (toText.body as NoteBody).data.note;
      expect(text).to.include({
        type: 'text',
        content: '<p>Book tickets</p><p>Pack &amp; go</p>',
        contentText: 'Book tickets\nPack & go',
      });
      expect(text.checklist).to.deep.equal([]);
    });

    it('copies a checklist with new item ids and counts checklists in the stats', async () => {
      const agent = await loggedInAgent();
      const note = await createNote(agent, {
        type: 'checklist',
        checklist: [{ text: 'x', isChecked: true }],
      });
      const res = await agent.post(`/api/notes/${note.id}/copy`).expect(201);
      const copy = (res.body as NoteBody).data.note;
      expect(copy.type).to.equal('checklist');
      expect(copy.checklist[0]).to.include({ text: 'x', isChecked: true });
      expect(copy.checklist[0]!.id).to.not.equal(note.checklist[0]!.id);

      const stats = await agent.get('/api/users/me/stats').expect(200);
      expect(
        (stats.body as ApiSuccess<{ stats: { checklists: number } }>).data.stats.checklists,
      ).to.equal(2);
    });

    it('rejects bad checklists with 400', async () => {
      const agent = await loggedInAgent();
      for (const body of [
        { type: 'checklist', checklist: [{ text: 5 }] },
        { type: 'checklist', checklist: Array.from({ length: 201 }, () => ({ text: 'x' })) },
        { type: 'checklist', checklist: [] },
      ]) {
        await agent.post('/api/notes').send(body).expect(400);
      }
    });
  });
});
