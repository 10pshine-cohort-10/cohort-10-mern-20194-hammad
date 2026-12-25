import { expect } from 'chai';
import type { ScheduledTask } from 'node-cron';
import sinon from 'sinon';
import { sendDueReminders, startRemindersJob } from '../../../src/jobs/reminders.job';
import { mockLogger } from '../../helpers/mockReqRes';

function deps(): {
  notes: { claimDueReminders: sinon.SinonStub };
  realtime: { emitToUser: sinon.SinonStub };
  log: ReturnType<typeof mockLogger>;
} {
  return {
    notes: { claimDueReminders: sinon.stub().resolves([]) },
    realtime: { emitToUser: sinon.stub() },
    log: mockLogger(),
  };
}

describe('reminders job', () => {
  let task: ScheduledTask | undefined;

  afterEach(async () => {
    await task?.destroy();
    task = undefined;
  });

  it('tells the user about each reminder that fell due and logs it, ids only', async () => {
    const d = deps();
    d.notes.claimDueReminders.resolves([
      { userId: 'u1', noteId: 'n1' },
      { userId: 'u2', noteId: 'n2' },
    ]);

    expect(await sendDueReminders(d)).to.equal(2);

    expect(d.realtime.emitToUser.args).to.deep.equal([
      ['u1', 'reminder:due', { noteId: 'n1' }],
      ['u2', 'reminder:due', { noteId: 'n2' }],
    ]);
    expect(d.log.info).to.have.been.calledTwice;
    expect(d.log.info).to.have.been.calledWithExactly(
      { userId: 'u1', noteId: 'n1', action: 'reminder_due' },
      'reminder.due',
    );
  });

  it('logs a failure instead of crashing the server', async () => {
    const d = deps();
    const err = new Error('db down');
    d.notes.claimDueReminders.rejects(err);
    expect(await sendDueReminders(d)).to.equal(0);
    expect(d.log.error).to.have.been.calledOnceWithExactly({ err }, 'reminders.failed');
  });

  it('runs every minute', async () => {
    const clock = sinon.useFakeTimers({
      now: new Date(2027, 0, 5, 7, 59, 30),
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    });
    const d = deps();
    task = startRemindersJob(d);

    await clock.tickAsync(20_000);
    expect(d.notes.claimDueReminders).to.not.have.been.called;
    await clock.tickAsync(15_000);
    expect(d.notes.claimDueReminders).to.have.been.calledOnce;
    await clock.tickAsync(60_000);
    expect(d.notes.claimDueReminders).to.have.been.calledTwice;
  });
});
