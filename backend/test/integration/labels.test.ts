import { expect } from 'chai';
import request from 'supertest';
import { createApp } from '../../src/app';
import { Label, MAX_LABEL_NAME_LENGTH } from '../../src/models/label.model';
import { Note } from '../../src/models/note.model';
import type { ApiErrorBody, ApiSuccess } from '../../src/types/api';
import type { LabelRecord } from '../../src/types/label';
import type { NoteRecord, Page } from '../../src/types/note';
import { buildRegisterInput, newId } from '../helpers/factories';
import { useMemoryDb } from '../helpers/memoryDb';

type Agent = ReturnType<typeof request.agent>;
type LabelBody = ApiSuccess<{ label: LabelRecord }>;
type NoteBody = ApiSuccess<{ note: NoteRecord }>;

describe('Labels API (integration)', () => {
  const app = createApp();

  useMemoryDb();

  // The case-insensitive unique index must exist before the duplicate checks.
  beforeEach(() => Label.init());

  async function loggedInAgent(): Promise<Agent> {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(buildRegisterInput()).expect(201);
    return agent;
  }

  async function createLabel(agent: Agent, name: string): Promise<LabelRecord> {
    const res = await agent.post('/api/labels').send({ name }).expect(201);
    return (res.body as LabelBody).data.label;
  }

  async function createNote(agent: Agent, body: Record<string, unknown>): Promise<NoteRecord> {
    const res = await agent.post('/api/notes').send(body).expect(201);
    return (res.body as NoteBody).data.note;
  }

  async function listLabels(agent: Agent): Promise<string[]> {
    const res = await agent.get('/api/labels').expect(200);
    return (res.body as ApiSuccess<{ labels: LabelRecord[] }>).data.labels.map((l) => l.name);
  }

  const errorOf = (res: { body: unknown }): ApiErrorBody['error'] =>
    (res.body as ApiErrorBody).error;

  it('requires a session for every labels route', async () => {
    const id = newId();
    for (const res of [
      await request(app).get('/api/labels'),
      await request(app).post('/api/labels').send({ name: 'x' }),
      await request(app).patch(`/api/labels/${id}`).send({ name: 'x' }),
      await request(app).delete(`/api/labels/${id}`),
      await request(app).put(`/api/notes/${id}/labels`).send({ labelIds: [] }),
    ]) {
      expect(res.status).to.equal(401);
    }
  });

  it('creates, lists by name, renames and refuses duplicates in any case', async () => {
    const agent = await loggedInAgent();
    const work = await createLabel(agent, '  Work ');
    expect(work.name).to.equal('Work');
    await createLabel(agent, 'week 10');
    await createLabel(agent, 'week 2');
    await createLabel(agent, 'apple');

    expect(await listLabels(agent)).to.deep.equal(['apple', 'week 2', 'week 10', 'Work']);

    const duplicate = await agent.post('/api/labels').send({ name: 'WORK' }).expect(409);
    expect(errorOf(duplicate).code).to.equal('LABEL_EXISTS');

    const renamed = await agent.patch(`/api/labels/${work.id}`).send({ name: 'Job' }).expect(200);
    expect((renamed.body as LabelBody).data.label).to.deep.equal({ id: work.id, name: 'Job' });
    // Changing only the case of its own name is allowed.
    await agent.patch(`/api/labels/${work.id}`).send({ name: 'JOB' }).expect(200);
    const clash = await agent.patch(`/api/labels/${work.id}`).send({ name: 'Apple' }).expect(409);
    expect(errorOf(clash).code).to.equal('LABEL_EXISTS');
  });

  it('validates names and ids', async () => {
    const agent = await loggedInAgent();
    for (const name of ['', '   ', 'x'.repeat(MAX_LABEL_NAME_LENGTH + 1), 42]) {
      const res = await agent.post('/api/labels').send({ name }).expect(400);
      expect(errorOf(res).details[0]?.field).to.equal('name');
    }
    await agent.patch('/api/labels/nope').send({ name: 'x' }).expect(400);
    await agent.delete('/api/labels/nope').expect(400);
  });

  it('keeps users apart: the same name for two users, and 404 for someone else’s label', async () => {
    const alice = await loggedInAgent();
    const bob = await loggedInAgent();
    const mine = await createLabel(alice, 'Work');
    await createLabel(bob, 'Work');

    expect(await listLabels(bob)).to.deep.equal(['Work']);
    const rename = await bob.patch(`/api/labels/${mine.id}`).send({ name: 'Hacked' }).expect(404);
    expect(errorOf(rename).code).to.equal('LABEL_NOT_FOUND');
    await bob.delete(`/api/labels/${mine.id}`).expect(404);
    expect(await listLabels(alice)).to.deep.equal(['Work']);

    const note = await createNote(bob, { title: 'Bob’s' });
    const tag = await bob.put(`/api/notes/${note.id}/labels`).send({ labelIds: [mine.id] });
    expect(tag.status).to.equal(404);
    expect(errorOf(tag).code).to.equal('LABEL_NOT_FOUND');
  });

  it('tags notes, shows the names, filters by label and keeps updatedAt', async () => {
    const agent = await loggedInAgent();
    const work = await createLabel(agent, 'Work');
    const home = await createLabel(agent, 'home');
    const plan = await createNote(agent, { title: 'Plan' });
    await createNote(agent, { title: 'Other' });

    const res = await agent
      .put(`/api/notes/${plan.id}/labels`)
      .send({ labelIds: [work.id, home.id, work.id] })
      .expect(200);
    const tagged = (res.body as NoteBody).data.note;
    expect(tagged.labels).to.deep.equal([
      { id: home.id, name: 'home' },
      { id: work.id, name: 'Work' },
    ]);
    expect(tagged.updatedAt).to.equal(plan.updatedAt);

    const list = await agent.get('/api/notes').query({ label: work.id }).expect(200);
    const page = (list.body as ApiSuccess<Page<NoteRecord>>).data;
    expect(page.items.map((note) => note.title)).to.deep.equal(['Plan']);
    expect(page.items[0]?.labels).to.have.length(2);

    // A renamed label shows its new name on the note.
    await agent.patch(`/api/labels/${work.id}`).send({ name: 'Job' }).expect(200);
    const fetched = await agent.get(`/api/notes/${plan.id}`).expect(200);
    expect((fetched.body as NoteBody).data.note.labels.map((l) => l.name)).to.deep.equal([
      'home',
      'Job',
    ]);

    // An empty list removes them all.
    const cleared = await agent
      .put(`/api/notes/${plan.id}/labels`)
      .send({ labelIds: [] })
      .expect(200);
    expect((cleared.body as NoteBody).data.note.labels).to.deep.equal([]);
  });

  it('creates a note with labels, and copies keep them', async () => {
    const agent = await loggedInAgent();
    const work = await createLabel(agent, 'Work');
    const note = await createNote(agent, { title: 'Tagged', labelIds: [work.id] });
    expect(note.labels).to.deep.equal([{ id: work.id, name: 'Work' }]);

    const copy = await agent.post(`/api/notes/${note.id}/copy`).expect(201);
    expect((copy.body as NoteBody).data.note.labels).to.deep.equal([{ id: work.id, name: 'Work' }]);

    const bad = await agent
      .post('/api/notes')
      .send({ title: 'x', labelIds: [newId()] })
      .expect(404);
    expect(errorOf(bad).code).to.equal('LABEL_NOT_FOUND');
    const invalid = await agent
      .post('/api/notes')
      .send({ title: 'x', labelIds: 'nope' })
      .expect(400);
    expect(errorOf(invalid).details[0]?.field).to.equal('labelIds');
  });

  it('deleting a label takes it off the user’s notes, which stay', async () => {
    const agent = await loggedInAgent();
    const work = await createLabel(agent, 'Work');
    const keep = await createLabel(agent, 'Keep');
    const a = await createNote(agent, { title: 'A', labelIds: [work.id, keep.id] });
    await createNote(agent, { title: 'B', labelIds: [work.id] });

    const res = await agent.delete(`/api/labels/${work.id}`).expect(200);
    expect((res.body as ApiSuccess<{ notesUpdated: number }>).data.notesUpdated).to.equal(2);

    expect(await Note.countDocuments()).to.equal(2);
    const fetched = await agent.get(`/api/notes/${a.id}`).expect(200);
    expect((fetched.body as NoteBody).data.note.labels).to.deep.equal([
      { id: keep.id, name: 'Keep' },
    ]);
    expect(await listLabels(agent)).to.deep.equal(['Keep']);
    await agent.delete(`/api/labels/${work.id}`).expect(404);
  });

  it('can’t label a note in the trash (409) or one that doesn’t exist (404)', async () => {
    const agent = await loggedInAgent();
    const work = await createLabel(agent, 'Work');
    const note = await createNote(agent, { title: 'Old' });
    await agent.delete(`/api/notes/${note.id}`).expect(200);

    const trashed = await agent
      .put(`/api/notes/${note.id}/labels`)
      .send({ labelIds: [work.id] })
      .expect(409);
    expect(errorOf(trashed).code).to.equal('NOTE_IN_TRASH');
    await agent.put(`/api/notes/${newId()}/labels`).send({ labelIds: [] }).expect(404);
  });
});
