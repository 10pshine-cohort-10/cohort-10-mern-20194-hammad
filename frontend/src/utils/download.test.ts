import { filenameFrom, saveFile } from './download';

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
