import { expect } from 'chai';
import {
  checklistItemParamsSchema,
  checklistItemStateBodySchema,
  dueRemindersQuerySchema,
  reminderBodySchema,
  createNoteBodySchema,
  listNotesQuerySchema,
  pinNoteBodySchema,
  reorderNotesBodySchema,
  updateNoteBodySchema,
} from '../../../src/validators/note.schemas';

describe('note schemas', () => {
  it('create: trims the title and defaults missing fields to empty', () => {
    const empty = { title: '', content: '', type: 'text', checklist: [], labelIds: [] };
    expect(createNoteBodySchema.parse({ title: '  Hi  ' })).to.deep.equal({
      ...empty,
      title: 'Hi',
    });
    expect(createNoteBodySchema.parse({})).to.deep.equal(empty);
  });

  it('reminder: takes an ISO time with a zone, as a UTC date', () => {
    expect(reminderBodySchema.parse({ reminderAt: '2027-01-05T08:00:00+05:00' })).to.deep.equal({
      reminderAt: new Date('2027-01-05T03:00:00Z'),
    });
    for (const reminderAt of ['2027-01-05T08:00:00', '2027-01-05', 'soon', 5, null, undefined]) {
      expect(reminderBodySchema.safeParse({ reminderAt }).success).to.equal(false);
    }
    expect(dueRemindersQuerySchema.parse({})).to.deep.equal({});
    expect(dueRemindersQuerySchema.safeParse({ since: 'x' }).success).to.equal(false);
  });

  describe('checklists', () => {
    const id = 'a'.repeat(24);

    it('create: accepts a checklist, trimming items and defaulting isChecked', () => {
      expect(
        createNoteBodySchema.parse({
          type: 'checklist',
          checklist: [{ id, text: ' Milk ', isChecked: true }, { text: 'Eggs' }],
        }).checklist,
      ).to.deep.equal([
        { id, text: 'Milk', isChecked: true },
        { text: 'Eggs', isChecked: false },
      ]);
    });

    it('rejects an unknown type, more than 200 items, long items and repeated ids', () => {
      const parse = (body: object): boolean => createNoteBodySchema.safeParse(body).success;
      expect(parse({ type: 'drawing' })).to.equal(false);
      expect(parse({ checklist: Array.from({ length: 201 }, () => ({ text: 'x' })) })).to.equal(
        false,
      );
      expect(parse({ checklist: Array.from({ length: 200 }, () => ({ text: 'x' })) })).to.equal(
        true,
      );
      expect(parse({ checklist: [{ text: 'x'.repeat(501) }] })).to.equal(false);
      expect(
        parse({
          checklist: [
            { id, text: 'a' },
            { id, text: 'b' },
          ],
        }),
      ).to.equal(false);
      expect(parse({ checklist: [{ id: 'nope', text: 'a' }] })).to.equal(false);
      expect(parse({ checklist: [{ text: 'a', isChecked: 'yes' }] })).to.equal(false);
    });

    it('update: a type or a checklist alone is enough', () => {
      expect(updateNoteBodySchema.parse({ type: 'checklist' })).to.deep.equal({
        type: 'checklist',
      });
      expect(updateNoteBodySchema.parse({ checklist: [] })).to.deep.equal({ checklist: [] });
    });

    it('item route: needs two ids and a boolean', () => {
      expect(checklistItemParamsSchema.safeParse({ id, itemId: id }).success).to.equal(true);
      expect(checklistItemParamsSchema.safeParse({ id, itemId: 'x' }).success).to.equal(false);
      expect(checklistItemStateBodySchema.safeParse({ isChecked: false }).success).to.equal(true);
      expect(checklistItemStateBodySchema.safeParse({}).success).to.equal(false);
    });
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

  it('update: accepts a palette colour alone, and nothing else as a colour', () => {
    expect(updateNoteBodySchema.parse({ color: 'teal' })).to.deep.equal({ color: 'teal' });
    for (const color of ['#ff0000', 'TEAL', 'rgb(0,0,0)', '']) {
      expect(updateNoteBodySchema.safeParse({ color }).success).to.equal(false);
    }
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

  it('reorder: a list of unique ids with whole-number positions', () => {
    const [a, b] = ['a'.repeat(24), 'b'.repeat(24)];
    const ok = [
      { id: a, position: -1 },
      { id: b, position: 0, extra: true },
    ];
    expect(reorderNotesBodySchema.parse(ok)).to.deep.equal([
      { id: a, position: -1 },
      { id: b, position: 0 },
    ]);
    for (const bad of [
      [],
      {},
      [{ id: 'nope', position: 0 }],
      [{ id: a, position: 1.5 }],
      [{ id: a, position: '1' }],
      [{ id: a, position: 2e9 }],
      [
        { id: a, position: 0 },
        { id: a, position: 1 },
      ],
      Array.from({ length: 501 }, (_, i) => ({
        id: i.toString(16).padStart(24, '0'),
        position: i,
      })),
    ]) {
      expect(reorderNotesBodySchema.safeParse(bad).success).to.equal(false);
    }
  });
});
