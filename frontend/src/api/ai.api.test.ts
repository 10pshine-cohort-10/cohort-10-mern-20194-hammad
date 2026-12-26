import { aiApi } from './ai.api';
import { api } from './client';

jest.mock('./client', () => ({ api: { ask: jest.fn() } }));
const ask = jest.mocked(api).ask;
const config = { timeout: 20_000 };

describe('aiApi', () => {
  afterEach(() => jest.resetAllMocks());

  it('sends the text and unwraps the answers', async () => {
    ask.mockResolvedValueOnce({ title: 'Trip' });
    await expect(aiApi.title('<p>x</p>')).resolves.toBe('Trip');
    expect(ask).toHaveBeenLastCalledWith('/ai/title', { content: '<p>x</p>' }, config);

    const fixed = { content: '<p>y</p>', changed: true };
    ask.mockResolvedValueOnce(fixed);
    await expect(aiApi.grammar('<p>x</p>')).resolves.toEqual(fixed);
    expect(ask).toHaveBeenLastCalledWith('/ai/grammar', { content: '<p>x</p>' }, config);

    const input = { title: 'T', content: '', labelIds: [] };
    ask.mockResolvedValueOnce({ labels: [{ id: null, name: 'Food' }] });
    await expect(aiApi.tags(input)).resolves.toEqual([{ id: null, name: 'Food' }]);
    expect(ask).toHaveBeenLastCalledWith('/ai/tags', input, config);
  });
});
