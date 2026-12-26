import { expect } from 'chai';
import sinon from 'sinon';
import type { NoteRepository } from '../../../src/repositories/note.repository';
import { createLabelService } from '../../../src/services/label.service';
import { createNoteService, type NoteService } from '../../../src/services/note.service';
import { createRealtimeService, noRealtime } from '../../../src/services/realtime.service';
import { createTransferService } from '../../../src/services/transfer.service';
import { createUserService } from '../../../src/services/user.service';
import { clientContext, currentClientId, parseClientId } from '../../../src/utils/clientContext';
import { readAuthCookie } from '../../../src/utils/cookies';
import { buildNoteRecord, buildUserRecord, newId } from '../../helpers/factories';
import { mockRequest, mockResponse } from '../../helpers/mockReqRes';

const CLIENT_ID = 'tab-12345678';
const userId = newId();

/** Runs fn as if handling a request that sent this client id. */
function asClient(fn: () => void, id = CLIENT_ID): void {
  clientContext(mockRequest({ headers: { 'X-Client-Id': id } }), mockResponse(), fn);
}

describe('client context', () => {
  it('knows the tab of the request being handled, also after waiting', async () => {
    let later: Promise<string | null> = Promise.resolve(null);
    asClient(() => {
      later = new Promise((resolve) => setImmediate(() => resolve(currentClientId())));
    });
    expect(await later).to.equal(CLIENT_ID);
    expect(currentClientId()).to.equal(null);
  });

  it('ignores ids that do not look like one', () => {
    for (const value of [undefined, 7, '', 'short', 'has space 123', 'x'.repeat(65)]) {
      expect(parseClientId(value)).to.equal(null);
    }
    asClient(() => expect(currentClientId()).to.equal(null), 'no');
  });
});

describe('readAuthCookie', () => {
  it('finds the token in a Cookie header', () => {
    expect(readAuthCookie('theme=dark; token=a.b.c')).to.equal('a.b.c');
    expect(readAuthCookie('theme=dark; token=')).to.equal(undefined);
    expect(readAuthCookie(undefined)).to.equal(undefined);
  });
});

describe('realtime service', () => {
  function setup(): {
    io: { to: sinon.SinonStub; in: sinon.SinonStub };
    room: { emit: sinon.SinonStub; except: sinon.SinonStub; disconnectSockets: sinon.SinonStub };
    service: ReturnType<typeof createRealtimeService>;
  } {
    const room = { emit: sinon.stub(), except: sinon.stub(), disconnectSockets: sinon.stub() };
    room.except.returns(room);
    const io = { to: sinon.stub().returns(room), in: sinon.stub().returns(room) };
    const service = createRealtimeService(io);
    return { io, room, service };
  }

  it('emits to the room of the user only, naming the tab that caused it', () => {
    const { io, room, service } = setup();
    asClient(() => service.emitToUser('u1', 'reminder:due', { noteId: 'n1' }));
    service.emitToUser('u1', 'reminder:due', { noteId: 'n2' });

    expect(io.to).to.have.always.been.calledWithExactly('user:u1');
    expect(room.emit.args).to.deep.equal([
      ['reminder:due', { noteId: 'n1' }, { clientId: CLIENT_ID }],
      ['reminder:due', { noteId: 'n2' }, { clientId: null }],
    ]);
  });

  it('closes the sockets of the user, sparing the tab that asked', () => {
    const { io, room, service } = setup();
    service.disconnectUser('u1');
    expect(room.except).to.not.have.been.called;
    asClient(() => service.disconnectUser('u1'));
    expect(room.except).to.have.been.calledOnceWithExactly(`client:${CLIENT_ID}`);
    expect(io.in).to.have.always.been.calledWithExactly('user:u1');
    expect(room.disconnectSockets).to.have.been.calledTwice.and.always.calledWithExactly(true);
  });

  it('noRealtime does nothing', () => {
    expect(noRealtime.emitToUser('u1', 'notes:changed', {})).to.equal(undefined);
    expect(noRealtime.disconnectUser('u1')).to.equal(undefined);
  });
});

