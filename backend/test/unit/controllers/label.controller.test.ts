import { expect } from 'chai';
import type { RequestHandler } from 'express';
import sinon from 'sinon';
import { createLabelController } from '../../../src/controllers/label.controller';
import { newId } from '../../helpers/factories';
import {
  mockNext,
  mockRequest,
  mockResponse,
  type MockRequestOptions,
} from '../../helpers/mockReqRes';

function setup(): {
  controller: ReturnType<typeof createLabelController>;
  labelService: Record<'list' | 'create' | 'rename' | 'remove', sinon.SinonStub>;
} {
  const labelService = {
    list: sinon.stub(),
    create: sinon.stub(),
    rename: sinon.stub(),
    remove: sinon.stub(),
  };
  return { controller: createLabelController({ labelService }), labelService };
}

const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const user = { id: newId(), name: 'Ada', email: 'ada@example.com' };

async function run(
  handler: (...args: never[]) => unknown,
  options: MockRequestOptions,
): Promise<{
  req: ReturnType<typeof mockRequest>;
  res: ReturnType<typeof mockResponse>;
  next: ReturnType<typeof mockNext>;
}> {
  const req = mockRequest({ user, ...options });
  const res = mockResponse();
  const next = mockNext();
  (handler as unknown as RequestHandler)(req, res, next);
  await flush();
  return { req, res, next };
}

describe('label controller', () => {
  const label = { id: newId(), name: 'Secret project' };

  it('list: answers the user’s labels', async () => {
    const { controller, labelService } = setup();
    labelService.list.resolves([label]);
    const { res } = await run(controller.list, { method: 'GET' });
    expect(labelService.list).to.have.been.calledOnceWithExactly(user.id);
    expect(res.json).to.have.been.calledOnceWithExactly({
      success: true,
      data: { labels: [label] },
    });
  });

  it('create: 201 with the label; logs its id but never its name', async () => {
    const { controller, labelService } = setup();
    labelService.create.resolves(label);
    const { req, res } = await run(controller.create, {
      method: 'POST',
      body: { name: label.name },
    });
    expect(labelService.create).to.have.been.calledOnceWithExactly(user.id, label.name);
    expect(res.status).to.have.been.calledOnceWithExactly(201);
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: { label } });
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, labelId: label.id, action: 'create' },
      'label.created',
    );
  });

  it('rename: answers the renamed label and logs label.renamed', async () => {
    const { controller, labelService } = setup();
    labelService.rename.resolves(label);
    const { req, res } = await run(controller.rename, {
      method: 'PATCH',
      params: { id: label.id },
      body: { name: label.name },
    });
    expect(labelService.rename).to.have.been.calledOnceWithExactly(user.id, label.id, label.name);
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: { label } });
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, labelId: label.id, action: 'rename' },
      'label.renamed',
    );
  });

  it('remove: answers how many notes lost the label and logs label.deleted', async () => {
    const { controller, labelService } = setup();
    labelService.remove.resolves(4);
    const { req, res } = await run(controller.remove, {
      method: 'DELETE',
      params: { id: label.id },
    });
    expect(labelService.remove).to.have.been.calledOnceWithExactly(user.id, label.id);
    expect(res.json).to.have.been.calledOnceWithExactly({
      success: true,
      data: { notesUpdated: 4 },
    });
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, labelId: label.id, notesUpdated: 4, action: 'delete' },
      'label.deleted',
    );
  });

  it('passes service errors to next()', async () => {
    const { controller, labelService } = setup();
    const err = new Error('boom');
    labelService.list.rejects(err);
    const { next } = await run(controller.list, { method: 'GET' });
    expect(next).to.have.been.calledOnceWithExactly(err);
  });
});
