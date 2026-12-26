import { expect } from 'chai';
import type { ScheduledTask } from 'node-cron';
import sinon from 'sinon';
import { purgeTrash, startPurgeTrashJob } from '../../../src/jobs/purgeTrash.job';
import { mockLogger } from '../../helpers/mockReqRes';

const DAY = 86_400_000;
const FILES = [{ publicId: 'inkwell/u/1', kind: 'image' }];

function deps(): {
  notes: { deleteTrashedBefore: sinon.SinonStub };
  files: { remove: sinon.SinonStub };
  log: ReturnType<typeof mockLogger>;
  retentionDays: number;
} {
  return {
    notes: { deleteTrashedBefore: sinon.stub().resolves({ count: 3, files: FILES }) },
    files: { remove: sinon.stub().resolves() },
    log: mockLogger(),
    retentionDays: 30,
  };
}

describe('purge trash job', () => {
  let task: ScheduledTask | undefined;

  afterEach(async () => {
    await task?.destroy();
    task = undefined;
  });

  it('deletes notes trashed more than the retention period ago and logs the count', async () => {
    const clock = sinon.useFakeTimers(new Date('2027-02-01T03:00:00Z'));
    const d = deps();

    await purgeTrash(d);

    expect(d.notes.deleteTrashedBefore).to.have.been.calledOnceWithExactly(
      new Date(clock.now - 30 * DAY),
    );
    expect(d.files.remove).to.have.been.calledOnceWithExactly(FILES);
    expect(d.log.info).to.have.been.calledOnceWithExactly(
      { deletedCount: 3, retentionDays: 30 },
      'trash.purged',
    );
  });

  it('logs a failure instead of crashing the server', async () => {
    const d = deps();
    const err = new Error('db down');
    d.notes.deleteTrashedBefore.rejects(err);

    await purgeTrash(d);

    expect(d.log.error).to.have.been.calledOnceWithExactly({ err }, 'trash.purge_failed');
    expect(d.log.info).to.not.have.been.called;
  });

  it('runs every day at 03:00 and not before', async () => {
    // Local time, as the server's clock is.
    const clock = sinon.useFakeTimers({
      now: new Date(2027, 1, 1, 2, 59, 0),
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    });
    const d = deps();
    task = startPurgeTrashJob(d);

    await clock.tickAsync(30_000);
    expect(d.notes.deleteTrashedBefore).to.not.have.been.called;

    await clock.tickAsync(60_000);
    expect(d.notes.deleteTrashedBefore).to.have.been.calledOnce;

    await clock.tickAsync(DAY);
    expect(d.notes.deleteTrashedBefore).to.have.been.calledTwice;
  });
});
