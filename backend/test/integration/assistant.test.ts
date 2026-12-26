import { expect } from 'chai';
import request from 'supertest';
import { createApp } from '../../src/app';
import type { AiClient, AiMessage, ChatAnswer } from '../../src/config/groq';
import { createContainer } from '../../src/container';
import { Label } from '../../src/models/label.model';
import { Note } from '../../src/models/note.model';
import type { AssistantAnswer } from '../../src/types/ai';
import type { ApiErrorBody, ApiSuccess } from '../../src/types/api';
import type { NoteRecord } from '../../src/types/note';
import { buildRegisterInput, newId } from '../helpers/factories';
import { useMemoryDb } from '../helpers/memoryDb';

type Agent = ReturnType<typeof request.agent>;
/** What the fake model does, step by step: use a tool, or say something. */
type Step = [tool: string, args: object] | string;

describe('Assistant API (integration, with a scripted model)', () => {
  let script: Step[] = [];
  let conversation: AiMessage[] = [];
  const ai: AiClient = {
    askJson: () => Promise.reject(new Error('not used')),
    chat: ({ messages }) => {
      conversation = messages;
      const step = script.shift() ?? 'Done.';
      const answer: ChatAnswer =
        typeof step === 'string'
          ? { content: step, toolCalls: [] }
          : {
              content: '',
              toolCalls: [
                {
                  id: newId(),
                  type: 'function',
                  function: { name: step[0], arguments: JSON.stringify(step[1]) },
                },
              ],
            };
      return Promise.resolve(answer);
    },
  };
  const app = createApp(createContainer({ ai, aiRequestsPerMinute: 1000 }));
  useMemoryDb();
  // Searching needs the text index.
  before(() => Promise.all([Note.init(), Label.init()]));

  const dataOf = <T>(res: request.Response): T => (res.body as ApiSuccess<T>).data;

  async function signUp(target = app): Promise<Agent> {
    const agent = request.agent(target);
    await agent.post('/api/auth/register').send(buildRegisterInput()).expect(201);
    return agent;
  }
  async function addNote(agent: Agent, title: string, content = ''): Promise<NoteRecord> {
    const res = await agent.post('/api/notes').send({ title, content }).expect(201);
    return dataOf<{ note: NoteRecord }>(res).note;
  }
  const getNote = async (agent: Agent, id: string): Promise<NoteRecord> =>
    dataOf<{ note: NoteRecord }>(await agent.get(`/api/notes/${id}`).expect(200)).note;

  /** Sends a message; the model follows the steps. */
  async function ask(agent: Agent, ...steps: Step[]): Promise<AssistantAnswer> {
    script = steps;
    const res = await agent
      .post('/api/ai/assistant')
      .send({ messages: [{ role: 'user', content: 'Hi' }], timeZone: 'Asia/Karachi' })
      .expect(200);
    return dataOf<AssistantAnswer>(res);
  }
  /** What the last tool told the model. */
  const lastResult = <T>(): T =>
    JSON.parse(conversation.findLast((message) => message.role === 'tool')?.content ?? '{}') as T;
  type Found = { total: number; notes: Record<string, unknown>[] };
  type Refusal = { error: string; matches?: { title: string }[] };

  it('search_notes: finds active and archived notes, by words, label and place', async () => {
    const agent = await signUp();
    const trip = await addNote(agent, 'Trip to Hunza', '<p>Pack the tent</p>');
    const old = await addNote(agent, 'Old trip');
    await agent.patch(`/api/notes/${old.id}/archive`).expect(200);
    const gone = await addNote(agent, 'Cancelled trip');
    await agent.delete(`/api/notes/${gone.id}`).expect(200);
    await ask(agent, ['add_labels', { note: trip.id, labels: ['Travel'] }]);

    await ask(agent, ['search_notes', { query: 'trip', where: null, label: null }]);
    const all = lastResult<Found>();
    expect(all.total).to.equal(2);
    expect(all.notes[0]).to.include({ id: trip.id, title: 'Trip to Hunza', text: 'Pack the tent' });
    expect(all.notes[0]?.labels).to.deep.equal(['Travel']);
    expect(all.notes[1]).to.include({ id: old.id, archived: true });

    await ask(agent, ['search_notes', { where: 'trash' }]);
    expect(lastResult<Found>().notes[0]).to.include({ id: gone.id, inTrash: true });
    await ask(agent, ['search_notes', { label: 'travel' }]);
    expect(lastResult<Found>().total).to.equal(1);
    await ask(agent, ['search_notes', { label: 'Nope' }]);
    expect(lastResult<Refusal>().error).to.include('no label');
  });

  it('get_stats and search change nothing, so they are not listed as actions', async () => {
    const agent = await signUp();
    await addNote(agent, 'One');
    expect(await ask(agent, ['get_stats', {}], 'You have 1 note.')).to.deep.equal({
      reply: 'You have 1 note.',
      actions: [],
    });
    expect(lastResult()).to.include({ total: 1, archived: 0 });
  });

  it('create_note: text is escaped, and a list becomes a checklist', async () => {
    const agent = await signUp();
    const { actions } = await ask(
      agent,
      ['create_note', { title: 'Plan', text: 'a <b>\n\nc' }],
      ['create_note', { title: 'Shop', checklist: ['Milk', 'Eggs'] }],
      'Created both.',
    );
    expect(actions.map((action) => action.summary)).to.deep.equal([
      'Created "Plan"',
      'Created "Shop"',
    ]);
    const [plan, shop] = await Promise.all(actions.map((a) => getNote(agent, a.noteId)));
    expect(plan).to.include({ content: '<p>a &lt;b&gt;</p><p>c</p>', type: 'text' });
    expect(shop?.type).to.equal('checklist');
    expect(shop?.checklist.map((item) => item.text)).to.deep.equal(['Milk', 'Eggs']);
    await ask(agent, ['search_notes', { query: 'Shop' }]);
    expect(lastResult<Found>().notes[0]?.text).to.equal('[ ] Milk\n[ ] Eggs');
  });

  it('set_reminder: in the time of the user, and only in the future', async () => {
    const agent = await signUp();
    const note = await addNote(agent, 'Call Ali');
    const day = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    const { actions } = await ask(agent, [
      'set_reminder',
      { note: 'call ali', time: `${day}T08:00` },
    ]);
    expect(actions[0]?.summary).to.equal(`Set a reminder on "Call Ali" for ${day} 08:00`);
    expect((await getNote(agent, note.id)).reminderAt).to.equal(`${day}T03:00:00.000Z`);

    await ask(agent, ['set_reminder', { note: note.id, time: '2020-01-01T08:00' }]);
    expect(lastResult<Refusal>().error).to.equal('Choose a time in the future');
    await ask(agent, ['set_reminder', { note: note.id, time: 'soon' }]);
    expect(lastResult<Refusal>().error).to.include('YYYY-MM-DD');
  });

  it('add_labels: keeps the old ones, reuses known ones and creates the rest', async () => {
    const agent = await signUp();
    const note = await addNote(agent, 'Trip');
    await ask(agent, ['add_labels', { note: note.id, labels: ['Work'] }]);
    const { actions } = await ask(agent, [
      'add_labels',
      { note: 'Trip', labels: ['work', 'Travel', 'travel'] },
    ]);
    expect(actions[0]?.summary).to.equal('Labelled "Trip": Work, Travel');
    const names = (await getNote(agent, note.id)).labels.map((label) => label.name);
    expect(names).to.deep.equal(['Travel', 'Work']);
  });

  it('archive_note, unarchive_note and trash_note', async () => {
    const agent = await signUp();
    const note = await addNote(agent, 'Trip plan');
    // Part of a title is enough when only one note has it.
    await ask(agent, ['archive_note', { note: 'trip' }]);
    expect((await getNote(agent, note.id)).isArchived).to.equal(true);
    await ask(agent, ['unarchive_note', { note: 'Trip plan' }]);
    expect((await getNote(agent, note.id)).isArchived).to.equal(false);
    const { actions } = await ask(agent, ['trash_note', { note: 'Trip plan' }]);
    expect(actions).to.deep.equal([
      { tool: 'trash_note', noteId: note.id, summary: 'Moved "Trip plan" to the trash' },
    ]);
    expect((await getNote(agent, note.id)).trashedAt).to.not.equal(null);
    await ask(agent, ['archive_note', { note: 'Trip plan' }]);
    expect(lastResult<Refusal>().error).to.include('No note has this title');
  });

  it('a title that several notes have changes none of them', async () => {
    const agent = await signUp();
    const notes = [await addNote(agent, 'Meeting'), await addNote(agent, 'meeting')];
    await addNote(agent, 'Meeting room');
    const { reply, actions } = await ask(agent, ['trash_note', { note: 'Meeting' }], 'Which one?');
    expect(reply).to.equal('Which one?');
    expect(actions).to.deep.equal([]);
    const refusal = lastResult<Refusal>();
    expect(refusal.error).to.include('Ask the user which one');
    expect(refusal.matches).to.have.length(2);
    for (const { id } of notes) expect((await getNote(agent, id)).trashedAt).to.equal(null);
  });

  it('cannot reach the notes of someone else', async () => {
    const [ada, bob] = [await signUp(), await signUp()];
    const secret = await addNote(ada, 'Secret plan');
    await ask(bob, ['search_notes', { query: 'Secret' }]);
    expect(lastResult<Found>().total).to.equal(0);
    for (const note of [secret.id, 'Secret plan']) {
      const { actions } = await ask(bob, ['trash_note', { note }]);
      expect(actions).to.deep.equal([]);
    }
    expect((await getNote(ada, secret.id)).trashedAt).to.equal(null);
  });

  it('tells the model about unknown tools and wrong arguments', async () => {
    const agent = await signUp();
    await ask(agent, ['delete_everything', {}]);
    expect(lastResult<Refusal>().error).to.equal('There is no such tool');
    await ask(agent, ['toString', {}]);
    expect(lastResult<Refusal>().error).to.equal('There is no such tool');
    await ask(agent, ['archive_note', {}]);
    expect(lastResult<Refusal>().error).to.include('Invalid arguments: note');
  });

  it('checks the request', async () => {
    const send = (agent: Agent, body: object): request.Test =>
      agent.post('/api/ai/assistant').send(body);
    const hi = { role: 'user', content: 'Hi' };
    await request(app)
      .post('/api/ai/assistant')
      .send({ messages: [hi] })
      .expect(401);
    const agent = await signUp();
    await send(agent, { messages: [] }).expect(400);
    await send(agent, { messages: [hi, { role: 'assistant', content: 'x' }] }).expect(400);
    await send(agent, { messages: [{ role: 'system', content: 'x' }] }).expect(400);
    await send(agent, { messages: Array(11).fill(hi) }).expect(400);
    await send(agent, { messages: [hi], timeZone: 'Mars/Base' }).expect(400);
  });

  it('limits the requests of each user', async () => {
    const limited = createApp(createContainer({ ai, aiRequestsPerMinute: 1 }));
    const [ada, bob] = [await signUp(limited), await signUp(limited)];
    await ask(ada);
    const res = await ada
      .post('/api/ai/assistant')
      .send({ messages: [{ role: 'user', content: 'Hi' }] })
      .expect(429);
    expect((res.body as ApiErrorBody).error.code).to.equal('TOO_MANY_REQUESTS');
    await ask(bob);
  });
});
