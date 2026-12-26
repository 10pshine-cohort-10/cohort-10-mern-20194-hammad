import { expect } from 'chai';
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import sinon from 'sinon';
import { io as connect, type Socket } from 'socket.io-client';
import request from 'supertest';
import { createApp } from '../../src/app';
import { createContainer } from '../../src/container';
import { createRealtimeService } from '../../src/services/realtime.service';
import {
  authenticateSockets,
  createSocketServer,
  type RealtimeServer,
} from '../../src/sockets/socketServer';
import { buildRegisterInput } from '../helpers/factories';
import { useMemoryDb } from '../helpers/memoryDb';
import { mockLogger } from '../helpers/mockReqRes';

const CLIENT_URL = 'http://localhost:5173';
const RECHECK_MS = 100;

interface Session {
  cookie: string;
  password: string;
}

type Received = [event: string, payload: Record<string, unknown>, meta: { clientId: string }];
type RefusedError = Error & { data?: { code: string } };

describe('Realtime (integration)', () => {
  let server: HttpServer;
  let io: RealtimeServer;
  let url: string;
  let log: ReturnType<typeof mockLogger>;
  const clients: Socket[] = [];

  useMemoryDb();

  /** The session checks only run in the tests that ask for them. */
  async function start(recheckMs = 60_000): Promise<void> {
    log = mockLogger();
    io = createSocketServer([CLIENT_URL]);
    const container = createContainer({ realtime: createRealtimeService(io) });
    authenticateSockets(io, { authenticate: container.authenticate, log, recheckMs });
    server = createServer(createApp(container));
    io.attach(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }

  beforeEach(() => start());

  afterEach(async () => {
    clients.splice(0).forEach((client) => client.disconnect());
    await io.close();
  });

  async function register(): Promise<Session> {
    const input = buildRegisterInput();
    const res = await request(url).post('/api/auth/register').send(input).expect(201);
    const [cookie = ''] = res.get('Set-Cookie') ?? [];
    return { cookie: cookie.split(';')[0] ?? '', password: input.password };
  }

  function open(cookie?: string, clientId = 'tab-default', origin?: string): Socket {
    const client = connect(url, {
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
      auth: { clientId },
      extraHeaders: { ...(cookie && { Cookie: cookie }), ...(origin && { Origin: origin }) },
    });
    clients.push(client);
    return client;
  }

  /** Resolves when connected, or rejects with the reason it was refused. */
  function connected(client: Socket): Promise<void> {
    return new Promise((resolve, reject) => {
      client.once('connect', resolve);
      client.once('connect_error', reject);
    });
  }

  const refused = (client: Socket): Promise<RefusedError> =>
    connected(client).then(
      () => expect.fail('expected a refusal'),
      (err: RefusedError) => err,
    );

  const next = (client: Socket): Promise<Received> =>
    new Promise((resolve) => client.onAny((...args: unknown[]) => resolve(args as Received)));

  const disconnected = (client: Socket): Promise<string> =>
    new Promise((resolve) => client.once('disconnect', resolve));

  it('refuses a socket without a session, or with a bad token', async () => {
    expect((await refused(open())).data).to.deep.equal({ code: 'AUTH_REQUIRED' });
    expect((await refused(open('token=forged'))).data).to.deep.equal({ code: 'INVALID_TOKEN' });
    expect(log.warn).to.have.been.calledWithExactly({ code: 'INVALID_TOKEN' }, 'socket.refused');
    expect(log.info).to.not.have.been.called;
  });

  it('refuses another website, even with the cookie', async () => {
    const { cookie } = await register();
    const err = await refused(open(cookie, 'tab-evil-one', 'https://evil.example'));
    expect(err.data).to.equal(undefined);
    await connected(open(cookie, 'tab-good-one', CLIENT_URL));
  });

  it('refuses without details when the check itself fails', async () => {
    const other = createSocketServer([CLIENT_URL]);
    const err = new Error('db down');
    authenticateSockets(other, { authenticate: sinon.stub().rejects(err), log });
    const httpServer = createServer();
    other.attach(httpServer);
    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;

    const refusal = await refused(open('token=x'));
    expect(refusal.message).to.equal('Connection refused');
    expect(refusal.data).to.deep.equal({ code: 'INTERNAL_ERROR' });
    expect(log.error).to.have.been.calledOnceWithExactly({ err }, 'socket.auth_failed');
    await other.close();
  });

  it('tells every tab of the user, and nobody else, which tab made a change', async () => {
    const alice = await register();
    const bob = await register();
    const [phone, laptop, stranger] = [open(alice.cookie), open(alice.cookie), open(bob.cookie)];
    await Promise.all([phone, laptop, stranger].map(connected));
    const overheard = sinon.stub();
    stranger.onAny(overheard);

    const events = Promise.all([next(phone), next(laptop)]);
    await request(url)
      .post('/api/notes')
      .set('Cookie', alice.cookie)
      .set('X-Client-Id', 'tab-of-alice')
      .send({ title: 'Plan' })
      .expect(201);

    for (const [event, payload, meta] of await events) {
      expect(event).to.equal('note:created');
      expect(payload.note).to.include({ title: 'Plan' });
      expect(meta).to.deep.equal({ clientId: 'tab-of-alice' });
    }

    // Bob's own event arrives, and is the only one he ever got.
    const own = next(stranger);
    await request(url).post('/api/labels').set('Cookie', bob.cookie).send({ name: 'Mine' });
    expect((await own)[0]).to.equal('label:changed');
    expect(overheard).to.have.been.calledOnce;
  });

  it('still knows the tab after reading an uploaded file', async () => {
    const { cookie } = await register();
    const client = open(cookie);
    await connected(client);
    const event = next(client);
    const file = Buffer.from(JSON.stringify({ version: 1, notes: [{ title: 'Imported' }] }));
    await request(url)
      .post('/api/notes/import')
      .set('Cookie', cookie)
      .set('X-Client-Id', 'tab-importing')
      .attach('file', file, 'notes.json')
      .expect(200);
    expect(await event).to.deep.equal(['notes:changed', {}, { clientId: 'tab-importing' }]);
  });

  it('a new password closes the other sockets at once, but not the tab that changed it', async () => {
    const { cookie, password } = await register();
    const [mine, other] = [open(cookie, 'tab-of-mine'), open(cookie, 'tab-of-other')];
    await Promise.all([mine, other].map(connected));

    const closed = disconnected(other);
    await request(url)
      .patch('/api/users/me/password')
      .set('Cookie', cookie)
      .set('X-Client-Id', 'tab-of-mine')
      .send({ currentPassword: password, newPassword: 'another4ever' })
      .expect(200);

    // Closed by the server, on purpose.
    expect(await closed).to.equal('io server disconnect');
    expect(mine.connected).to.equal(true);
    expect((await refused(open(cookie))).data).to.deep.equal({ code: 'SESSION_REVOKED' });
  });

  it('checks open sockets again: a valid one stays, one whose session ended is closed', async () => {
    await io.close();
    await start(RECHECK_MS);
    const { cookie, password } = await register();
    const client = open(cookie);
    await connected(client);
    await new Promise((resolve) => setTimeout(resolve, RECHECK_MS * 3));
    expect(client.connected).to.equal(true);

    // The tab that changes the password is spared at first, but its cookie is the old one.
    const closed = disconnected(client);
    await request(url)
      .patch('/api/users/me/password')
      .set('Cookie', cookie)
      .set('X-Client-Id', 'tab-default')
      .send({ currentPassword: password, newPassword: 'another4ever' })
      .expect(200);
    expect(await closed).to.equal('io server disconnect');
  });
});