describe('services tell the other tabs', () => {
  const note = buildNoteRecord();
  const label = { id: newId(), name: 'Work' };

  function noteSetup(found = true): { service: NoteService; emitToUser: sinon.SinonStub } {
    const result = found ? note : null;
    const notes = {
      findByIdForUser: sinon.stub().resolves(result),
      create: sinon.stub().resolves(note),
      updateForUser: sinon.stub().resolves(result),
      setStateForUser: sinon.stub().resolves(result),
      restoreForUser: sinon.stub().resolves(result),
      setLabelsForUser: sinon.stub().resolves(result),
      setChecklistItemForUser: sinon.stub().resolves(result),
      setReminderForUser: sinon.stub().resolves(result),
      deleteTrashedForUser: sinon.stub().resolves(found ? { count: 1, files: [] } : null),
      deleteAllTrashedByUser: sinon.stub().resolves({ count: found ? 2 : 0, files: [] }),
      reorderForUser: sinon.stub().resolves(found),
    };
    const emitToUser = sinon.stub();
    const service = createNoteService({
      notes: notes as unknown as NoteRepository,
      labels: { countOwnedByUser: sinon.stub().resolves(1) },
      trashRetentionDays: 30,
      realtime: { emitToUser },
    });
    return { service, emitToUser };
  }

  const items = [{ id: note.id, position: 3 }];
  const later = new Date(Date.now() + 24 * 60 * 60_000);
  const cases: [string, (service: NoteService) => Promise<unknown>, string, object][] = [
    ['create', (s) => s.create(userId, { title: 'A', content: '' }), 'note:created', { note }],
    ['copy', (s) => s.copy(userId, note.id), 'note:created', { note }],
    ['update', (s) => s.update(userId, note.id, { title: 'B' }), 'note:updated', { note }],
    ['colour', (s) => s.update(userId, note.id, { color: 'red' }), 'note:updated', { note }],
    ['pin', (s) => s.setPinned(userId, note.id, true), 'note:updated', { note }],
    ['archive', (s) => s.archive(userId, note.id), 'note:updated', { note }],
    ['unarchive', (s) => s.unarchive(userId, note.id), 'note:updated', { note }],
    ['setLabels', (s) => s.setLabels(userId, note.id, [label.id]), 'note:updated', { note }],
    ['tick', (s) => s.setChecklistItem(userId, note.id, 'i', true), 'note:updated', { note }],
    ['setReminder', (s) => s.setReminder(userId, note.id, later), 'note:updated', { note }],
    ['clearReminder', (s) => s.clearReminder(userId, note.id), 'note:updated', { note }],
    ['restore', (s) => s.restore(userId, note.id), 'note:restored', { note }],
    ['reorder', (s) => s.reorder(userId, items), 'notes:reordered', { items }],
    [
      'trash',
      (s) => s.trash(userId, note.id),
      'note:deleted',
      { noteId: note.id, permanent: false },
    ],
    [
      'deletePermanently',
      (s) => s.deletePermanently(userId, note.id),
      'note:deleted',
      { noteId: note.id, permanent: true },
    ],
    ['emptyTrash', (s) => s.emptyTrash(userId), 'notes:changed', {}],
  ];

  for (const [name, run, event, payload] of cases) {
    it(`note service: ${name} -> ${event}`, async () => {
      const { service, emitToUser } = noteSetup();
      await run(service);
      expect(emitToUser).to.have.been.calledOnceWithExactly(userId, event, payload);
    });

    if (['create', 'copy'].includes(name)) continue;
    it(`note service: ${name} says nothing when nothing changed`, async () => {
      const { service, emitToUser } = noteSetup(false);
      await run(service).catch(() => undefined);
      expect(emitToUser).to.not.have.been.called;
    });
  }

  it('label service: create, rename and remove', async () => {
    const labels = {
      countByUser: sinon.stub().resolves(0),
      create: sinon.stub().resolves(label),
      renameForUser: sinon.stub().resolves(label),
      deleteForUser: sinon.stub().resolves(true),
      findAllByUser: sinon.stub(),
      countOwnedByUser: sinon.stub(),
      deleteAllByUser: sinon.stub(),
    };
    const emitToUser = sinon.stub();
    const service = createLabelService({
      labels,
      notes: { removeLabelFromAll: sinon.stub().resolves(4) },
      realtime: { emitToUser },
    });
    await service.create(userId, 'Work');
    await service.rename(userId, label.id, 'Work');
    expect(await service.remove(userId, label.id)).to.equal(4);
    expect(emitToUser.args).to.deep.equal([
      [userId, 'label:changed', { action: 'created', label }],
      [userId, 'label:changed', { action: 'renamed', label }],
      [userId, 'label:changed', { action: 'deleted', labelId: label.id }],
    ]);
  });

  it('import: the labels it created, then the notes as a whole', async () => {
    const emitToUser = sinon.stub();
    const service = createTransferService({
      notes: {
        findByIdForUser: sinon.stub(),
        findAllForExport: sinon.stub(),
        importForUser: sinon.stub().resolves(1),
      },
      labels: {
        findAllByUser: sinon.stub().resolves([]),
        create: sinon.stub().resolves(label),
      },
      realtime: { emitToUser },
    });
    const file = JSON.stringify({ version: 1, notes: [{ title: 'A', labels: ['Work'] }] });
    await service.importNotes(userId, Buffer.from(file));
    expect(emitToUser.args).to.deep.equal([
      [userId, 'label:changed', { action: 'created', label }],
      [userId, 'notes:changed', {}],
    ]);
  });

  it('user service: a new password and deleting the account close the sockets', async () => {
    const user = buildUserRecord();
    const disconnectUser = sinon.stub();
    const compare = sinon.stub().resolves(true);
    const service = createUserService({
      users: {
        findById: sinon.stub(),
        findByIdWithPassword: sinon.stub().resolves({ ...user, passwordHash: 'x' }),
        updateById: sinon.stub(),
        updatePreferences: sinon.stub(),
        changePassword: sinon.stub().resolves(user),
        deleteById: sinon.stub().resolves(true),
      },
      notes: {
        getStatsForUser: sinon.stub(),
        deleteAllByUser: sinon.stub().resolves({ count: 0, files: [] }),
      },
      labels: { countByUser: sinon.stub(), deleteAllByUser: sinon.stub().resolves(0) },
      authTokens: {
        deleteAllByUser: sinon.stub().resolves(0),
        deleteUnused: sinon.stub().resolves(),
      },
      passwords: { hash: sinon.stub().resolves('y'), compare },
      tokens: { sign: sinon.stub().returns('jwt') },
      realtime: { disconnectUser },
    });
    await service.changePassword(user.id, { currentPassword: 'a', newPassword: 'b' });
    await service.deleteAccount(user.id, { password: 'a' });
    expect(disconnectUser).to.have.been.calledTwice.and.always.calledWithExactly(user.id);

    compare.resolves(false);
    await service.deleteAccount(user.id, { password: 'wrong' }).catch(() => undefined);
    expect(disconnectUser).to.have.been.calledTwice;
  });
});
