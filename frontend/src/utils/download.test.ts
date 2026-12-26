import { downloadFrom, filenameFrom, saveFile } from './download';

describe('filenameFrom', () => {
  it('reads the name, preferring the encoded one', () => {
    expect(filenameFrom('attachment; filename="my-plan.md"')).toBe('my-plan.md');
    expect(
      filenameFrom(
        `attachment; filename="????.txt"; filename*=UTF-8''${encodeURIComponent('نوٹ.txt')}`,
      ),
    ).toBe('نوٹ.txt');
  });

  it('falls back when the header is missing or broken', () => {
    expect(filenameFrom(undefined)).toBe('download');
    expect(filenameFrom('attachment', 'note.txt')).toBe('note.txt');
    expect(filenameFrom(`attachment; filename="a.txt"; filename*=UTF-8''%E0%A4%A`)).toBe('a.txt');
  });
});

describe('saveFile', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('clicks a download link, then frees the file', () => {
    jest.useFakeTimers();
    // jsdom has neither function.
    const createObjectURL = jest.fn().mockReturnValue('blob:1');
    const revokeObjectURL = jest.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    let clicked: { href: string; download: string } | undefined;
    jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked = { href: this.href, download: this.download };
    });

    saveFile({ filename: 'a.txt', text: 'Hello' });

    expect(clicked).toEqual({ href: 'blob:1', download: 'a.txt' });
    expect(document.querySelector('a')).toBeNull();
    expect(revokeObjectURL).not.toHaveBeenCalled();
    jest.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:1');
  });
});

describe('downloadFrom', () => {
  const { fetch } = globalThis;
  afterEach(() => {
    globalThis.fetch = fetch;
    jest.restoreAllMocks();
  });

  it('saves the file under its own name', async () => {
    const blob = new Blob(['x']);
    const createObjectURL = jest.fn().mockReturnValue('blob:2');
    Object.assign(URL, { createObjectURL, revokeObjectURL: jest.fn() });
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation();
    globalThis.fetch = jest.fn().mockResolvedValue({ ok: true, blob: () => Promise.resolve(blob) });

    await downloadFrom('https://cdn.test/1', 'plan.pdf');

    expect(globalThis.fetch).toHaveBeenCalledWith('https://cdn.test/1');
    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('plan.pdf');
  });

  it('fails when the file is not there', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({ ok: false, status: 401 });
    await expect(downloadFrom('https://cdn.test/1', 'a')).rejects.toThrow('loaded (401)');
  });
});
