import SwaggerParser from '@apidevtools/swagger-parser';
import Ajv, { type ValidateFunction } from 'ajv';
import { expect } from 'chai';
import type { Router } from 'express';
import sinon from 'sinon';
import request, { type Response } from 'supertest';
import { createApp } from '../../src/app';
import { openApiDocument } from '../../src/config/swagger';
import { createContainer } from '../../src/container';
import { createApiRouter } from '../../src/routes';
import type { ApiErrorBody, ApiSuccess } from '../../src/types/api';
import { buildRegisterInput, newId } from '../helpers/factories';
import { fakeStorage, SAMPLES } from '../helpers/files';
import { useMemoryDb } from '../helpers/memoryDb';

interface Operation {
  tags: string[];
  summary: string;
  security?: unknown[];
  responses: Record<string, { $ref?: string; content?: Record<string, { schema: object }> }>;
}
interface Document {
  paths: Record<string, Record<string, Operation>>;
}
interface Layer {
  route?: { path: string; methods: Record<string, boolean> };
  regexp: RegExp;
  handle: Partial<Router>;
}

const document = openApiDocument() as Document;
const operations = Object.entries(document.paths).flatMap(([path, methods]) =>
  Object.entries(methods).map(([method, operation]) => ({ path, method, operation })),
);

/** "get /notes/{id}" for every route of a router and the routers in it. */
function routesOf(router: Partial<Router>, prefix = ''): string[] {
  return ((router.stack ?? []) as unknown as Layer[]).flatMap((layer) => {
    if (layer.route) {
      const path = (prefix + layer.route.path).replace(/\/$/, '').replace(/:(\w+)/g, '{$1}');
      return Object.keys(layer.route.methods).map((method) => `${method} ${path}`);
    }
    // Express 4 keeps only the pattern of a mounted path: ^\/notes\/?(?=\/|$)
    const mounted = /^\^\\(\/[\w-]+)/.exec(layer.regexp.source)?.[1] ?? '';
    return routesOf(layer.handle, prefix + mounted);
  });
}

describe('API documentation (integration)', () => {
  const app = createApp();

  it('serves a valid OpenAPI document', async () => {
    const res = await request(app).get('/api/docs.json').expect(200);
    // Fails on anything invalid, such as a $ref to nothing. It changes what it is given.
    await SwaggerParser.validate(structuredClone(res.body) as never);
    expect((res.body as { openapi: string }).openapi).to.match(/^3\./);
  });

  it('serves Swagger UI, within the content security policy', async () => {
    const page = await request(app).get('/api/docs/').expect(200);
    expect(page.headers['content-type']).to.match(/html/);
    expect(page.text).to.include('Inkwell API');
    // Scripts come from files: the policy refuses inline ones.
    expect(page.text).to.not.match(/<script(?![^>]*src=)[^>]*>\s*\S/);
    const init = await request(app).get('/api/docs/swagger-ui-init.js').expect(200);
    expect(init.text).to.include('/api/docs.json');
  });

  it('can be turned off', async () => {
    const without = createApp(createContainer({ docs: false }));
    await request(without).get('/api/docs.json').expect(404);
    await request(without).get('/api/docs/').expect(404);
  });

  it('describes every route, and no others', () => {
    const routes = routesOf(createApiRouter(createContainer({ docs: false })));
    expect(routes).to.have.length.greaterThan(35);
    expect(operations.map(({ method, path }) => `${method} ${path}`)).to.have.members(routes);
  });

  for (const { path, method, operation } of operations) {
    const isPublic = operation.security?.length === 0;
    it(`${method} ${path} ${isPublic ? 'works without' : 'needs'} a session, as documented`, async () => {
      expect(operation.tags).to.have.length(1);
      expect(operation.summary).to.be.a('string');
      expect(Object.keys(operation.responses)).to.satisfy((codes: string[]) =>
        codes.some((code) => code.startsWith('2')),
      );
      const url = `/api${path.replace(/\{\w+\}/g, newId())}`;
      const res = await request(app)[method as 'get'](url);
      const { error } = res.body as Partial<ApiErrorBody>;
      if (isPublic) expect(error?.code).to.not.equal('AUTH_REQUIRED');
      else expect(error?.code).to.equal('AUTH_REQUIRED');
    });
  }
});

