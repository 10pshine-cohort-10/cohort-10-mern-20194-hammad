import sinon from 'sinon';
import type { FileStorage } from '../../src/config/cloudinary';

const bytes = (text: string): Buffer => Buffer.from(text, 'latin1');

/** The start of a file of each type, which is what the server looks at. */
export const SAMPLES = {
  png: bytes('\x89PNG\r\n\x1a\n...'),
  jpg: bytes('\xff\xd8\xff...'),
  gif: bytes('GIF89a...'),
  webp: bytes('RIFF\x01\x02\x03\x04WEBP...'),
  pdf: bytes('%PDF-1.7 ...'),
  docx: bytes('PK\x03\x04...'),
  txt: Buffer.from('Milk, انڈے'),
};

/** Keeps nothing; its stubs tell what was uploaded and removed. */
export function fakeStorage(): { upload: sinon.SinonStub; remove: sinon.SinonStub } & FileStorage {
  return {
    upload: sinon
      .stub()
      .callsFake((_content: Buffer, { publicId }: { publicId: string }) =>
        Promise.resolve({ url: `https://files.test/${publicId}` }),
      ),
    remove: sinon.stub().resolves(),
  };
}
