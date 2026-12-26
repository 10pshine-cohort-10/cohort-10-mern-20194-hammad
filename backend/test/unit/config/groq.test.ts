import { expect } from 'chai';
import sinon from 'sinon';
import { z } from 'zod';
import { createGroqClient, type AiClient } from '../../../src/config/groq';
import type { AppError } from '../../../src/utils/AppError';
import { mockLogger } from '../../helpers/mockReqRes';

const request = {
  instructions: 'Name it',
  data: { note: 'secret text' },
  schema: z.object({ title: z.string() }),
  maxTokens: 100,
};

const answer = (content: string | null, finish = 'stop'): Response =>
  Response.json({ choices: [{ finish_reason: finish, message: { content } }] });

describe('groq client', () => {
  function setup(config: { GROQ_API_KEY?: string; GROQ_MODEL?: string } = {}): {
    client: AiClient;
    fetchFn: sinon.SinonStub;
    log: ReturnType<typeof mockLogger>;
  } {
    const fetchFn = sinon.stub().resolves(answer('{"title":"Hi"}'));
    const log = mockLogger();
    const env = { GROQ_API_KEY: 'key-123', GROQ_MODEL: 'openai/gpt-oss-120b', ...config };
    return { client: createGroqClient(env, log, fetchFn), fetchFn, log };
  }

  const failure = async (client: AiClient): Promise<AppError> => {
    try {
      await client.askJson(request);
    } catch (err) {
      return err as AppError;
    }
    return expect.fail('expected a rejection');
  };

  it('asks for JSON of the wanted shape, with the text apart from the instructions', async () => {
    const { client, fetchFn } = setup();
    expect(await client.askJson(request)).to.deep.equal({ title: 'Hi' });

    const [url, init] = fetchFn.firstCall.args as [string, RequestInit];
    expect(url).to.equal('https://api.groq.com/openai/v1/chat/completions');
    expect(init.headers).to.include({ Authorization: 'Bearer key-123' });
    expect(init.signal).to.be.instanceOf(AbortSignal);
    const body = JSON.parse(init.body as string) as Record<string, unknown>;
    expect(body).to.include({
      model: 'openai/gpt-oss-120b',
      max_completion_tokens: 100,
      reasoning_effort: 'low',
    });
    expect(body.messages).to.deep.equal([
      { role: 'system', content: 'Name it' },
      { role: 'user', content: '{"note":"secret text"}' },
    ]);
    expect(body.response_format).to.deep.equal({
      type: 'json_schema',
      json_schema: {
        name: 'answer',
        strict: true,
        schema: {
          type: 'object',
          properties: { title: { type: 'string' } },
          required: ['title'],
          additionalProperties: false,
        },
      },
    });
  });

  it('sends reasoning_effort only to the models that take it', async () => {
    const { client, fetchFn } = setup({ GROQ_MODEL: 'other/model' });
    await client.askJson(request);
    const init = fetchFn.firstCall.args[1] as RequestInit;
    expect(init.body).to.not.include('reasoning_effort');
  });

  it('without a key: 503, and no request', async () => {
    const { client, fetchFn } = setup({ GROQ_API_KEY: undefined });
    expect(await failure(client)).to.include({ statusCode: 503, code: 'AI_UNAVAILABLE' });
    expect(fetchFn).to.not.have.been.called;
  });

  it('over the limits: 429', async () => {
    const { client, fetchFn } = setup();
    fetchFn.resolves(new Response('{}', { status: 429 }));
    expect(await failure(client)).to.include({ statusCode: 429, code: 'AI_BUSY' });
  });

  it('any other failure: 502, logging only the reason', async () => {
    const { client, fetchFn, log } = setup();
    const timeout = new DOMException('late', 'TimeoutError');
    const cases: [() => void, object][] = [
      [
        () => fetchFn.resolves(new Response('secret text', { status: 400 })),
        { reason: 'http', status: 400 },
      ],
      [() => fetchFn.rejects(new Error('secret text')), { reason: 'network' }],
      [() => fetchFn.rejects(timeout), { reason: 'timeout' }],
      [() => fetchFn.resolves(new Response('<html>')), { reason: 'network' }],
      [() => fetchFn.resolves(Response.json({})), { reason: 'incomplete' }],
      [() => fetchFn.resolves(answer('{"title":"H', 'length')), { reason: 'incomplete' }],
      [() => fetchFn.resolves(answer(null)), { reason: 'incomplete' }],
      [() => fetchFn.resolves(answer('not json')), { reason: 'invalid_answer' }],
      [() => fetchFn.resolves(answer('{"title":1}')), { reason: 'invalid_answer' }],
    ];
    for (const [arrange, logged] of cases) {
      arrange();
      expect(await failure(client)).to.include({ statusCode: 502, code: 'AI_FAILED' });
      expect(log.warn.lastCall.args[0]).to.include(logged);
    }
    expect(JSON.stringify(log.warn.args)).to.not.include('secret').and.not.include('key-123');
  });
});
