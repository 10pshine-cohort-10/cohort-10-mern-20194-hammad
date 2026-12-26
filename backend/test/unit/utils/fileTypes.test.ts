import { expect } from 'chai';
import { checkFile, MAX_IMAGE_BYTES } from '../../../src/utils/fileTypes';
import { SAMPLES } from '../../helpers/files';

const check = (originalname: string, mimetype: string, buffer: Buffer) =>
  checkFile({ originalname, mimetype, buffer });

describe('checkFile', () => {
  it('accepts every allowed type', () => {
    for (const [name, mimeType, kind] of [
      ['a.png', 'image/png', 'image'],
      ['a.jpg', 'image/jpeg', 'image'],
      ['a.gif', 'image/gif', 'image'],
      ['a.webp', 'image/webp', 'image'],
      ['a.pdf', 'application/pdf', 'file'],
      ['a.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'file'],
      ['a.txt', 'text/plain', 'file'],
    ] as const) {
      const extension = name.slice(2) as keyof typeof SAMPLES;
      expect(check(name, mimeType, SAMPLES[extension])).to.include({
        kind,
        mimeType,
        name,
        extension,
      });
    }
    expect(check('A.JPEG', 'image/jpeg', SAMPLES.jpg).extension).to.equal('jpeg');
  });

  it('knows a type the browser does not', () => {
    const { mimeType } = check('a.docx', 'application/octet-stream', SAMPLES.docx);
    expect(mimeType).to.match(/wordprocessingml/);
  });

  it('refuses other types, and files that are not what they say', () => {
    for (const [name, type, content] of [
      ['a.svg', 'image/svg+xml', Buffer.from('<svg onload="x()"/>')],
      ['a.exe', 'application/octet-stream', Buffer.from('MZ')],
      ['constructor', 'text/plain', SAMPLES.txt],
      ['a.constructor', 'text/plain', SAMPLES.txt],
      ['a.png', 'text/html', SAMPLES.png],
      ['a.png', 'image/png', Buffer.from('<script>')],
      ['a.webp', 'image/webp', Buffer.from('RIFF1234WAVE')],
      ['a.txt', 'text/plain', Buffer.from([77, 90, 0, 3])],
    ] as const) {
      expect(() => check(name, type, content), name)
        .to.throw()
        .with.property('code', 'INVALID_FILE_TYPE');
    }
  });

  it('refuses an empty file and a picture over 5 MB', () => {
    expect(() => check('a.txt', 'text/plain', Buffer.alloc(0)))
      .to.throw()
      .with.property('code', 'INVALID_FILE');
    const large = Buffer.concat([SAMPLES.png, Buffer.alloc(MAX_IMAGE_BYTES)]);
    expect(() => check('a.png', 'image/png', large))
      .to.throw()
      .with.property('statusCode', 413);
  });

  it('cleans the name but keeps other scripts and the extension', () => {
    const nameOf = (name: string): string => check(name, 'text/plain', SAMPLES.txt).name;
    expect(nameOf('خریداری.txt')).to.equal('خریداری.txt');
    expect(nameOf('C:\\temp\\../a\u202E\u0000b.TXT')).to.equal('ab.txt');
    expect(nameOf('.txt')).to.equal('file.txt');
    expect(nameOf(`${'x'.repeat(500)}.txt`)).to.equal(`${'x'.repeat(200)}.txt`);
  });
});
