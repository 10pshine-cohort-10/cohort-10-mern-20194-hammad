import { findLabelByName, sortLabels } from './labels';

describe('label helpers', () => {
  const labels = [
    { id: '1', name: 'week 10' },
    { id: '2', name: 'Work' },
    { id: '3', name: 'apple' },
    { id: '4', name: 'Week 2' },
  ];

  it('sorts by name, ignoring case, with numbers in order', () => {
    expect(sortLabels(labels).map((label) => label.name)).toEqual([
      'apple',
      'Week 2',
      'week 10',
      'Work',
    ]);
    // A copy: the input stays as it was.
    expect(labels[0]?.name).toBe('week 10');
  });

  it('finds a label by name whatever its case or surrounding spaces', () => {
    expect(findLabelByName(labels, '  WORK ')?.id).toBe('2');
    expect(findLabelByName(labels, 'wor')).toBeUndefined();
  });
});
