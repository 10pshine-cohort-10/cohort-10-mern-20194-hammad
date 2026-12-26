import { moveId } from './reorder';

describe('moveId', () => {
  const ids = ['a', 'b', 'c', 'd'];

  it('moves an id forward or back to where the other one is', () => {
    expect(moveId(ids, 'a', 'c')).toEqual(['b', 'c', 'a', 'd']);
    expect(moveId(ids, 'd', 'b')).toEqual(['a', 'd', 'b', 'c']);
  });

  it('returns the same order for no move or unknown ids, without changing the input', () => {
    expect(moveId(ids, 'b', 'b')).toEqual(ids);
    expect(moveId(ids, 'x', 'b')).toEqual(ids);
    expect(moveId(ids, 'a', 'x')).toEqual(ids);
    expect(ids).toEqual(['a', 'b', 'c', 'd']);
  });
});
