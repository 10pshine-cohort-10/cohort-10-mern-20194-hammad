import { expect } from 'chai';
import pino from 'pino';
import request from 'supertest';
import { createApp } from '../../src/app';
import { createGroqClient } from '../../src/config/groq';
import { createContainer } from '../../src/container';
import type { ApiErrorBody, ApiSuccess } from '../../src/types/api';
import { buildRegisterInput } from '../helpers/factories';
import { useMemoryDb } from '../helpers/memoryDb';

type Agent = ReturnType<typeof request.agent>;

describe('AI API (integration)', () => {
  let answer: unknown = {};
  let calls = 0;
  const ai = createGroqClient(
    { GROQ_API_KEY: 'k', GROQ_MODEL: 'openai/gpt-oss-120b' },
    pino({ level: 'silent' }),
    () => {
      calls += 1;
      return Promise.resolve(
        Response.json({
          choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(answer) } }],
        }),
      );
    },
  );
  const app = createApp(createContainer({ ai }));

  useMemoryDb();
  beforeEach(() => (calls = 0));

  async function signUp(target = app): Promise<Agent> {
    const agent = request.agent(target);
    await agent.post('/api/auth/register').send(buildRegisterInput()).expect(201);
    return agent;
  }
  const dataOf = (res: request.Response): unknown => (res.body as ApiSuccess<unknown>).data;

  it('needs a session', async () => {
    for (const path of ['title', 'grammar', 'tags']) {
      await request(app).post(`/api/ai/${path}`).send({ content: 'x' }).expect(401);
    }
    expect(calls).to.equal(0);
  });

  it('answers a title, corrected HTML and labels, and saves nothing', async () => {
    const agent = await signUp();
    answer = { title: 'My trip' };
    expect(
      dataOf(await agent.post('/api/ai/title').send({ content: '<p>x</p>' }).expect(200)),
    ).to.deep.equal({ title: 'My trip' });

    answer = { html: '<p>It is.</p>' };
    expect(
      dataOf(await agent.post('/api/ai/grammar').send({ content: '<p>It are.</p>' })),
    ).to.deep.equal({ content: '<p>It is.</p>', changed: true });

    const created = await agent.post('/api/labels').send({ name: 'Travel' }).expect(201);
    const { label } = dataOf(created) as { label: { id: string; name: string } };
    answer = { labels: ['travel', 'Food'] };
    expect(
      dataOf(await agent.post('/api/ai/tags').send({ content: '<p>x</p>' }).expect(200)),
    ).to.deep.equal({ labels: [label, { id: null, name: 'Food' }] });
    expect(dataOf(await agent.get('/api/labels'))).to.deep.equal({ labels: [label] });
  });

  it('refuses a note that is too long for a grammar check', async () => {
    const agent = await signUp();
    await agent
      .post('/api/ai/grammar')
      .send({ content: 'x'.repeat(8001) })
      .expect(400);
    expect(calls).to.equal(0);
  });

  it('without an API key answers 503', async () => {
    const agent = await signUp(createApp(createContainer()));
    const res = await agent.post('/api/ai/title').send({ content: 'x' }).expect(503);
    expect((res.body as ApiErrorBody).error.code).to.equal('AI_UNAVAILABLE');
  });
});
