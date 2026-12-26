import { expect } from 'chai';
import type { RequestHandler } from 'express';
import sinon from 'sinon';
import { createTransferController } from '../../../src/controllers/transfer.controller';
import { newId } from '../../helpers/factories';
import {
  mockNext,
  mockRequest,
  mockResponse,
  type MockRequestOptions,
} from '../../helpers/mockReqRes';

const user = { id: newId(), name: 'Ada', email: 'ada@example.test' };

function setup(): {
  controller: ReturnType<typeof createTransferController>;
  transferService: Record<'exportNote' | 'exportAll' | 'importNotes', sinon.SinonStub>;
} {
  const transferService = {
    exportNote: sinon.stub(),
    exportAll: sinon.stub(),
    importNotes: sinon.stub(),
  };
  return { controller: createTransferController({ transferService }), transferService };
}

async function run(
  handler: RequestHandler<never>,
  options: MockRequestOptions,
  file?: { buffer: Buffer },
): Promise<{
  req: ReturnType<typeof mockRequest>;
  res: ReturnType<typeof mockResponse>;
  next: ReturnType<typeof mockNext>;
}> {
  const req = Object.assign(mockRequest({ ...options, user }), { file });
  const res = mockResponse();
  const next = mockNext();
  void (handler as unknown as RequestHandler)(req, res, next);
  await new Promise((resolve) => setImmediate(resolve));
  return { req, res, next };
}

describe('transfer controller', () => {
  it('exportNote sends the file and logs the format, not the content', async () => {
    const { controller, transferService } = setup();
    transferService.exportNote.resolves({ filename: 'secret-plan.md', body: '# Secret plan' });
    const id = newId();

    const { req, res } = await run(controller.exportNote, {
      params: { id },
      query: { format: 'md' },
    });

    expect(transferService.exportNote).to.have.been.calledOnceWithExactly(user.id, id, 'md');
    expect(res.attachment).to.have.been.calledOnceWithExactly('secret-plan.md');
    expect(res.send).to.have.been.calledOnceWithExactly('# Secret plan');
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, noteId: id, format: 'md', action: 'export' },
      'note.exported',
    );
  });

  it('exportAll sends the file and logs how many notes', async () => {
    const { controller, transferService } = setup();
    transferService.exportAll.resolves({ filename: 'all.json', body: '{}', count: 3 });

    const { req, res } = await run(controller.exportAll, {});

    expect(res.attachment).to.have.been.calledOnceWithExactly('all.json');
    expect(res.send).to.have.been.calledOnceWithExactly('{}');
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, count: 3, action: 'export_all' },
      'notes.exported',
    );
  });

  it('importNotes answers the result and logs the counts', async () => {
    const { controller, transferService } = setup();
    const result = { imported: 2, skipped: 1, errors: [{ note: 1, message: 'The note is empty' }] };
    transferService.importNotes.resolves(result);
    const buffer = Buffer.from('{}');

    const { req, res } = await run(controller.importNotes, {}, { buffer });

    expect(transferService.importNotes).to.have.been.calledOnceWithExactly(user.id, buffer);
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: result });
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, imported: 2, skipped: 1, action: 'import' },
      'notes.imported',
    );
  });

  it('importNotes without a file is a 400', async () => {
    const { controller, transferService } = setup();
    const { next } = await run(controller.importNotes, {});
    expect(next.firstCall.args[0]).to.include({ statusCode: 400, code: 'FILE_REQUIRED' });
    expect(transferService.importNotes).to.not.have.been.called;
  });
});
