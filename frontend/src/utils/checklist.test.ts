import {
  draftToHtml,
  htmlToDraft,
  htmlToLines,
  MAX_CHECKLIST_ITEMS,
  sameChecklist,
  splitChecklist,
  toChecklistInput,
  toDraft,
  type DraftItem,
} from './checklist';

const item = (text: string, isChecked = false, id?: string): DraftItem => ({
  key: id ?? text,
  ...(id !== undefined && { id }),
  text,
  isChecked,
});

describe('checklist utils', () => {
  it('toDraft() orders saved items by position and keys them by id', () => {
    expect(
      toDraft([
        { id: 'b', text: 'second', isChecked: true, position: 1 },
        { id: 'a', text: 'first', isChecked: false, position: 0 },
      ]),
    ).toEqual([
      { key: 'a', id: 'a', text: 'first', isChecked: false },
      { key: 'b', id: 'b', text: 'second', isChecked: true },
    ]);
  });

  it('toChecklistInput() trims, drops blank items and only sends ids of saved items', () => {
    expect(toChecklistInput([item(' Milk ', true, 'x'), item('  '), item('Eggs')])).toEqual([
      { id: 'x', text: 'Milk', isChecked: true },
      { text: 'Eggs', isChecked: false },
    ]);
  });

  it('sameChecklist() ignores blank items and spaces, but not ticks or order', () => {
    expect(sameChecklist([item('a'), item('')], [item(' a ')])).toBe(true);
    expect(sameChecklist([item('a')], [item('a', true)])).toBe(false);
    expect(sameChecklist([item('a'), item('b')], [item('b'), item('a')])).toBe(false);
  });

  it('splitChecklist() keeps each group in its order', () => {
    const list = [item('a', true), item('b'), item('c', true), item('d')];
    expect(splitChecklist(list)).toEqual({
      open: [list[1], list[3]],
      done: [list[0], list[2]],
    });
  });

  it('htmlToLines() makes a line of each paragraph, heading, list item and line break', () => {
    expect(
      htmlToLines(
        '<h2>Trip</h2><ul><li><p>Book <b>tickets</b></p></li></ul><p>a<br>b</p><p> </p><pre>x\ny</pre>',
      ),
    ).toEqual(['Trip', 'Book tickets', 'a', 'b', 'x', 'y']);
    expect(htmlToLines('plain text')).toEqual(['plain text']);
    expect(htmlToLines('')).toEqual([]);
  });

  it('htmlToDraft() gives unticked items with new keys, within the limits', () => {
    const draft = htmlToDraft('<p>one</p><p>two</p>');
    expect(draft.map(({ text, isChecked }) => [text, isChecked])).toEqual([
      ['one', false],
      ['two', false],
    ]);
    expect(draft[0]?.key).not.toBe(draft[1]?.key);
    expect(draft[0]?.id).toBeUndefined();

    const many = Array.from({ length: MAX_CHECKLIST_ITEMS + 3 }, (_, i) => `<p>${i}</p>`).join('');
    expect(htmlToDraft(many)).toHaveLength(MAX_CHECKLIST_ITEMS);
    expect(htmlToDraft(`<p>${'x'.repeat(600)}</p>`)[0]?.text).toHaveLength(500);
  });

  it('draftToHtml() makes an escaped paragraph of each item', () => {
    expect(draftToHtml([item('<b>&"</b>'), item(' '), item('ok', true)])).toBe(
      '<p>&lt;b&gt;&amp;&quot;&lt;/b&gt;</p><p>ok</p>',
    );
  });
});
