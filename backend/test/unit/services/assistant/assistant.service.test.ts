import { expect } from 'chai';
import sinon from 'sinon';
import type { AiMessage, ChatAnswer, ChatRequest } from '../../../../src/config/groq';
import {
  createAssistantService,
  MAX_ITERATIONS,
  MAX_TOOL_CALLS,
  type AssistantService,
} from '../../../../src/services/assistant/assistant.service';
import { AppError } from '../../../../src/utils/AppError';

const words = (content: string): ChatAnswer => ({ content, toolCalls: [] });
const uses = (...names: string[]): ChatAnswer => ({
  content: '',
  toolCalls: names.map((name, i) => ({
    id: `call${i}`,
    type: 'function',
    function: { name, arguments: '{}' },
  })),
});
const input = {
  messages: [{ role: 'user' as const, content: 'Archive my trip note' }],
  timeZone: 'Asia/Karachi',
};
const action = { tool: 'archive_note', noteId: 'n1', summary: 'Archived "Trip"' };

describe('assistant service', () => {
  /** A model that gives these answers one after the other. */
  function setup(...answers: ChatAnswer[]): {
    service: AssistantService;
    /** The messages of each request to the model, as they were then. */
    seen: AiMessage[][];
    requests: ChatRequest[];
    run: sinon.SinonStub;
    chat: sinon.SinonStub;
  } {
    const seen: AiMessage[][] = [];
    const requests: ChatRequest[] = [];
    const chat = sinon.stub().callsFake((request: ChatRequest) => {
      seen.push([...request.messages]);
      requests.push(request);
      return Promise.resolve(answers[Math.min(seen.length, answers.length) - 1]);
    });
    const run = sinon.stub().resolves({ ok: true, data: { done: 'yes' }, action });
    const definitions = [
      {
        type: 'function' as const,
        function: { name: 'archive_note', description: '', parameters: {} },
      },
    ];
    const service = createAssistantService({ ai: { chat }, tools: { definitions, run } });
    return { service, seen, requests, run, chat };
  }

  it('answers in words, knowing the time of the user', async () => {
    sinon.useFakeTimers({ now: new Date('2027-01-04T20:30:00Z'), toFake: ['Date'] });
    const { service, seen, run } = setup(words(' Hello! '));
    expect(await service.answer('u1', input)).to.deep.equal({ reply: 'Hello!', actions: [] });
    expect(seen[0]?.[0]?.content).to.include('It is Tuesday 2027-01-05 01:30 for the user');
    expect(seen[0]?.slice(1)).to.deep.equal(input.messages);
    expect(run).to.not.have.been.called;
  });

  it('runs the tools for this user, gives the results back and reports the changes', async () => {
    const { service, seen, run } = setup(uses('archive_note'), words('Done.'));
    const onTool = sinon.stub();
    expect(await service.answer('u1', input, onTool)).to.deep.equal({
      reply: 'Done.',
      actions: [action],
    });
    expect(run).to.have.been.calledOnceWithExactly(
      { userId: 'u1', timeZone: 'Asia/Karachi' },
      { name: 'archive_note', arguments: '{}' },
    );
    expect(seen[1]?.slice(-2)).to.deep.equal([
      { role: 'assistant', content: null, tool_calls: uses('archive_note').toolCalls },
      { role: 'tool', tool_call_id: 'call0', name: 'archive_note', content: '{"done":"yes"}' },
    ]);
    expect(onTool).to.have.been.calledOnceWithExactly({
      tool: 'archive_note',
      noteId: 'n1',
      ok: true,
    });
  });

  it('does not report the name of a tool that the model made up', async () => {
    const { service, run } = setup(uses('secret text'), words('Sorry.'));
    run.resolves({ ok: false, data: { error: 'no' } });
    const onTool = sinon.stub();
    await service.answer('u1', input, onTool);
    expect(onTool).to.have.been.calledOnceWithExactly({
      tool: 'unknown',
      noteId: undefined,
      ok: false,
    });
  });

  it('stops after a few iterations, the last one without tools', async () => {
    const { service, requests } = setup(uses('archive_note'));
    const { reply, actions } = await service.answer('u1', input);
    expect(requests.map((request) => request.toolChoice)).to.deep.equal([
      ...Array<string>(MAX_ITERATIONS - 1).fill('auto'),
      'none',
    ]);
    expect(reply).to.include('could not finish');
    expect(actions).to.have.length(MAX_ITERATIONS);
  });

  it('runs a limited number of tools', async () => {
    const many = uses(...Array<string>(MAX_TOOL_CALLS + 5).fill('archive_note'));
    const { service, seen, run } = setup(many, words('Done.'));
    await service.answer('u1', input);
    expect(run).to.have.callCount(MAX_TOOL_CALLS);
    // Every call still gets an answer, as the API requires.
    expect(seen[1]?.filter((message) => message.role === 'tool')).to.have.length(
      MAX_TOOL_CALLS + 5,
    );
  });

  it('says what was done if the AI fails afterwards; otherwise passes the failure on', async () => {
    const busy = new AppError('busy', 429, 'AI_BUSY');
    const { service, chat } = setup();
    chat.reset();
    chat.onFirstCall().resolves(uses('archive_note'));
    chat.onSecondCall().rejects(busy);
    const { reply, actions } = await service.answer('u1', input);
    expect(reply).to.include('could not finish');
    expect(actions).to.deep.equal([action]);

    chat.reset();
    chat.rejects(busy);
    await expect(service.answer('u1', input)).to.be.rejectedWith(busy);
  });

  it('passes on an unexpected error', async () => {
    const { service, run } = setup(uses('archive_note', 'archive_note'));
    run.onSecondCall().rejects(new Error('db down'));
    await expect(service.answer('u1', input)).to.be.rejectedWith('db down');
  });
});