describe('API documentation against real answers (integration)', () => {
  const ai = { askJson: sinon.stub(), chat: sinon.stub() };
  const app = createApp(createContainer({ ai: ai, files: fakeStorage() }));
  const ajv = new Ajv({ strict: false, validateFormats: false });
  ajv.addSchema(document, 'api');
  const seen = new Set<string>();

  useMemoryDb();

  /** Fails unless the operation documents this status with a schema that the body fits. */
  function fits(method: string, path: string, res: Response): Response {
    const name = `${method} ${path} ${res.status}`;
    const documented = document.paths[path]?.[method]?.responses[res.status];
    expect(documented, `${name} is not documented`).to.be.an('object');
    const key = (text: string): string => text.replaceAll('~', '~0').replaceAll('/', '~1');
    const at = documented?.$ref ?? `#/paths/${key(path)}/${method}/responses/${res.status}`;
    const pointer = encodeURI(`${at}/content/${key('application/json')}/schema`);
    const validate = ajv.getSchema(`api${pointer}`) as ValidateFunction | undefined;
    expect(validate, `${name} has no schema`).to.be.a('function');
    expect(validate?.(res.body), `${name}: ${ajv.errorsText(validate?.errors)}`).to.equal(true);
    seen.add(`${method} ${path}`);
    return res;
  }

  it('every kind of answer has the documented shape', async () => {
    const agent = request.agent(app);
    const input = buildRegisterInput();
    const { email, password } = input;
    const dataOf = <T>(res: Response): T => (res.body as ApiSuccess<T>).data;
    const noteOf = (res: Response) =>
      dataOf<{ note: { id: string; checklist: { id: string }[] } }>(res).note;

    fits('get', '/health', await agent.get('/api/health'));
    fits('post', '/auth/register', await agent.post('/api/auth/register').send({}));
    fits('post', '/auth/register', await agent.post('/api/auth/register').send(input));
    fits('post', '/auth/register', await agent.post('/api/auth/register').send(input));
    fits(
      'post',
      '/auth/login',
      await request(app).post('/api/auth/login').send({ email, password: 'wrong' }),
    );
    fits('post', '/auth/login', await agent.post('/api/auth/login').send({ email, password }));
    fits('get', '/auth/me', await agent.get('/api/auth/me'));
    fits('get', '/auth/me', await request(app).get('/api/auth/me'));
    fits('get', '/auth/verify-email', await agent.get('/api/auth/verify-email?token=x'));
    fits('post', '/auth/resend-verification', await agent.post('/api/auth/resend-verification'));
    fits(
      'post',
      '/auth/forgot-password',
      await agent.post('/api/auth/forgot-password').send({ email }),
    );

    const label = fits('post', '/labels', await agent.post('/api/labels').send({ name: 'Work' }));
    const labelId = dataOf<{ label: { id: string } }>(label).label.id;
    fits('post', '/labels', await agent.post('/api/labels').send({ name: 'work' }));
    fits('get', '/labels', await agent.get('/api/labels'));
    fits(
      'patch',
      '/labels/{id}',
      await agent.patch(`/api/labels/${labelId}`).send({ name: 'Office' }),
    );

    const created = await agent.post('/api/notes').send({
      title: 'List',
      type: 'checklist',
      checklist: [{ text: 'Milk' }],
      labelIds: [labelId],
    });
    const note = noteOf(fits('post', '/notes', created));
    const url = `/api/notes/${note.id}`;
    fits('post', '/notes', await agent.post('/api/notes').send({}));
    fits('get', '/notes', await agent.get('/api/notes'));
    fits('get', '/notes', await agent.get('/api/notes?page=0'));
    fits('get', '/notes/{id}', await agent.get(`/api/notes/${newId()}`));
    fits('patch', '/notes/{id}', await agent.patch(url).send({ color: 'teal' }));
    fits('patch', '/notes/{id}/pin', await agent.patch(`${url}/pin`).send({ isPinned: true }));
    fits(
      'patch',
      '/notes/{id}/checklist/{itemId}',
      await agent.patch(`${url}/checklist/${note.checklist[0]?.id}`).send({ isChecked: true }),
    );
    fits(
      'put',
      '/notes/{id}/reminder',
      await agent.put(`${url}/reminder`).send({ reminderAt: '2001-01-01T00:00:00Z' }),
    );
    const reminderAt = new Date(Date.now() + 3_600_000).toISOString();
    fits('put', '/notes/{id}/reminder', await agent.put(`${url}/reminder`).send({ reminderAt }));
    fits('delete', '/notes/{id}/reminder', await agent.delete(`${url}/reminder`));
    fits(
      'put',
      '/notes/{id}/labels',
      await agent.put(`${url}/labels`).send({ labelIds: [newId()] }),
    );
    fits('get', '/notes/reminders/due', await agent.get('/api/notes/reminders/due'));
    fits(
      'patch',
      '/notes/reorder',
      await agent.patch('/api/notes/reorder').send([{ id: note.id, position: 3 }]),
    );
    fits('post', '/notes/{id}/copy', await agent.post(`${url}/copy`));

    const attached = await agent
      .post(`${url}/attachments`)
      .attach('file', SAMPLES.pdf, 'tickets.pdf');
    fits('post', '/notes/{id}/attachments', attached);
    fits('post', '/notes/{id}/attachments', await agent.post(`${url}/attachments`));
    const attId = dataOf<{ note: { attachments: { id: string }[] } }>(attached).note.attachments[0]
      ?.id;
    fits(
      'delete',
      '/notes/{id}/attachments/{attId}',
      await agent.delete(`${url}/attachments/${attId}`),
    );

    const file = fits('get', '/notes/export', await agent.get('/api/notes/export'));
    fits('get', '/notes/{id}/export', await agent.get(`${url}/export?format=json`));
    const upload = (content: string): request.Test =>
      agent.post('/api/notes/import').attach('file', Buffer.from(content), 'notes.json');
    fits('post', '/notes/import', await upload(file.text));
    fits('post', '/notes/import', await upload('{}'));

    fits('patch', '/notes/{id}/restore', await agent.patch(`${url}/restore`));
    fits('patch', '/notes/{id}/archive', await agent.patch(`${url}/archive`));
    fits('delete', '/notes/{id}', await agent.delete(url));
    fits('patch', '/notes/{id}/unarchive', await agent.patch(`${url}/unarchive`));
    fits('get', '/notes', await agent.get('/api/notes?view=trash'));
    fits('delete', '/notes/{id}/permanent', await agent.delete(`${url}/permanent`));
    fits('delete', '/notes/trash', await agent.delete('/api/notes/trash'));
    fits('delete', '/labels/{id}', await agent.delete(`/api/labels/${labelId}`));

    const content = '<p>Milk and eggs</p>';
    ai.askJson.resolves({ title: 'Shopping' });
    fits('post', '/ai/title', await agent.post('/api/ai/title').send({ content }));
    fits('post', '/ai/title', await agent.post('/api/ai/title').send({ content: '' }));
    ai.chat.resolves({ content: 'Hello!', toolCalls: [] });
    fits(
      'post',
      '/ai/assistant',
      await agent.post('/api/ai/assistant').send({ messages: [{ role: 'user', content: 'Hi' }] }),
    );

    fits(
      'post',
      '/users/me/avatar',
      await agent.post('/api/users/me/avatar').attach('file', SAMPLES.png, 'me.png'),
    );
    fits('delete', '/users/me/avatar', await agent.delete('/api/users/me/avatar'));
    fits('get', '/users/me', await agent.get('/api/users/me'));
    fits('patch', '/users/me', await agent.patch('/api/users/me').send({ name: 'Grace' }));
    fits('get', '/users/me/stats', await agent.get('/api/users/me/stats'));
    fits(
      'patch',
      '/users/me/preferences',
      await agent.patch('/api/users/me/preferences').send({ theme: 'dark' }),
    );
    fits(
      'patch',
      '/users/me/password',
      await agent
        .patch('/api/users/me/password')
        .send({ currentPassword: password, newPassword: 'notes5ever' }),
    );
    fits('delete', '/users/me', await agent.delete('/api/users/me').send({ password: 'wrong' }));
    fits(
      'delete',
      '/users/me',
      await agent.delete('/api/users/me').send({ password: 'notes5ever' }),
    );
    fits('post', '/auth/logout', await agent.post('/api/auth/logout'));

    const missing = operations.map(({ method, path }) => `${method} ${path}`);
    expect(missing.filter((name) => !seen.has(name))).to.have.members([
      'post /auth/reset-password',
      'post /ai/grammar',
      'post /ai/tags',
    ]);
  });
});
