import { expect } from 'chai';
import {
  createNoteBodySchema,
  listNotesQuerySchema,
  pinNoteBodySchema,
  updateNoteBodySchema,
} from '../../../src/validators/note.schemas';

describe('note schemas', () => {
  it('create: trims the title and defaults missing fields to empty strings', () => {
    expect(createNoteBodySchema.parse({ title: '  Hi  ' })).to.deep.equal({
      title: 'Hi',
      content: '',
    });
    expect(createNoteBodySchema.parse({})).to.deep.equal({ title: '', content: '' });
  });

  it('create: rejects a title over 255 and content over 100k characters', () => {
    expect(createNoteBodySchema.safeParse({ title: 'x'.repeat(256) }).success).to.equal(false);
    expect(createNoteBodySchema.safeParse({ title: 'x'.repeat(255) }).success).to.equal(true);
    expect(createNoteBodySchema.safeParse({ content: 'x'.repeat(100_001) }).success).to.equal(
      false,
    );
  });

  it('create: rejects non-string fields', () => {
    const result = createNoteBodySchema.safeParse({ title: 5, content: ['x'] });
    expect(result.success).to.equal(false);
    expect(result.error?.issues.map((i) => i.path.join('.'))).to.have.members(['title', 'content']);
  });

  it('update: needs at least one field and strips unknown ones', () => {
    expect(updateNoteBodySchema.safeParse({}).success).to.equal(false);
    expect(updateNoteBodySchema.safeParse({ user: 'x' }).success).to.equal(false);
    expect(updateNoteBodySchema.parse({ content: '<p>a</p>', user: 'x' })).to.deep.equal({
      content: '<p>a</p>',
    });
    expect(updateNoteBodySchema.parse({ title: '' })).to.deep.equal({ title: '' });
  });

  it('list: coerces page and limit and caps limit at 100', () => {
    expect(listNotesQuerySchema.parse({})).to.deep.equal({ page: 1, limit: 20, view: 'active' });
    expect(listNotesQuerySchema.parse({ page: '3', limit: '50' })).to.deep.equal({
      page: 3,
      limit: 50,
      view: 'active',
    });
    expect(listNotesQuerySchema.safeParse({ limit: '101' }).success).to.equal(false);
    expect(listNotesQuerySchema.safeParse({ page: '0' }).success).to.equal(false);
  });

  it('list: accepts search, filters and sorting; a blank search means none', () => {
    const label = 'a'.repeat(24);
    const query = { q: '  milk ', color: 'red', type: 'checklist', label, sort: 'title' };
    expect(listNotesQuerySchema.parse({ ...query, order: 'desc' })).to.deep.equal({
      ...query,
      q: 'milk',
      order: 'desc',
      page: 1,
      limit: 20,
      view: 'active',
    });
    expect(listNotesQuerySchema.parse({ view: 'trash' }).view).to.equal('trash');
    expect(listNotesQuerySchema.parse({ q: '   ' }).q).to.equal(undefined);
  });

  for (const bad of [
    { q: 'x'.repeat(101) },
    { q: ['a', 'b'] },
    { q: { $ne: '' } },
    { color: '#fff' },
    { type: 'video' },
    { label: 'work' },
    { sort: 'password' },
    { order: 'up' },
    { view: 'deleted' },
  ]) {
    it(`list: rejects ${JSON.stringify(bad).slice(0, 30)}`, () => {
      expect(listNotesQuerySchema.safeParse(bad).success).to.equal(false);
    });
  }

  it('pin: needs a boolean isPinned', () => {
    expect(pinNoteBodySchema.parse({ isPinned: false, title: 'x' })).to.deep.equal({
      isPinned: false,
    });
    for (const bad of [{}, { isPinned: 'true' }, { isPinned: 1 }]) {
      expect(pinNoteBodySchema.safeParse(bad).success).to.equal(false);
    }
  });
});
