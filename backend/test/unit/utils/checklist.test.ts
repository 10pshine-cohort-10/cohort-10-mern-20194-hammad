import { expect } from 'chai';
import {
  checklistToHtml,
  checklistToText,
  MAX_CHECKLIST_ITEMS,
  normalizeChecklist,
  textToChecklist,
} from '../../../src/utils/checklist';

describe('checklist utils', () => {
  it('normalizeChecklist() trims, drops blank items and numbers the rest in order', () => {
    expect(
      normalizeChecklist([
        { id: 'a', text: ' one ', isChecked: true },
        { text: '', isChecked: false },
        { id: undefined, text: 'two', isChecked: false },
      ]),
    ).to.deep.equal([
      { id: 'a', text: 'one', isChecked: true, position: 0 },
      { text: 'two', isChecked: false, position: 1 },
    ]);
  });

  it('checklistToText() puts one item per line', () => {
    expect(checklistToText([{ text: 'a' }, { text: 'b' }])).to.equal('a\nb');
    expect(checklistToText([])).to.equal('');
  });

  it('textToChecklist() makes an unticked item of each non-blank line, within the limits', () => {
    expect(textToChecklist(' a \n\n b')).to.deep.equal([
      { text: 'a', isChecked: false },
      { text: 'b', isChecked: false },
    ]);
    const many = Array.from({ length: MAX_CHECKLIST_ITEMS + 5 }, (_, i) => `line ${i}`).join('\n');
    expect(textToChecklist(many)).to.have.length(MAX_CHECKLIST_ITEMS);
    expect(textToChecklist('x'.repeat(600))[0]?.text).to.have.length(500);
  });

  it('checklistToHtml() makes a paragraph of each item and escapes it', () => {
    expect(checklistToHtml([{ text: `<b>"Tom" & 'Jerry'</b>` }, { text: 'ok' }])).to.equal(
      '<p>&lt;b&gt;&quot;Tom&quot; &amp; &#39;Jerry&#39;&lt;/b&gt;</p><p>ok</p>',
    );
  });
});
