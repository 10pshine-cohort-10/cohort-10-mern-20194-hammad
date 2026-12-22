import { expect } from 'chai';
import request from 'supertest';
import { createApp } from '../../src/app';
import { DEMO_NOTES, DEMO_USER, seedDemoData } from '../../src/db/demoSeed';
import { Note } from '../../src/models/note.model';
import { User } from '../../src/models/user.model';
import { createNoteRepository } from '../../src/repositories/note.repository';
import { createUserRepository } from '../../src/repositories/user.repository';
import { createNoteService } from '../../src/services/note.service';
import type { ApiSuccess } from '../../src/types/api';
import type { NoteRecord, Page } from '../../src/types/note';
import { createPasswordHasher } from '../../src/utils/password';
import { useMemoryDb } from '../helpers/memoryDb';

describe('demo seed (integration)', () => {
  useMemoryDb();

  function runSeed(): ReturnType<typeof seedDemoData> {
    const notes = createNoteRepository(Note);
    return seedDemoData({
      users: createUserRepository(User),
      notes,
      noteService: createNoteService({ notes, trashRetentionDays: 30 }),
      passwords: createPasswordHasher(4),
    });
  }

  it('is idempotent and the demo account can log in and see its notes', async () => {
    await User.init();
    const first = await runSeed();
    const second = await runSeed();

    expect(first.createdUser).to.equal(true);
    expect(second).to.include({
      userId: first.userId,
      createdUser: false,
      removedNotes: DEMO_NOTES.length,
    });
    expect(await User.countDocuments()).to.equal(1);
    expect(await Note.countDocuments()).to.equal(DEMO_NOTES.length);

    const agent = request.agent(createApp());
    await agent
      .post('/api/auth/login')
      .send({ email: DEMO_USER.email, password: DEMO_USER.password })
      .expect(200);
    const res = await agent.get('/api/notes').expect(200);
    const page = (res.body as ApiSuccess<Page<NoteRecord>>).data;

    expect(page.items).to.have.length(DEMO_NOTES.length);
    expect(page.items[0]?.title).to.equal(DEMO_NOTES[0]?.title);
  });
});
