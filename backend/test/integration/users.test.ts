import { expect } from 'chai';
import { Types } from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/app';
import { Label } from '../../src/models/label.model';
import { Note } from '../../src/models/note.model';
import { User } from '../../src/models/user.model';
import type { ApiErrorBody, ApiSuccess } from '../../src/types/api';
import type { UserStats } from '../../src/types/note';
import type { PublicUser } from '../../src/types/user';
import { buildRegisterInput } from '../helpers/factories';
import { useMemoryDb } from '../helpers/memoryDb';

type Agent = ReturnType<typeof request.agent>;
type UserBody = ApiSuccess<{ user: PublicUser }>;

describe('Users API (integration)', () => {
  const app = createApp();

  useMemoryDb();

  async function signUp(): Promise<{
    agent: Agent;
    id: string;
    email: string;
    password: string;
  }> {
    const agent = request.agent(app);
    const input = buildRegisterInput();
    const res = await agent.post('/api/auth/register').send(input).expect(201);
    const { id } = (res.body as UserBody).data.user;
    return { agent, id, email: input.email, password: input.password };
  }

  const errorOf = (res: request.Response): ApiErrorBody['error'] =>
    (res.body as ApiErrorBody).error;

  it('requires a session for every route', async () => {
    for (const res of [
      await request(app).get('/api/users/me'),
      await request(app).patch('/api/users/me').send({ name: 'Al' }),
      await request(app).delete('/api/users/me').send({ password: 'x' }),
      await request(app).get('/api/users/me/stats'),
      await request(app).patch('/api/users/me/preferences').send({ theme: 'dark' }),
      await request(app).patch('/api/users/me/password').send({}),
    ]) {
      expect(res.status).to.equal(401);
    }
  });

  it('reads the profile and updates only the name', async () => {
    const { agent, email } = await signUp();

    await agent
      .patch('/api/users/me')
      .send({ name: '  Grace Hopper ', email: 'other@example.test', tokenVersion: 7 })
      .expect(200);

    const res = await agent.get('/api/users/me').expect(200);
    const { user } = (res.body as UserBody).data;
    expect(user).to.include({ name: 'Grace Hopper', email });
    expect(user).to.not.have.any.keys('passwordHash', 'tokenVersion');

    const bad = await agent.patch('/api/users/me').send({ name: 'A' }).expect(400);
    expect(errorOf(bad).details[0]?.field).to.equal('name');
  });

  it('saves each preference on its own, for this user only', async () => {
    const { agent, email, password } = await signUp();
    const other = await signUp();
    const preferences = async (from: Agent): Promise<unknown> =>
      ((await from.get('/api/auth/me').expect(200)).body as UserBody).data.user.preferences;
    expect(await preferences(agent)).to.deep.equal({ theme: 'system', viewMode: 'grid' });

    await agent.patch('/api/users/me/preferences').send({ theme: 'dark' }).expect(200);
    const res = await agent
      .patch('/api/users/me/preferences')
      .send({ viewMode: 'list' })
      .expect(200);
    expect((res.body as UserBody).data.user.preferences).to.deep.equal({
      theme: 'dark',
      viewMode: 'list',
    });

    // Another device gets them at login; another user doesn't.
    const login = await request(app).post('/api/auth/login').send({ email, password }).expect(200);
    expect((login.body as UserBody).data.user.preferences).to.deep.equal({
      theme: 'dark',
      viewMode: 'list',
    });
    expect(await preferences(other.agent)).to.deep.equal({ theme: 'system', viewMode: 'grid' });

    const bad = await agent.patch('/api/users/me/preferences').send({ theme: 'neon' }).expect(400);
    expect(errorOf(bad).details[0]?.field).to.equal('theme');
    await agent.patch('/api/users/me/preferences').send({}).expect(400);
  });

  it('counts only the user’s own notes and labels, keeping trashed notes apart', async () => {
    const { agent, id } = await signUp();
    const other = await signUp();
    const [work, home, old] = [new Types.ObjectId(), new Types.ObjectId(), new Types.ObjectId()];
    const now = new Date();

    const empty = await agent.get('/api/users/me/stats').expect(200);
    expect((empty.body as ApiSuccess<{ stats: UserStats }>).data.stats).to.deep.equal({
      total: 0,
      pinned: 0,
      archived: 0,
      trashed: 0,
      labels: 0,
      reminders: 0,
      checklists: 0,
    });

    await Label.create([
      { user: id, name: 'Work' },
      { user: id, name: 'Home' },
      { user: other.id, name: 'Theirs' },
    ]);
    await Note.create([
      { user: id, isPinned: true, labels: [work, home] },
      { user: id, isArchived: true, labels: [work], reminderAt: now },
      { user: id, type: 'checklist', reminderAt: now, reminderSentAt: now },
      { user: id, isPinned: true, trashedAt: now, labels: [old], reminderAt: now },
      { user: other.id, isPinned: true },
    ]);

    const res = await agent.get('/api/users/me/stats').expect(200);
    expect((res.body as ApiSuccess<{ stats: UserStats }>).data.stats).to.deep.equal({
      total: 3,
      pinned: 1,
      archived: 1,
      trashed: 1,
      labels: 2,
      reminders: 1,
      checklists: 1,
    });
  });

  it('changing the password keeps this session and ends the others', async () => {
    const { agent, email, password } = await signUp();
    const otherDevice = request.agent(app);
    await otherDevice.post('/api/auth/login').send({ email, password }).expect(200);

    const wrong = await agent
      .patch('/api/users/me/password')
      .send({ currentPassword: 'wrong-pass1', newPassword: 'brand-new-1' })
      .expect(400);
    expect(errorOf(wrong)).to.include({ code: 'INVALID_PASSWORD' });
    expect(errorOf(wrong).details[0]?.field).to.equal('currentPassword');

    await agent
      .patch('/api/users/me/password')
      .send({ currentPassword: password, newPassword: 'brand-new-1' })
      .expect(200);

    await agent.get('/api/auth/me').expect(200);
    const revoked = await otherDevice.get('/api/auth/me').expect(401);
    expect(errorOf(revoked).code).to.equal('SESSION_REVOKED');
    await request(app).post('/api/auth/login').send({ email, password }).expect(401);
    await request(app).post('/api/auth/login').send({ email, password: 'brand-new-1' }).expect(200);
  });

  it('deletes the account with its notes and labels, and nobody else’s', async () => {
    const { agent, id, email, password } = await signUp();
    const other = await signUp();
    await agent.post('/api/notes').send({ title: 'Mine' }).expect(201);
    await agent.post('/api/labels').send({ name: 'Mine' }).expect(201);
    await other.agent.post('/api/notes').send({ title: 'Theirs' }).expect(201);
    await other.agent.post('/api/labels').send({ name: 'Theirs' }).expect(201);

    await agent.delete('/api/users/me').send({ password: 'wrong-pass1' }).expect(400);
    expect(await Note.countDocuments({ user: id })).to.equal(1);

    await agent.delete('/api/users/me').send({ password }).expect(200);

    expect(await User.countDocuments({ _id: id })).to.equal(0);
    expect(await Note.countDocuments({ user: id })).to.equal(0);
    expect(await Note.countDocuments({ user: other.id })).to.equal(1);
    expect(await Label.countDocuments({ user: id })).to.equal(0);
    expect(await Label.countDocuments({ user: other.id })).to.equal(1);
    await agent.get('/api/auth/me').expect(401);
    await request(app).post('/api/auth/login').send({ email, password }).expect(401);
  });
});
