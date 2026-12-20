import { expect } from 'chai';
import sinon from 'sinon';
import { DEMO_NOTES, DEMO_USER, seedDemoData, type SeedDeps } from '../../../src/db/demoSeed';
import { buildNoteRecord, buildUserRecord } from '../../helpers/factories';

function fakeDeps(): {
  deps: SeedDeps;
  users: Record<'findByEmail' | 'create' | 'setPasswordHash', sinon.SinonStub>;
  notes: { deleteAllByUser: sinon.SinonStub };
  noteService: { create: sinon.SinonStub };
} {
  const users = {
    findByEmail: sinon.stub(),
    create: sinon.stub(),
    setPasswordHash: sinon.stub().resolves(true),
  };
  const notes = { deleteAllByUser: sinon.stub().resolves(0) };
  const noteService = { create: sinon.stub().resolves(buildNoteRecord()) };
  const passwords = { hash: sinon.stub().resolves('demo-hash') };
  return {
    deps: { users, notes, noteService, passwords },
    users,
    notes,
    noteService,
  };
}

describe('seedDemoData', () => {
  it('creates the demo user and its notes, oldest first', async () => {
    const { deps, users, notes, noteService } = fakeDeps();
    const user = buildUserRecord({ email: DEMO_USER.email });
    users.findByEmail.resolves(null);
    users.create.resolves(user);

    const result = await seedDemoData(deps);

    expect(users.create).to.have.been.calledOnceWithExactly({
      name: DEMO_USER.name,
      email: DEMO_USER.email,
      passwordHash: 'demo-hash',
    });
    expect(users.setPasswordHash).to.not.have.been.called;
    expect(notes.deleteAllByUser).to.have.been.calledOnceWithExactly(user.id);
    expect(noteService.create.callCount).to.equal(DEMO_NOTES.length);
    // The first demo note is created last, so it is the most recently updated.
    expect(noteService.create.lastCall.args).to.deep.equal([user.id, DEMO_NOTES[0]]);
    expect(result).to.deep.equal({
      userId: user.id,
      createdUser: true,
      removedNotes: 0,
      createdNotes: DEMO_NOTES.length,
    });
  });

  it('reuses an existing demo user, resets its password and replaces its notes', async () => {
    const { deps, users, notes } = fakeDeps();
    const user = buildUserRecord({ email: DEMO_USER.email });
    users.findByEmail.resolves({ ...user, passwordHash: 'old-hash' });
    notes.deleteAllByUser.resolves(DEMO_NOTES.length);

    const result = await seedDemoData(deps);

    expect(users.create).to.not.have.been.called;
    expect(users.setPasswordHash).to.have.been.calledOnceWithExactly(user.id, 'demo-hash');
    expect(result).to.include({
      userId: user.id,
      createdUser: false,
      removedNotes: DEMO_NOTES.length,
    });
  });

  it('ships ten demo notes that the note rules accept', () => {
    expect(DEMO_NOTES).to.have.length(10);
    for (const note of DEMO_NOTES) {
      expect(note.title.length).to.be.at.most(255);
      expect(note.content).to.match(/^</);
    }
  });
});
