import { isNarrowed, parseNotesQuery, withParams } from './notesQuery';

const parse = (search: string): ReturnType<typeof parseNotesQuery> =>
  parseNotesQuery(new URLSearchParams(search));

describe('parseNotesQuery', () => {
  it('reads every option and trims the search', () => {
    expect(parse('q=+milk+&color=red&type=checklist&sort=title&order=desc')).toEqual({
      q: 'milk',
      color: 'red',
      type: 'checklist',
      sort: 'title',
      order: 'desc',
    });
  });

  it('ignores blank and unknown values, and an order without a sort', () => {
    expect(parse('q=++&color=%23fff&type=video&sort=password&order=asc')).toEqual({});
  });

  it('cuts a search that is longer than the API accepts', () => {
    expect(parse(`q=${'x'.repeat(150)}`).q).toHaveLength(100);
  });
});

describe('isNarrowed', () => {
  it('is true for a search or a filter, not for sorting', () => {
    expect(isNarrowed({ q: 'a' })).toBe(true);
    expect(isNarrowed({ color: 'red' })).toBe(true);
    expect(isNarrowed({ type: 'text' })).toBe(true);
    expect(isNarrowed({ sort: 'title' })).toBe(false);
    expect(isNarrowed({})).toBe(false);
  });
});

describe('withParams', () => {
  it('sets and removes without touching the original', () => {
    const params = new URLSearchParams('q=a&type=text');
    expect(withParams(params, { q: '', sort: 'title', type: undefined }).toString()).toBe(
      'sort=title',
    );
    expect(params.toString()).toBe('q=a&type=text');
  });
});
