import { expect } from 'chai';
import { escapeMarkdown, htmlToMarkdown } from '../../../src/utils/htmlToMarkdown';
import {
  noteFilename,
  slugify,
  toExportJson,
  toMarkdown,
  toPlainText,
} from '../../../src/utils/noteExport';
import { buildNoteRecord } from '../../helpers/factories';

const checklist = buildNoteRecord({
  title: 'Pack',
  type: 'checklist',
  content: '',
  contentText: 'Socks\n*Tent*',
  checklist: [
    { id: '1', text: 'Socks', isChecked: true, position: 0 },
    { id: '2', text: '*Tent*', isChecked: false, position: 1 },
  ],
});

describe('note export', () => {
  it('slugify keeps letters of every script and nothing unsafe in a file name', () => {
    expect(slugify('Trip: Hunza, 2027!')).to.equal('trip-hunza-2027');
    expect(slugify('../../etc/passwd')).to.equal('etc-passwd');
    expect(slugify('میرا نوٹ')).to.equal('میرا-نوٹ');
    expect(slugify('Caf\u00e9')).to.equal('caf\u00e9');
    expect(slugify('"\r\n;<>')).to.equal('');
    expect(slugify('a'.repeat(200))).to.have.lengthOf(60);
    expect(slugify(`${'a'.repeat(59)} b`)).to.equal('a'.repeat(59));
    // encodeURIComponent throws on half a character.
    expect(() => encodeURIComponent(slugify('\ud835\udc1a'.repeat(100)))).to.not.throw();
  });

  it('names the file after the title, or "untitled-note"', () => {
    expect(noteFilename({ title: 'My plan' }, 'md')).to.equal('my-plan.md');
    expect(noteFilename({ title: '???' }, 'txt')).to.equal('untitled-note.txt');
  });

  it('plain text has the title, a blank line and the text or the ticked items', () => {
    expect(toPlainText(buildNoteRecord())).to.equal('Shopping list\n\nMilk and bread\n');
    expect(toPlainText(buildNoteRecord({ title: '' }))).to.equal('Milk and bread\n');
    expect(toPlainText(checklist)).to.equal('Pack\n\n[x] Socks\n[ ] *Tent*\n');
  });

  it('Markdown keeps the formatting the editor can make', () => {
    const md = htmlToMarkdown(
      '<h2>Plan</h2><p><strong>bold</strong> <em>it</em> <s>old</s> <u>under</u></p>' +
        '<ul><li><p>one</p></li><li><p>two</p></li></ul>' +
        '<p><a href="https://a.test" target="_blank" rel="noopener">site</a></p>' +
        '<blockquote><p>said</p></blockquote><pre><code>x &lt; *y*</code></pre>',
    );
    expect(md).to.include('## Plan');
    expect(md).to.include('**bold** *it* ~~old~~ <u>under</u>');
    expect(md).to.match(/^- +one\n- +two$/m);
    expect(md).to.include('[site](https://a.test)');
    expect(md).to.include('> said');
    expect(md).to.include('```\nx < *y*\n```');
  });

  it('Markdown keeps nested lists and several paragraphs in one item', () => {
    expect(
      htmlToMarkdown(
        '<ol><li><p>a</p><ul><li><p>b</p></li></ul></li><li><p>c</p><p>d</p></li></ol>',
      ),
    ).to.match(/^1\. +a\n +- +b\n2\. +c\n\s*\n +d$/);
  });

  it('Markdown shows typed symbols as typed', () => {
    expect(htmlToMarkdown('<p>&lt;script&gt; 2*3*4</p>')).to.equal('\\<script> 2\\*3\\*4');
    expect(escapeMarkdown('# not a heading')).to.equal('\\# not a heading');
    expect(toMarkdown(checklist)).to.equal('# Pack\n\n- [x] Socks\n- [ ] \\*Tent\\*\n');
    expect(toMarkdown(buildNoteRecord({ title: 'a\n# b', content: '' }))).to.equal('# a # b\n');
    expect(toMarkdown(buildNoteRecord({ title: '' }))).to.equal('Milk and **bread**\n');
  });

  it('JSON has label names and attachment addresses, and no ids', () => {
    const note = buildNoteRecord({
      labels: [{ id: 'label-id', name: 'Work' }],
      attachments: [
        {
          id: 'file-id',
          url: 'https://cdn.test/a.png',
          kind: 'image',
          originalName: 'a.png',
          mimeType: 'image/png',
          sizeBytes: 3,
        },
      ],
    });
    const at = new Date('2027-01-02T00:00:00.000Z');
    const text = toExportJson([note], at);
    expect(JSON.parse(text)).to.deep.equal({
      version: 1,
      exportedAt: '2027-01-02T00:00:00.000Z',
      notes: [
        {
          title: 'Shopping list',
          type: 'text',
          content: '<p>Milk and <strong>bread</strong></p>',
          checklist: [],
          color: 'default',
          labels: ['Work'],
          isPinned: false,
          isArchived: false,
          reminderAt: null,
          attachments: [{ name: 'a.png', url: 'https://cdn.test/a.png' }],
          createdAt: '2027-01-01T00:00:00.000Z',
          updatedAt: '2027-01-01T00:00:00.000Z',
        },
      ],
    });
    expect(text).to.not.include(note.id).and.not.include('label-id').and.not.include('file-id');
  });
});
