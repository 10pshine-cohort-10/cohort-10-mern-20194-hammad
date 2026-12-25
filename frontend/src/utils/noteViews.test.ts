import { labelOfPath, labelPath, listPathOf, viewOfPath } from './noteViews';

describe('note views', () => {
  it('finds the list page of a path, editor included', () => {
    expect(listPathOf('/')).toBe('/');
    expect(listPathOf('/notes/new')).toBe('/');
    expect(listPathOf('/notes/abc')).toBe('/');
    expect(listPathOf('/archive')).toBe('/archive');
    expect(listPathOf('/archive/')).toBe('/archive');
    expect(listPathOf('/archive/notes/abc')).toBe('/archive');
    expect(listPathOf('/trash')).toBe('/trash');
    expect(listPathOf('/profile')).toBeNull();
  });

  it('maps a path to the view it lists', () => {
    expect(viewOfPath('/')).toBe('active');
    expect(viewOfPath('/archive/notes/1')).toBe('archived');
    expect(viewOfPath('/trash')).toBe('trash');
    expect(viewOfPath('/reminders/notes/1')).toBe('reminders');
    expect(viewOfPath('/profile')).toBe('active');
  });

  it('knows label pages, also while one of their notes is open', () => {
    expect(labelPath('a b')).toBe('/labels/a%20b');
    expect(listPathOf('/labels/l1')).toBe('/labels/l1');
    expect(listPathOf('/labels/l1/notes/n1')).toBe('/labels/l1');
    expect(listPathOf('/labels')).toBeNull();
    expect(labelOfPath('/labels/l1/notes/new')).toBe('l1');
    expect(labelOfPath('/labels/a%20b')).toBe('a b');
    expect(labelOfPath('/archive')).toBeUndefined();
    expect(viewOfPath('/labels/l1')).toBe('active');
  });
});
