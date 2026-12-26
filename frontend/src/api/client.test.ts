import {
  AxiosError,
  AxiosHeaders,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import { api, ApiRequestError, normalizeError, setUnauthorizedHandler, writes } from './client';

/** An axios adapter that answers like the server would, without any network. */
function respond(status: number, data: unknown): AxiosAdapter {
  return (config: InternalAxiosRequestConfig) => {
    const response: AxiosResponse = {
      data,
      status,
      statusText: String(status),
      headers: {},
      config,
    };
    if (status >= 400) {
      return Promise.reject(
        new AxiosError(`HTTP ${status}`, AxiosError.ERR_BAD_RESPONSE, config, null, response),
      );
    }
    return Promise.resolve(response);
  };
}

function failWith(code: string): AxiosAdapter {
  return (config) => Promise.reject(new AxiosError('failed', code, config));
}

const errorBody = (code: string, message: string) => ({
  success: false,
  error: { code, message, details: [{ field: 'email', message: 'Taken' }] },
  requestId: 'req-1',
});

describe('api client', () => {
  afterEach(() => setUnauthorizedHandler(null));

  it('unwraps { success, data } and returns data', async () => {
    const user = await api.get<{ id: string }>('/auth/me', {
      adapter: respond(200, { success: true, data: { id: 'u1' } }),
    });
    expect(user).toEqual({ id: 'u1' });
  });

  it('ask sends a POST that does not count as a change', async () => {
    const before = writes.count();
    let busy = true;
    const adapter: AxiosAdapter = (config) => {
      busy = writes.busy();
      expect(config.method).toBe('post');
      return respond(200, { success: true, data: { title: 'Hi' } })(config);
    };
    await expect(api.ask('/ai/title', { content: 'x' }, { adapter })).resolves.toEqual({
      title: 'Hi',
    });
    expect(busy).toBe(false);
    expect(writes.count()).toBe(before);

    await api.post('/x', {}, { adapter });
    expect(busy).toBe(true);
    expect(writes.count()).toBe(before + 1);
  });

  it('download gives the text as sent, even JSON, and the name', async () => {
    const adapter: AxiosAdapter = async (config) => ({
      ...(await respond(200, '{"version":1}')(config)),
      headers: new AxiosHeaders({ 'Content-Disposition': 'attachment; filename="a.json"' }),
    });
    await expect(api.download('/x', { adapter })).resolves.toEqual({
      text: '{"version":1}',
      filename: 'a.json',
    });
  });

  it('download reads the error out of a text answer', async () => {
    const text = JSON.stringify(errorBody('NOTE_NOT_FOUND', 'Note not found'));
    await expect(api.download('/x', { adapter: respond(404, text) })).rejects.toMatchObject({
      code: 'NOTE_NOT_FOUND',
      status: 404,
    });
    await expect(api.download('/x', { adapter: respond(502, '<html>') })).rejects.toMatchObject({
      code: 'UNKNOWN_ERROR',
      status: 502,
    });
  });

  it('upload sends the file as a form, not as JSON', async () => {
    let sent: unknown;
    const adapter: AxiosAdapter = (config) => {
      sent = config.data;
      return respond(200, { success: true, data: { imported: 1 } })(config);
    };
    const file = new File(['{}'], 'notes.json');
    await expect(api.upload('/x', file, { adapter })).resolves.toEqual({ imported: 1 });
    expect(sent).toBeInstanceOf(FormData);
    expect((sent as FormData).get('file')).toMatchObject({ name: 'notes.json' });
  });

  it('sends the body and method for post/patch/put/delete', async () => {
    const seen: { method?: string; data?: unknown }[] = [];
    const adapter: AxiosAdapter = (config) => {
      seen.push({ method: config.method, data: config.data as unknown });
      return respond(200, { success: true, data: null })(config);
    };

    await api.post('/x', { a: 1 }, { adapter });
    await api.patch('/x', { b: 2 }, { adapter });
    await api.put('/x', { c: 3 }, { adapter });
    await api.delete('/x', { adapter });

    expect(seen.map((s) => s.method)).toEqual(['post', 'patch', 'put', 'delete']);
    expect(seen[0]?.data).toBe(JSON.stringify({ a: 1 }));
  });

  it('turns a server error body into an ApiRequestError with code, details and status', async () => {
    const promise = api.post(
      '/auth/register',
      {},
      {
        adapter: respond(409, errorBody('EMAIL_TAKEN', 'Already registered')),
      },
    );

    await expect(promise).rejects.toBeInstanceOf(ApiRequestError);
    await expect(promise).rejects.toMatchObject({
      code: 'EMAIL_TAKEN',
      message: 'Already registered',
      status: 409,
      requestId: 'req-1',
      details: [{ field: 'email', message: 'Taken' }],
    });
  });

  it('calls the unauthorized handler on a 401, and only then', async () => {
    const handler = jest.fn();
    setUnauthorizedHandler(handler);

    await expect(
      api.get('/x', { adapter: respond(400, errorBody('VALIDATION_ERROR', 'Bad')) }),
    ).rejects.toThrow('Bad');
    expect(handler).not.toHaveBeenCalled();

    await expect(
      api.get('/auth/me', { adapter: respond(401, errorBody('AUTH_REQUIRED', 'Log in')) }),
    ).rejects.toThrow('Log in');
    expect(handler).toHaveBeenCalledWith(expect.objectContaining({ code: 'AUTH_REQUIRED' }));
  });

  it('reports a network failure and a timeout with friendly messages', async () => {
    await expect(
      api.get('/x', { adapter: failWith(AxiosError.ERR_NETWORK) }),
    ).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 0 });
    await expect(
      api.get('/x', { adapter: failWith(AxiosError.ECONNABORTED) }),
    ).rejects.toMatchObject({ code: 'TIMEOUT' });
  });

  describe('normalizeError', () => {
    it('handles a non-JSON error response', () => {
      const config = { headers: new AxiosHeaders() } as InternalAxiosRequestConfig;
      const err = new AxiosError('bad gateway', 'ERR_BAD_RESPONSE', config, null, {
        data: '<html>Bad gateway</html>',
        status: 502,
        statusText: 'Bad Gateway',
        headers: {},
        config,
      });
      expect(normalizeError(err)).toMatchObject({ code: 'UNKNOWN_ERROR', status: 502 });
    });

    it('handles plain errors and non-errors, and passes ApiRequestErrors through', () => {
      expect(normalizeError(new Error('oops')).message).toBe('oops');
      expect(normalizeError('weird').message).toBe('Something went wrong');
      const existing = new ApiRequestError({ code: 'X', message: 'x', details: [], status: 1 });
      expect(normalizeError(existing)).toBe(existing);
    });
  });
});
