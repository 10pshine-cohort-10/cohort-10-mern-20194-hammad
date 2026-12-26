import { fileProblem, formatBytes, originalFile, sizedImage } from './attachments';

const file = (name: string, size = 1): File => {
  const made = new File(['x'], name);
  Object.defineProperty(made, 'size', { value: size });
  return made;
};
const MB = 1024 * 1024;

describe('fileProblem', () => {
  it('accepts the allowed types up to their size limit', () => {
    expect(fileProblem(file('A.JPG', 5 * MB))).toBeNull();
    expect(fileProblem(file('a.b.docx', 10 * MB))).toBeNull();
    expect(fileProblem(file('me.png'), true)).toBeNull();
  });

  it('says what is wrong with the others', () => {
    expect(fileProblem(file('a.exe'))).toMatch(/“a.exe” can’t be attached/);
    expect(fileProblem(file('pdf'))).toMatch(/can’t be attached/);
    expect(fileProblem(file('a.txt', 0))).toMatch(/is empty/);
    expect(fileProblem(file('a.png', 5 * MB + 1))).toMatch(/larger than 5 MB/);
    expect(fileProblem(file('a.pdf', 10 * MB + 1))).toMatch(/larger than 10 MB/);
    expect(fileProblem(file('a.pdf'), true)).toMatch(/Choose a JPG/);
  });
});

it('formatBytes picks a unit', () => {
  expect([12, 2048, 1.5 * MB].map(formatBytes)).toEqual(['12 B', '2 KB', '1.5 MB']);
});

it('originalFile asks Cloudinary for a picture as it was uploaded', () => {
  expect(originalFile('https://res.cloudinary.com/c/image/upload/v1/inkwell/a.png')).toBe(
    'https://res.cloudinary.com/c/image/upload/fl_original/v1/inkwell/a.png',
  );
  const raw = 'https://res.cloudinary.com/c/raw/upload/v1/inkwell/a.pdf';
  expect(originalFile(raw)).toBe(raw);
});

it('sizedImage asks Cloudinary, and nobody else, for a smaller picture', () => {
  expect(sizedImage('https://res.cloudinary.com/c/image/upload/v1/inkwell/a.png', 800)).toBe(
    'https://res.cloudinary.com/c/image/upload/c_limit,w_800,q_auto,f_auto/v1/inkwell/a.png',
  );
  expect(sizedImage('https://cdn.test/image/upload/a.png', 800)).toBe(
    'https://cdn.test/image/upload/a.png',
  );
});
