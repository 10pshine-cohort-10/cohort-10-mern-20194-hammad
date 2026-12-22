import { listPathOf, viewOfPath } from './noteViews';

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
    expect(viewOfPath('/profile')).toBe('active');
  });
});
