import { expect } from 'chai';
import sinon from 'sinon';
import {
  DEMO_LABELS,
  DEMO_NOTES,
  DEMO_USER,
  seedDemoData,
  type SeedDeps,
} from '../../../src/db/demoSeed';
import { buildNoteRecord, buildUserRecord } from '../../helpers/factories';

function fakeDeps(): {
  deps: SeedDeps;
  users: Record<'findByEmail' | 'create' | 'setPasswordHash' | 'updateById', sinon.SinonStub>;
  notes: { deleteAllByUser: sinon.SinonStub };
  labels: { deleteAllByUser: sinon.SinonStub; create: sinon.SinonStub };
  noteService: { create: sinon.SinonStub };
} {
  const users = {
    findByEmail: sinon.stub(),
    create: sinon.stub(),
    setPasswordHash: sinon.stub().resolves(true),
    updateById: sinon.stub(),
  };
  const notes = { deleteAllByUser: sinon.stub().resolves({ count: 0, files: [] }) };
  const labels = {
    deleteAllByUser: sinon.stub().resolves(0),
    create: sinon
      .stub()
      .callsFake((_userId: string, name: string) => Promise.resolve({ id: `id-${name}`, name })),
  };
  const noteService = { create: sinon.stub().resolves(buildNoteRecord()) };
  const passwords = { hash: sinon.stub().resolves('demo-hash') };
  return {
    deps: { users, notes, labels, noteService, passwords },
    users,
    notes,
    labels,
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
    expect(users.updateById).to.have.been.calledOnceWithExactly(user.id, { isVerified: true });
    expect(notes.deleteAllByUser).to.have.been.calledOnceWithExactly(user.id);
    expect(noteService.create.callCount).to.equal(DEMO_NOTES.length);
    // The first demo note is created last, so it is the most recently updated.
    expect(noteService.create.lastCall.args).to.deep.equal([
      user.id,
      { title: DEMO_NOTES[0]?.title, content: DEMO_NOTES[0]?.content, labelIds: [] },
    ]);
    expect(result).to.deep.equal({
      userId: user.id,
      createdUser: true,
      removedNotes: 0,
      createdNotes: DEMO_NOTES.length,
      createdLabels: DEMO_LABELS.length,
    });
  });

  it('replaces the demo labels and tags notes with their ids', async () => {
    const { deps, users, labels, noteService } = fakeDeps();
    users.findByEmail.resolves(null);
    users.create.resolves(buildUserRecord());

    await seedDemoData(deps);

    expect(labels.deleteAllByUser).to.have.been.calledBefore(labels.create);
    expect(labels.create.args.map((args) => args[1] as string)).to.deep.equal([...DEMO_LABELS]);
    const groceries = noteService.create.args.find(
      (args) => (args[1] as { title: string }).title === 'Groceries',
    );
    expect(groceries?.[1]).to.deep.include({ labelIds: ['id-Personal'], type: 'checklist' });
  });

  it('reuses an existing demo user, resets its password and replaces its notes', async () => {
    const { deps, users, notes } = fakeDeps();
    const user = buildUserRecord({ email: DEMO_USER.email });
    users.findByEmail.resolves({ ...user, passwordHash: 'old-hash' });
    notes.deleteAllByUser.resolves({ count: DEMO_NOTES.length, files: [] });

    const result = await seedDemoData(deps);

    expect(users.create).to.not.have.been.called;
    expect(users.setPasswordHash).to.have.been.calledOnceWithExactly(user.id, 'demo-hash');
    expect(result).to.include({
      userId: user.id,
      createdUser: false,
      removedNotes: DEMO_NOTES.length,
    });
  });

  it('ships ten demo notes that the note rules accept, one of them a checklist', () => {
    expect(DEMO_NOTES).to.have.length(10);
    for (const note of DEMO_NOTES) {
      expect(note.title.length).to.be.at.most(255);
      if (note.checklist) expect(note.checklist.length).to.be.within(1, 200);
      else expect(note.content).to.match(/^</);
    }
    expect(DEMO_NOTES.filter((note) => note.checklist)).to.have.length(1);
  });
});
