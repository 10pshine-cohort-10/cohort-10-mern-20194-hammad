import { expect } from 'chai';
import sinon from 'sinon';
import { createAiController } from '../../../src/controllers/ai.controller';
import { mockNext, mockRequest, mockResponse } from '../../helpers/mockReqRes';

const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

describe('ai controller', () => {
  it('logs who, what and how long, but no text', async () => {
    const aiService = {
      generateTitle: sinon.stub().resolves('Secret plan'),
      fixGrammar: sinon.stub().resolves({ content: 'Secret plan', changed: true }),
      suggestTags: sinon.stub().resolves([{ id: null, name: 'Secret' }]),
    };
    const controller = createAiController({ aiService });
    for (const action of ['title', 'grammar', 'tags'] as const) {
      const req = mockRequest({
        method: 'POST',
        body: { content: 'secret text' },
        user: { id: 'u1', name: 'Ada', email: 'a@b.co' },
      });
      const res = mockResponse();
      controller[action](req, res, mockNext());
      await flush();
      expect(res.json).to.have.been.calledOnce;
      const [fields, message] = req.log.info.firstCall.args as [Record<string, unknown>, string];
      expect(message).to.equal('ai.request');
      expect(Object.keys(fields)).to.deep.equal(['userId', 'action', 'durationMs']);
      expect(fields).to.include({ userId: 'u1', action });
    }
    expect(aiService.suggestTags).to.have.been.calledOnceWithExactly('u1', {
      content: 'secret text',
    });
  });

  it('passes failures on without logging a request', async () => {
    const failure = new Error('no');
    const aiService = {
      generateTitle: sinon.stub().rejects(failure),
      fixGrammar: sinon.stub(),
      suggestTags: sinon.stub(),
    };
    const req = mockRequest({
      body: { content: 'x' },
      user: { id: 'u1', name: 'Ada', email: 'a@b.co' },
    });
    const next = mockNext();
    createAiController({ aiService }).title(req, mockResponse(), next);
    await flush();
    expect(next).to.have.been.calledOnceWithExactly(failure);
    expect(req.log.info).to.not.have.been.called;
  });
});
